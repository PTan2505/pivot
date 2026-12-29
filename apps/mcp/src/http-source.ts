import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { appOutdated, missingAppFeatures, REQUIRED_APP_FEATURES, UPDATE_APP } from "@pivot/mcp-tools/app-compat";
import type { MotionTrack } from "@pivot/core/motion-track";
import type { ImagePart, PageSlices } from "@pivot/mcp-tools/images";
import {
  ToolError,
  type MyDesignUploadInput,
  type PivotSource,
  type PivotWriter,
  type SessionStackInput,
} from "@pivot/mcp-tools/source";
import type { ApiFeature } from "@pivot/core/capabilities";
import type {
  DesignCandidateDTO,
  DesignFeedbackDTO,
  CollectionDTO,
  DesignSessionDetailDTO,
  DesignQaInput,
  DesignStatus,
  DesignSessionDTO,
  ResourceDetailDTO,
  ResourceDTO,
  ResourceType,
  DirectProviderId,
  ExternalSearchPage,
  SearchPage,
  SearchRequest,
  SourceCategory,
  TagDTO,
  UiSettings,
  SessionStackDTO,
} from "@pivot/core/types";

/**
 * The API token the extension also uses (`<data dir>/api-token`, `~/.pivot` by default), unless PIVOT_TOKEN is set.
 * Reads don't need it; every write does.
 */
function readToken() {
  if (process.env.PIVOT_TOKEN) return process.env.PIVOT_TOKEN.trim();
  const dir = process.env.PIVOT_DATA_DIR?.replace(/^~(?=$|\/)/, os.homedir()) || path.join(os.homedir(), ".pivot");
  try {
    return fs.readFileSync(path.join(dir, "api-token"), "utf8").trim();
  } catch {
    return "";
  }
}

/**
 * One of the design skill's scripts, found from this file: plugin/server/server.js sits two folders from
 * plugin/skills, apps/mcp/dist/server.js four. Undefined when neither is there (the tools then name it by the skill).
 */
function findDesignScript(name: string): string | undefined {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    return [
      path.join(here, "../skills/design/scripts", name),
      path.join(here, "../../../plugin/skills/design/scripts", name),
    ].find((p) => fs.existsSync(p));
  } catch {
    return undefined;
  }
}

const featuresOf = (caps: unknown) => {
  const listed = (caps as { features?: unknown } | null)?.features;
  return new Set(Array.isArray(listed) ? listed.filter((f): f is string => typeof f === "string") : []);
};

/** How long a call may take. The capabilities check does no work in the app, so it answers fast or not at all. */
const CHECK_TIMEOUT_MS = 5_000;
const CALL_TIMEOUT_MS = 20_000;

/**
 * How long a write that uploads files may take: the app sends each file to its storage (R2, often over a home
 * connection) before it answers. A minute, plus 10 s per MB sent, up to 4 minutes, which a full round of mockups (9
 * versions of 2 MB) reaches. Kept under the 5 minutes after which Node's fetch gives up by itself.
 */
export function uploadTimeoutMs(bytes: number) {
  return Math.min(240_000, 60_000 + Math.ceil(bytes / (1024 * 1024)) * 10_000);
}

interface CallOptions {
  timeoutMs?: number;
  /** For a write: what to do after a timeout, when it is known better than "look before sending it again". */
  afterTimeout?: string;
}

/** `AbortSignal.timeout` fired: the app took the request and hasn't answered yet, unlike a refused connection. */
const isTimeout = (err: unknown) => (err as { name?: unknown } | null)?.name === "TimeoutError";

const NOTHING_SENT = "Nothing was sent to it yet: try again in a moment.";
const STILL_WORKING =
  "It is still working on this, and the change may already be saved: don't start PIVOT again, and don't report it as not saved.";
const LOOK_FIRST = "Wait a moment and look at what PIVOT holds before you send it again.";

/** PivotSource over the running PIVOT app's HTTP API, so the app keeps its own database, storage and access rules. */
export class HttpSource implements PivotSource, PivotWriter {
  private token = readToken();

  constructor(private base = (process.env.PIVOT_URL ?? "http://127.0.0.1:4321").replace(/\/+$/, "")) {}

  get appUrl() {
    return this.base;
  }

  readonly decisionWatcher = findDesignScript("wait-for-decision.mjs");
  readonly mockupCheck = findDesignScript("mockup-check.mjs");

  private unreachable() {
    return new ToolError(
      "app_unreachable",
      `PIVOT isn't answering at ${this.base}. Start it with \`npx pivot-studio\` (or \`npm start\` in a PIVOT checkout), then try again.`,
    );
  }

  /** The error for a request that got no answer: the app is slow (`app_timeout`) or not there (`app_unreachable`). */
  private noAnswer(err: unknown, timeoutMs: number, outcome: string) {
    if (!isTimeout(err)) return this.unreachable();
    return new ToolError(
      "app_timeout",
      `PIVOT at ${this.base} is running but didn't answer within ${timeoutMs / 1000} seconds: its database or storage may be slow. ${outcome}`,
    );
  }

  /** Set once the app has shown every feature the tools need; checked again after a failure, so an update is seen. */
  private compatible = false;

  private capabilities() {
    return fetch(`${this.base}/api/capabilities`, { signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
  }

  /**
   * Refuses to call an app older than this server (`app_outdated`), instead of letting its missing routes look like
   * missing items. An answer that isn't clear (a server error) doesn't block the call.
   */
  private async checkApp() {
    if (this.compatible) return;
    let res: Response;
    try {
      res = await this.capabilities();
    } catch (err) {
      throw this.noAnswer(err, CHECK_TIMEOUT_MS, NOTHING_SENT);
    }
    // every PIVOT that has the features this server needs has /api/capabilities
    if (res.status === 404) throw appOutdated(this.base, REQUIRED_APP_FEATURES);
    if (!res.ok) return;
    const caps = await res.json().catch(() => null);
    const missing = missingAppFeatures(caps);
    if (missing.length) throw appOutdated(this.base, missing);
    this.features = featuresOf(caps);
    this.compatible = true;
  }

  /** The app's features, as its last `/api/capabilities` answer listed them. */
  private features = new Set<string>();

  /**
   * Refuses a call that needs a feature beyond the required ones (`app_outdated`), so a missing route of an older app
   * isn't taken for a missing item. Asked again while it is missing, so an updated app is seen without a new session.
   */
  private async requireFeature(feature: ApiFeature) {
    await this.checkApp();
    if (this.features.has(feature)) return;
    try {
      const res = await this.capabilities();
      if (res.ok) this.features = featuresOf(await res.json().catch(() => null));
    } catch (err) {
      throw this.noAnswer(err, CHECK_TIMEOUT_MS, NOTHING_SENT);
    }
    if (!this.features.has(feature)) throw appOutdated(this.base, [feature]);
  }

  private async call(
    pathAndQuery: string,
    init: RequestInit = {},
    { timeoutMs = CALL_TIMEOUT_MS, afterTimeout = LOOK_FIRST }: CallOptions = {},
  ): Promise<Response | null> {
    await this.checkApp();
    let res: Response;
    try {
      res = await fetch(`${this.base}${pathAndQuery}`, {
        ...init,
        headers: { ...init.headers, ...(this.token ? { authorization: `Bearer ${this.token}` } : {}) },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const write = (init.method ?? "GET") !== "GET";
      throw this.noAnswer(err, timeoutMs, write ? `${STILL_WORKING} ${afterTimeout}` : "Try again in a moment.");
    }
    if (res.status === 403) {
      throw new ToolError(
        "unauthorized",
        "PIVOT refused the write: the API token is missing or wrong. Set PIVOT_TOKEN to the token in PIVOT › Settings.",
      );
    }
    if (res.status === 404) return null;
    if (res.status === 409) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new ToolError("conflict", body.error ?? "PIVOT refused the change in its current state.");
    }
    if (res.status === 400) {
      const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      throw new ToolError(
        body.code === "invalid_cursor" ? "invalid_cursor" : "invalid_input",
        body.error ?? "Bad request.",
      );
    }
    if (!res.ok) throw new Error(`PIVOT answered ${res.status} for ${pathAndQuery.split("?")[0]}.`);
    return res;
  }

  private async json<T>(pathAndQuery: string): Promise<T | null> {
    const res = await this.call(pathAndQuery);
    return res ? ((await res.json()) as T) : null;
  }

  async search(req: SearchRequest): Promise<SearchPage> {
    const sp = new URLSearchParams({ paged: "1" });
    if (req.query) sp.set("q", req.query);
    if (req.types?.length) sp.set("types", req.types.join(","));
    if (req.section) sp.set("section", req.section);
    for (const f of req.facets ?? []) sp.append("facet", `${f.kind}:${f.name}`);
    if (req.collectionId) sp.set("collection", req.collectionId);
    if (req.sourceId) sp.set("via", req.sourceId);
    if (req.sort) sp.set("sort", req.sort);
    if (req.limit) sp.set("limit", String(req.limit));
    if (req.cursor) sp.set("cursor", req.cursor);
    return (await this.json<SearchPage>(`/api/resources?${sp}`))!;
  }

  /** Null when the app predates hybrid search (no such route). */
  externalSearch(req: { query: string; providers?: DirectProviderId[]; limit?: number; category?: SourceCategory }) {
    const sp = new URLSearchParams({ q: req.query });
    if (req.category) sp.set("category", req.category);
    if (req.providers?.length) sp.set("providers", req.providers.join(","));
    if (req.limit) sp.set("limit", String(req.limit));
    return this.json<ExternalSearchPage>(`/api/search/external?${sp}`);
  }

  getResource(id: string) {
    return this.json<ResourceDetailDTO>(`/api/resources/${encodeURIComponent(id)}`);
  }

  async listTags() {
    return (await this.json<TagDTO[]>("/api/tags")) ?? [];
  }

  async listCollections() {
    return (await this.json<CollectionDTO[]>("/api/collections")) ?? [];
  }

  /** An app from before the setting (no such route) hides nothing. */
  async uiSettings(): Promise<UiSettings> {
    return (await this.json<UiSettings>("/api/settings/ui")) ?? { showOtherTypes: true };
  }

  async counts() {
    return (await this.json<Partial<Record<ResourceType, number>>>("/api/counts")) ?? {};
  }

  async listSources() {
    return (await this.json<ResourceDTO[]>("/api/resources?type=source")) ?? [];
  }

  private async post<T>(path: string, body: unknown, method = "POST", opts?: CallOptions): Promise<T> {
    const res = await this.call(
      path,
      { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
      opts,
    );
    if (!res) throw new ToolError("not_found", "PIVOT has no such item.");
    return (await res.json()) as T;
  }

  saveDesignBrief(input: Parameters<PivotWriter["saveDesignBrief"]>[0]) {
    return this.post<Awaited<ReturnType<PivotWriter["saveDesignBrief"]>>>("/api/design/briefs", input);
  }

  approveInChat(sessionId: string, input: Parameters<NonNullable<PivotWriter["approveInChat"]>>[1]) {
    return this.post<{ id: string; sessionId: string }>(
      `/api/design/sessions/${encodeURIComponent(sessionId)}/chat-approval`,
      input,
    );
  }

  recordDesignDecision(sessionId: string, input: Parameters<PivotWriter["recordDesignDecision"]>[1]) {
    return this.post<{ id: string }>(`/api/design/sessions/${encodeURIComponent(sessionId)}/decisions`, input);
  }

  async saveDesignMockups(sessionId: string, input: Parameters<PivotWriter["saveDesignMockups"]>[1]) {
    // an older app would drop the tweaks without a word
    if (input.mockups.some((m) => m.tweaks?.length)) await this.requireFeature("design.tweaks");
    return this.post<Awaited<ReturnType<PivotWriter["saveDesignMockups"]>>>(
      `/api/design/sessions/${encodeURIComponent(sessionId)}/mockups`,
      input,
      "POST",
      {
        timeoutMs: uploadTimeoutMs(input.mockups.reduce((sum, m) => sum + Buffer.byteLength(m.html), 0)),
        afterTimeout:
          "Wait a moment, then call get_design_session: the round is listed there once it is saved. Or save the same set again: PIVOT returns the round it already has instead of adding a second one.",
      },
    );
  }

  proposeReferences(sessionId: string, candidates: Parameters<NonNullable<PivotWriter["proposeReferences"]>>[1]) {
    return this.post<{ candidates: DesignCandidateDTO[] }>(
      `/api/design/sessions/${encodeURIComponent(sessionId)}/candidates`,
      { candidates },
    );
  }

  async listCandidates(sessionId: string) {
    return (
      (
        await this.json<{ candidates: DesignCandidateDTO[] }>(
          `/api/design/sessions/${encodeURIComponent(sessionId)}/candidates`,
        )
      )?.candidates ?? []
    );
  }

  selectReferences(sessionId: string, input: { numbers: number[]; userWords: string }) {
    return this.post<{ selected: DesignCandidateDTO[] }>(
      `/api/design/sessions/${encodeURIComponent(sessionId)}/candidates/select`,
      input,
    );
  }

  async getCandidatePreview(candidateId: string) {
    const res = await this.call(`/api/design/candidates/${encodeURIComponent(candidateId)}/preview`);
    if (!res) return null;
    return { data: Buffer.from(await res.arrayBuffer()), mimeType: res.headers.get("content-type") ?? "image/webp" };
  }

  async setSessionStack(sessionId: string, input: SessionStackInput) {
    await this.requireFeature("design.session-stack");
    return this.post<SessionStackDTO>(`/api/design/sessions/${encodeURIComponent(sessionId)}/stack`, input, "PUT");
  }

  recordDesignQa(sessionId: string, input: DesignQaInput) {
    return this.post<{ id: string }>(`/api/design/sessions/${encodeURIComponent(sessionId)}/qa`, input);
  }

  setDesignStatus(sessionId: string, status: DesignStatus) {
    return this.post<DesignSessionDetailDTO>(
      `/api/design/sessions/${encodeURIComponent(sessionId)}`,
      { status },
      "PATCH",
    );
  }

  getDesignSession(id: string) {
    return this.json<DesignSessionDetailDTO>(`/api/design/sessions/${encodeURIComponent(id)}`);
  }

  async listDesignSessions(filter: Parameters<PivotWriter["listDesignSessions"]>[0] = {}) {
    const q = new URLSearchParams();
    if (filter.targetProject) q.set("project", filter.targetProject);
    if (filter.projectId) q.set("projectId", filter.projectId);
    if (filter.repo) q.set("repo", filter.repo);
    if (filter.limit) q.set("limit", String(filter.limit));
    const qs = q.size ? `?${q}` : "";
    return (await this.json<{ sessions: DesignSessionDTO[] }>(`/api/design/sessions${qs}`))?.sessions ?? [];
  }

  /** The project a folder belongs to; undefined from an app before projects (it lacks `design.projects`). */
  async findDesignProject(folder: string) {
    await this.checkApp();
    if (!this.features.has("design.projects")) return undefined;
    const res = await this.json<{ project: { id: string; name: string } | null }>(
      `/api/design/projects?path=${encodeURIComponent(folder)}`,
    );
    return res?.project ?? null;
  }

  addSuggestions(resourceId: string, suggestions: Parameters<PivotWriter["addSuggestions"]>[1]) {
    return this.post<Awaited<ReturnType<PivotWriter["addSuggestions"]>>>(
      `/api/resources/${encodeURIComponent(resourceId)}/suggestions`,
      { suggestions },
    );
  }

  annotate(resourceId: string, note: string) {
    return this.post<{ line: string }>(`/api/resources/${encodeURIComponent(resourceId)}/annotate`, { note });
  }

  async findComponent(q: { provider: "21st"; providerId?: number; pageUrl?: string; resourceId?: string }) {
    const sp = new URLSearchParams({ provider: q.provider });
    if (q.providerId) sp.set("id", String(q.providerId));
    if (q.pageUrl) sp.set("url", q.pageUrl);
    if (q.resourceId) sp.set("resourceId", q.resourceId);
    return this.json<ResourceDetailDTO>(`/api/components/lookup?${sp}`);
  }

  async saveComponent(input: Record<string, unknown>) {
    // an older app needs the files on every save; it would refuse this one as invalid instead of saying it is old
    if (!input.files) await this.requireFeature("components.original");
    const res = await this.call("/api/components", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res) {
      throw new ToolError(
        "app_outdated",
        `The PIVOT app at ${this.base} can't hold components yet. ${UPDATE_APP} Then call save_component again.`,
      );
    }
    return (await res.json()) as { outcome: "created" | "updated" | "unchanged"; resource: ResourceDetailDTO };
  }

  async findMyDesign(q: { id?: string; name?: string }) {
    await this.requireFeature("my-designs");
    const sp = new URLSearchParams();
    if (q.id) sp.set("id", q.id);
    else if (q.name) sp.set("name", q.name);
    return this.json<ResourceDetailDTO>(`/api/my-designs/lookup?${sp}`);
  }

  async buildMyDesign(id: string) {
    return this.post<{ status: string }>(`/api/my-designs/${encodeURIComponent(id)}/preview`, {});
  }

  async saveMyDesign(input: Record<string, unknown>) {
    await this.requireFeature("my-designs");
    // an app that doesn't know kits would save the design and silently leave the kit out
    if (input.kit) await this.requireFeature("my-designs.kit");
    return this.post<{ outcome: "created" | "updated" | "unchanged"; resource: ResourceDetailDTO }>(
      "/api/my-designs",
      input,
    );
  }

  async addMyDesignAsset(id: string, upload: MyDesignUploadInput) {
    await this.requireFeature("my-designs");
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(upload.data)], { type: upload.mimeType }), upload.fileName);
    form.set("role", upload.role);
    if (upload.path) form.set("path", upload.path);
    if (upload.viewport) form.set("viewport", upload.viewport);
    const res = await this.call(
      `/api/my-designs/${encodeURIComponent(id)}/assets`,
      { method: "POST", body: form },
      { timeoutMs: uploadTimeoutMs(upload.data.byteLength) },
    );
    if (!res) throw new ToolError("not_found", "There is no saved design with that id.");
    return (await res.json()) as ResourceDetailDTO;
  }

  async assetData(assetId: string) {
    const res = await this.call(`/api/assets/${encodeURIComponent(assetId)}`);
    return res ? Buffer.from(await res.arrayBuffer()) : null;
  }

  /** Through the extension's endpoint, so duplicates, the Inbox and the background capture work the same way. */
  async saveReference(input: Parameters<PivotWriter["saveReference"]>[0]) {
    const form = new FormData();
    form.set(
      "data",
      JSON.stringify({
        kind: "page",
        url: input.url,
        type: input.type,
        title: input.title,
        notes: input.notes,
        tags: input.tags,
        collectionIds: input.collectionIds,
        serverCapture: true,
        needsReview: true,
        ifExists: "skip",
      }),
    );
    const res = await this.call("/api/clip", { method: "POST", body: form });
    if (!res) throw new ToolError("not_found", "PIVOT has no clip endpoint.");
    return (await res.json()) as { id: string; path: string; existing?: boolean; title?: string };
  }

  /** The app shrinks the screenshot; an app from before that route answers 404. */
  getFeedback(id: string) {
    return this.json<DesignFeedbackDTO>(`/api/design/feedback/${encodeURIComponent(id)}`);
  }

  async feedbackPinImage(feedbackId: string, index: number) {
    const res = await this.call(`/api/design/feedback/${encodeURIComponent(feedbackId)}/pins/${index}`);
    if (!res) return null;
    const [left, top, width, height] = (res.headers.get("x-region") ?? "0,0,0,0").split(",").map(Number);
    return {
      data: Buffer.from(await res.arrayBuffer()),
      mimeType: "image/jpeg" as const,
      width: Number(res.headers.get("x-image-width")) || 0,
      height: Number(res.headers.get("x-image-height")) || 0,
      region: { left, top, width, height },
    };
  }

  async agentImage(assetId: string): Promise<ImagePart> {
    const res = await this.call(`/api/assets/${encodeURIComponent(assetId)}/agent`);
    if (!res) throw missingImage();
    return {
      data: Buffer.from(await res.arrayBuffer()),
      mimeType: "image/jpeg",
      width: Number(res.headers.get("x-image-width")) || 0,
      height: Number(res.headers.get("x-image-height")) || 0,
    };
  }

  async motionTrack(assetId: string): Promise<MotionTrack | null> {
    const res = await this.call(`/api/assets/${encodeURIComponent(assetId)}`);
    if (!res) return null;
    const track = (await res.json().catch(() => null)) as MotionTrack | null;
    return track && track.version === 1 && Array.isArray(track.items) ? track : null;
  }

  async agentSlices(assetId: string, from: number, count: number): Promise<PageSlices> {
    const page = await this.json<
      Omit<PageSlices, "slices"> & { slices: (Omit<PageSlices["slices"][number], "data"> & { data: string })[] }
    >(`/api/assets/${encodeURIComponent(assetId)}/agent?slices=1&from=${from}&count=${count}`);
    if (!page) throw missingImage();
    return { ...page, slices: page.slices.map((s) => ({ ...s, data: Buffer.from(s.data, "base64") })) };
  }
}

/** The screenshot is gone, or PIVOT predates `/api/assets/[id]/agent`. */
function missingImage() {
  return new ToolError(
    "no_images",
    "PIVOT couldn't prepare that screenshot: it is missing from storage, or PIVOT is older than this MCP server (update PIVOT).",
  );
}
