"use client";

import { useSyncExternalStore } from "react";
import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import type {
  CollectionDTO,
  DesignSkillDTO,
  DesignStackDTO,
  DirectProviderInfo,
  ExternalResult,
  ResolvedStackDTO,
  ExternalSearchPage,
  ResourceDetailDTO,
  SkillPackDTO,
  ResourceDTO,
  ResourceType,
  SkillStatusDTO,
  TagDTO,
  TagKind,
  UiSettings,
} from "@pivot/core/types";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(path, {
    ...rest,
    headers: json !== undefined ? { "content-type": "application/json", ...rest.headers } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? res.statusText, res.status, data);
  return data as T;
}

export const keys = {
  resources: (params: Record<string, string | undefined>) => ["resources", params] as const,
  resource: (id: string) => ["resource", id] as const,
  tags: ["tags"] as const,
  collections: ["collections"] as const,
  counts: ["counts"] as const,
  settings: ["settings"] as const,
  skills: ["skills-status"] as const,
  skillPacks: ["skill-packs"] as const,
  sourceStats: ["source-stats"] as const,
  external: (q: string, limit: number) => ["external-search", q, limit] as const,
  providers: ["search-providers"] as const,
  uiSettings: ["ui-settings"] as const,
  designSkills: ["design-skills"] as const,
  designStacks: ["design-stacks"] as const,
  /** The resolved stack for a project ("" for the default) or a session. */
  designStack: (project: string, session?: string) => ["design-stack", project, session ?? ""] as const,
};

export interface ResourceQuery {
  q?: string;
  type?: ResourceType;
  /** Any of these types (a navbar section); ignored when `type` is set. */
  types?: readonly ResourceType[];
  /** Only resources saved from this source. */
  via?: string;
  tags?: string[];
  collection?: string;
  /** "needs": the Inbox. */
  review?: string;
  url?: string;
  host?: string;
  trash?: boolean;
  sort?: string;
  limit?: number;
}

function toParams(q: ResourceQuery): Record<string, string | undefined> {
  return {
    q: q.q || undefined,
    type: q.type,
    types: q.types?.length ? q.types.join(",") : undefined,
    via: q.via,
    tags: q.tags?.length ? q.tags.join(",") : undefined,
    collection: q.collection,
    review: q.review || undefined,
    url: q.url || undefined,
    host: q.host || undefined,
    trash: q.trash ? "1" : undefined,
    sort: q.sort,
    limit: q.limit ? String(q.limit) : undefined,
  };
}

/** What makes a list a different list: another type, section, collection or the trash. */
const LIST_SCOPE = ["type", "types", "collection", "trash"] as const;

export function useResources(query: ResourceQuery, { enabled = true } = {}) {
  const params = toParams(query);
  return useQuery({
    queryKey: keys.resources(params),
    queryFn: () => {
      const sp = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
      return api<ResourceDTO[]>(`/api/resources?${sp}`);
    },
    // While a search, tag or sort change loads, keep showing the current list so it doesn't flash empty. A new scope
    // waits for its own data instead: the old list would be drawn in the new page's layout (Library references
    // grouped as one "Uncategorized" source folder, Knowledge folders counting references).
    placeholderData: (previous, previousQuery) => {
      const before = previousQuery?.queryKey[1] as Record<string, string | undefined> | undefined;
      return before && LIST_SCOPE.every((k) => before[k] === params[k]) ? previous : undefined;
    },
    enabled,
    // Keep polling while screenshots are being captured.
    refetchInterval: (q) => (q.state.data?.some((r) => r.captureStatus === "pending") ? 2000 : false),
  });
}

/**
 * Seeds a list the user is about to open with rows already loaded elsewhere, so it renders at once; the real fetch
 * still runs and replaces them. A list that is already cached is left alone.
 */
export function usePrimeResources() {
  const qc = useQueryClient();
  return (query: ResourceQuery, rows: ResourceDTO[]) => {
    const key = keys.resources(toParams(query));
    if (!qc.getQueryData(key)) qc.setQueryData(key, rows);
  };
}

export function useResource(id: string) {
  return useQuery({
    queryKey: keys.resource(id),
    queryFn: () => api<ResourceDetailDTO>(`/api/resources/${id}`),
    enabled: !!id,
    // a capture, or a component's or saved design's preview build, is running: follow it
    refetchInterval: (q) => {
      const meta = q.state.data?.meta;
      const building = (m: unknown) =>
        (m as { preview?: { status?: string } } | undefined)?.preview?.status === "building";
      return q.state.data?.captureStatus === "pending" || building(meta?.component) || building(meta?.myDesign)
        ? 2000
        : false;
    },
  });
}

export function useTags() {
  return useQuery({ queryKey: keys.tags, queryFn: () => api<TagDTO[]>("/api/tags") });
}

/** The first resources of each collection (its folder's sheets on the Library landing): one small request each. */
export function useCollectionCovers(ids: string[]) {
  return useQueries({
    queries: ids.map((id) => {
      const params = toParams({ collection: id, sort: "updated" });
      return {
        queryKey: keys.resources(params),
        queryFn: () => {
          const sp = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
          return api<ResourceDTO[]>(`/api/resources?${sp}`);
        },
      };
    }),
  });
}

const noSubscribe = () => () => {};

/**
 * False while React hydrates server HTML, true afterwards (and on every render that isn't a hydration). The server
 * renders queries without data; a page's content hydrates in its own Suspense pass after the shell, and by then a
 * query the shell started may already have answered. Rendering that data during hydration wouldn't match the
 * server's HTML (React error #418), so the queries the shell and pages share show it one render later.
 */
export function useHydrated() {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

/** A query whose data is held back while its component hydrates (see `useHydrated`). */
function useHydrationSafe<T>(q: UseQueryResult<T>): UseQueryResult<T> {
  const hydrated = useHydrated();
  return hydrated ? q : ({ ...q, data: undefined } as UseQueryResult<T>);
}

export function useCollections() {
  return useHydrationSafe(
    useQuery({ queryKey: keys.collections, queryFn: () => api<CollectionDTO[]>("/api/collections") }),
  );
}

export function useCounts() {
  return useHydrationSafe(
    useQuery({ queryKey: keys.counts, queryFn: () => api<Record<string, number>>("/api/counts") }),
  );
}

export interface Settings {
  serverUrl: string;
  dataDir: string;
  dbMode: "neon" | "local";
  dbTarget: string;
  skillsDir: string;
  exportsDir: string;
  playwright: { installed: boolean; path?: string };
  storage: {
    mode: "local" | "r2";
    target: string;
    files: Partial<Record<"local" | "r2", { count: number; bytes: number }>>;
  };
}

export function useSettings() {
  return useQuery({ queryKey: keys.settings, queryFn: () => api<Settings>("/api/settings"), staleTime: 60_000 });
}

export function useUiSettings() {
  return useHydrationSafe(
    useQuery({ queryKey: keys.uiSettings, queryFn: () => api<UiSettings>("/api/settings/ui"), staleTime: 60_000 }),
  );
}

/** Whether the types outside design (Knowledge, Skills, Export, Share package) are shown. False until it has loaded. */
export function useShowOther(): boolean {
  return useUiSettings().data?.showOtherTypes ?? false;
}

/** Saves the setting and updates every surface that reads it at once. */
export function useSetShowOther() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (showOtherTypes: boolean) =>
      api<UiSettings>("/api/settings/ui", { method: "PATCH", json: { showOtherTypes } }),
    onSuccess: (next) => qc.setQueryData(keys.uiSettings, next),
  });
}

export function useSkillStatuses(enabled = true) {
  return useQuery({ queryKey: keys.skills, queryFn: () => api<SkillStatusDTO[]>("/api/skills/status"), enabled });
}

export function useSkillPacks(enabled = true) {
  return useQuery({ queryKey: keys.skillPacks, queryFn: () => api<SkillPackDTO[]>("/api/skill-packs"), enabled });
}

/** Saved resources per source id. */
export function useSourceStats(enabled = true) {
  return useQuery({
    queryKey: keys.sourceStats,
    queryFn: () => api<Record<string, number>>("/api/sources/stats"),
    enabled,
  });
}

/** Invalidate everything list-shaped after a write. */
export function useInvalidate() {
  const qc = useQueryClient();
  return (resourceId?: string) => {
    qc.invalidateQueries({ queryKey: ["resources"] });
    qc.invalidateQueries({ queryKey: keys.tags });
    qc.invalidateQueries({ queryKey: keys.collections });
    qc.invalidateQueries({ queryKey: keys.counts });
    qc.invalidateQueries({ queryKey: keys.skills });
    qc.invalidateQueries({ queryKey: keys.skillPacks });
    qc.invalidateQueries({ queryKey: keys.sourceStats });
    if (resourceId) qc.invalidateQueries({ queryKey: keys.resource(resourceId) });
  };
}

export type TagInput = { kind: TagKind; name: string };

export interface ResourcePatch {
  title?: string;
  description?: string;
  sourceUrl?: string | null;
  notes?: string;
  content?: string;
  meta?: Record<string, unknown>;
  tags?: TagInput[];
  coverAssetId?: string | null;
  type?: ResourceType;
}

export function useUpdateResource(id: string) {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (patch: ResourcePatch) =>
      api<ResourceDetailDTO>(`/api/resources/${id}`, { method: "PATCH", json: patch }),
    onSuccess: (data) => {
      qc.setQueryData(keys.resource(id), data);
      invalidate();
    },
  });
}

export function useBulk() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: {
      action: "trash" | "restore" | "purge" | "addToCollection" | "removeFromCollection" | "reviewed" | "needsReview";
      ids: string[];
      collectionId?: string;
    }) => api<{ ok: true }>("/api/resources/bulk", { method: "POST", json: input }),
    onSuccess: (_d, v) => {
      invalidate();
      v.ids.forEach((id) => invalidate(id));
    },
  });
}

export async function createResource(input: ResourcePatch & { type: ResourceType; title: string }) {
  return api<ResourceDetailDTO>("/api/resources", { method: "POST", json: input });
}

export async function uploadFiles(files: File[], extra: Record<string, string> = {}) {
  const form = new FormData();
  files.forEach((f) => form.append("file", f));
  Object.entries(extra).forEach(([k, v]) => form.append(k, v));
  return api<{ created: string[] }>("/api/upload", { method: "POST", body: form });
}

export async function uploadToResource(resourceId: string, files: File[], { as }: { as?: "screenshot" } = {}) {
  const form = new FormData();
  files.forEach((f) => form.append("file", f));
  if (as) form.append("as", as);
  return api<{ assetIds: string[] }>(`/api/resources/${resourceId}/assets`, { method: "POST", body: form });
}

/** A site's icon by host; the server keeps one per host (404 when the site has none). */
export function faviconUrl(host: string) {
  return `/api/favicon?host=${encodeURIComponent(host)}`;
}

export function assetUrl(id: string, opts: { thumb?: boolean; preview?: boolean; download?: boolean } = {}) {
  const sp = new URLSearchParams();
  if (opts.thumb) sp.set("thumb", "1");
  if (opts.preview) sp.set("preview", "1");
  if (opts.download) sp.set("download", "1");
  const qs = sp.toString();
  return `/api/assets/${id}${qs ? `?${qs}` : ""}`;
}

// ---- Hybrid search: external side ----

/** Real results from the free catalogs PIVOT searches directly, plus search links for other sites. */
export function useExternalSearch(q: string, { enabled = true, limit = 6 } = {}) {
  const query = q.trim();
  return useQuery({
    queryKey: keys.external(query, limit),
    queryFn: () =>
      api<ExternalSearchPage>(`/api/search/external?${new URLSearchParams({ q: query, limit: String(limit) })}`),
    enabled: enabled && query.length > 0 && query.length <= 120,
    // the catalogs change at most daily; the library part ("in your library") is refreshed on save
    staleTime: 5 * 60_000,
    placeholderData: (previous) => previous,
  });
}

export function useSearchProviders() {
  return useQuery({ queryKey: keys.providers, queryFn: () => api<DirectProviderInfo[]>("/api/search/providers") });
}

/** Saves one external result to the library through the same path as every other save (duplicates are skipped). */
export function useSaveExternal() {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (r: ExternalResult) => {
      const form = new FormData();
      form.set(
        "data",
        JSON.stringify({
          kind: "page",
          url: r.url,
          type: "reference",
          title: r.title,
          // the catalog's description is kept only where the licence covers the whole catalog; otherwise the page's
          description: r.licenceMode === "full" ? r.description : undefined,
          serverCapture: true,
          needsReview: true,
          ifExists: "skip",
          origin: {
            provider: r.provider,
            providerName: r.providerName,
            externalId: r.externalId,
            licence: r.licence.name,
            retrievedAt: r.retrievedAt,
          },
        }),
      );
      return api<{ id: string; path: string; existing?: boolean; title?: string }>("/api/clip", {
        method: "POST",
        body: form,
      });
    },
    onSuccess: () => {
      invalidate();
      qc.invalidateQueries({ queryKey: ["external-search"] });
    },
  });
}

// ---- Skill stack (Settings › Design stack, docs/skill-stack-plan.md) ----

export interface DesignStacks {
  default: DesignStackDTO;
  projects: DesignStackDTO[];
  knownProjects: string[];
}

export function useDesignSkills(enabled = true) {
  return useQuery({
    queryKey: keys.designSkills,
    enabled,
    queryFn: () => api<{ skills: DesignSkillDTO[]; syncedAt: string | null }>("/api/design/skills"),
  });
}

export function useDesignStacks() {
  return useQuery({ queryKey: keys.designStacks, queryFn: () => api<DesignStacks>("/api/design/stacks") });
}

/** The skill that fills each role for a project ("" for the default stack), or for a session when given. */
export function useResolvedStack(project: string, session?: string, enabled = true) {
  return useQuery({
    queryKey: keys.designStack(project, session),
    enabled,
    // switching scope keeps the last stack on screen until the next one arrives
    placeholderData: keepPreviousData,
    queryFn: () => {
      const q = new URLSearchParams();
      if (project) q.set("project", project);
      if (session) q.set("session", session);
      return api<ResolvedStackDTO>(`/api/design/stack?${q}`);
    },
  });
}

/** After a sync, a label or a stack change: everything that shows the stack reads it again. */
export function useInvalidateStack() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: keys.designSkills });
    qc.invalidateQueries({ queryKey: keys.designStacks });
    qc.invalidateQueries({ queryKey: ["design-stack"] });
  };
}
