// A whole library in memory for one test file: the real server in Cloudflare's own runtime, with its database and buckets.
import { build } from "esbuild";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { sealText, type LibraryFields } from "@pivot/core/library-fields";
import { zipFiles } from "@pivot/core/zip";
import type { DraftUpload } from "../shared/api";

const here = path.dirname(fileURLToPath(import.meta.url));
export const SITE = "http://localhost:4600";
export const PREVIEWS = "http://127.0.0.1:4600";
export const UPLOAD_KEY = "upload-key-for-tests";
export const SETUP_CODE = "setup-code-for-tests";
export const sha = (d: string | Buffer) => createHash("sha256").update(d).digest("hex");

const HTML =
  '<!doctype html><html><head><title>PIVOT</title><meta name="description" content=""></head><body><div id="root"></div></body></html>';

export async function startSite(bindings: Record<string, string> = {}) {
  const { outputFiles } = await build({
    entryPoints: [path.join(here, "../worker/index.ts")],
    bundle: true,
    write: false,
    format: "esm",
    target: "es2022",
    conditions: ["workerd", "worker", "import"],
    external: ["cloudflare:*", "node:*"],
    logLevel: "silent",
  });
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: [{ type: "ESModule", path: "index.js", contents: outputFiles[0].text }],
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      d1Databases: ["DB"],
      r2Buckets: ["FILES", "MEDIA"],
      kvNamespaces: ["OAUTH_KV"],
      serviceBindings: {
        ASSETS: (req: Request) =>
          new URL(req.url).pathname === "/index.html"
            ? new Response(HTML, { headers: { "content-type": "text/html" } })
            : new Response("no", { status: 404 }),
      } as never,
      bindings: {
        SITE_URL: SITE,
        PREVIEW_URL: PREVIEWS,
        OPEN: "1",
        OWNER: "local:owner",
        LOCAL: "1",
        UPLOAD_KEY,
        OWNER_SETUP_CODE: SETUP_CODE,
        TAKE_COMMAND: "npx --yes pivot-take",
        ...bindings,
      },
    }),
  );
  const db = (await mf.getD1Database("DB")) as unknown as {
    prepare: (s: string) => {
      bind: (...a: unknown[]) => {
        run: () => Promise<unknown>;
        first: <T>() => Promise<T | null>;
        all: <T>() => Promise<{ results: T[] }>;
      };
    };
  };
  for (const f of (await fs.readdir(path.join(here, "../migrations"))).sort()) {
    const sql = (await fs.readFile(path.join(here, "../migrations", f), "utf8")).replace(/^\s*--.*$/gm, "");
    for (const s of sql.split(";").filter((x) => x.trim())) await db.prepare(s).bind().run();
  }
  const run = (s: string, ...a: unknown[]) =>
    db
      .prepare(s)
      .bind(...a)
      .run();
  const all = async <T>(s: string, ...a: unknown[]) =>
    (
      await db
        .prepare(s)
        .bind(...a)
        .all<T>()
    ).results;
  return { mf, run, all, stop: () => mf.dispose(), browser: () => new Browser(mf) };
}
export type Site = Awaited<ReturnType<typeof startSite>>;

/** A person's browser: its cookies, and the Origin header its pages send. */
export class Browser {
  cookies = new Map<string, string>();
  constructor(readonly mf: Miniflare) {}

  async go(url: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
    const headers: Record<string, string> = { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") };
    if (init.method && init.method !== "GET") headers.origin = SITE;
    const form = init.body instanceof FormData || init.body instanceof URLSearchParams;
    if (init.body !== undefined && !form) headers["content-type"] = "application/json";
    const res = await this.mf.dispatchFetch(new URL(url, SITE).href, {
      method: init.method,
      headers: { ...headers, ...init.headers },
      body: init.body === undefined ? undefined : form ? (init.body as never) : JSON.stringify(init.body),
      redirect: "manual",
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...rest] = c.split(";");
      const i = pair.indexOf("=");
      if (/max-age=0/i.test(rest.join(";"))) this.cookies.delete(pair.slice(0, i));
      else this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return res;
  }
  async json<T = Record<string, unknown>>(url: string, init: Parameters<Browser["go"]>[1] = {}) {
    const res = await this.go(url, init);
    return { status: res.status, body: (await res.json()) as T & { error?: string; code?: string } };
  }
  post = <T = Record<string, unknown>>(url: string, body: unknown = {}) => this.json<T>(url, { method: "POST", body });

  /** Through the page that stands in for GitHub, as a person would. */
  async signIn(who: "owner" | "maya" | "tomas", next = "/") {
    let res = await this.go(`/auth/github?next=${encodeURIComponent(next)}`);
    const state = new URL(res.headers.get("location")!, SITE).searchParams.get("state")!;
    res = await this.go(`/auth/github/callback?${new URLSearchParams({ state, code: `stand-in:${who}` })}`);
    return res.headers.get("location");
  }
}

// ---- a passkey ------------------------------------------------------------------------------------------------------------------------

const b64u = (b: Buffer) => b.toString("base64url");
/** CBOR, as much of it as a passkey's answer needs. */
function cbor(v: unknown): Buffer {
  const head = (major: number, n: number) =>
    n < 24
      ? Buffer.from([(major << 5) | n])
      : n < 256
        ? Buffer.from([(major << 5) | 24, n])
        : Buffer.from([(major << 5) | 25, n >> 8, n & 255]);
  if (typeof v === "number") return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
  if (typeof v === "string") return Buffer.concat([head(3, Buffer.byteLength(v)), Buffer.from(v)]);
  const m = v as Map<unknown, unknown>;
  return Buffer.concat([head(5, m.size), ...[...m].flatMap(([k, x]) => [cbor(k), cbor(x)])]);
}

/** A passkey made of a key pair, answering as Touch ID does. */
export class Passkey {
  id = randomBytes(16);
  keys = generateKeyPairSync("ec", { namedCurve: "P-256" });
  count = 0;
  private data(type: string, challenge: string) {
    return Buffer.from(JSON.stringify({ type, challenge, origin: SITE, crossOrigin: false }));
  }
  private auth(extra = Buffer.alloc(0), flags = 0x05) {
    const n = Buffer.alloc(4);
    n.writeUInt32BE(++this.count);
    const rp = createHash("sha256").update("localhost").digest();
    return Buffer.concat([rp, Buffer.from([extra.length ? flags | 0x40 : flags]), n, extra]);
  }
  register(challenge: string) {
    const jwk = this.keys.publicKey.export({ format: "jwk" });
    const key = cbor(
      new Map<number, unknown>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x!, "base64url")],
        [-3, Buffer.from(jwk.y!, "base64url")],
      ]),
    );
    const extra = Buffer.concat([Buffer.alloc(16), Buffer.from([0, this.id.length]), this.id, key]);
    const attestation = cbor(
      new Map<string, unknown>([
        ["fmt", "none"],
        ["attStmt", new Map()],
        ["authData", this.auth(extra)],
      ]),
    );
    return {
      id: b64u(this.id),
      rawId: b64u(this.id),
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64u(this.data("webauthn.create", challenge)),
        attestationObject: b64u(attestation),
        transports: ["internal"],
      },
    };
  }
  answer(challenge: string) {
    const client = this.data("webauthn.get", challenge);
    const authData = this.auth();
    const signed = Buffer.concat([authData, createHash("sha256").update(client).digest()]);
    return {
      id: b64u(this.id),
      rawId: b64u(this.id),
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64u(client),
        authenticatorData: b64u(authData),
        signature: b64u(sign("sha256", signed, this.keys.privateKey)),
      },
    };
  }
}

/** The owner, signed in, with a passkey that has opened this session. */
export async function owner(site: Site) {
  const b = site.browser();
  await b.signIn("owner");
  const key = new Passkey();
  const ask = await b.post<{ challenge: string }>("/api/admin/passkey/add/ask", { code: SETUP_CODE });
  await b.post("/api/admin/passkey/add", { code: SETUP_CODE, passkey: key.register(ask.body.challenge) });
  const passkey = async (action: string, target = "") => {
    const { body } = await b.post<{ challenge: string }>("/api/admin/passkey/ask", { action, target });
    return key.answer(body.challenge);
  };
  return { b, key, passkey };
}
export type Owner = Awaited<ReturnType<typeof owner>>;

// ---- a draft ----------------------------------------------------------------------------------------------------------------------------

export const PROMPT = `# Build my app with the design of "Clearwater CRM"

SECRET-PROMPT-WORDS. If the lines above are empty, ask me what I want to build before you do anything else.

- Download: {{FILES_LINK}} (a zip; the link is mine alone and works for one hour)
- Its sha256: {{FILES_SHA256}}. Check it before you unpack; if it differs, stop and tell me.
`;

export function makeDraft(
  over: {
    name?: string;
    fields?: Partial<LibraryFields>;
    kit?: DraftUpload["kit"];
    code?: string;
    body?: string;
    errors?: number;
  } = {},
) {
  const name = over.name ?? "Clearwater CRM";
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const source = [
    ["src/app.tsx", over.body ?? "export const SECRET_SOURCE_WORDS = 1;\n"],
    ["package.json", "{}\n"],
  ] as const;
  const zip = Buffer.from(zipFiles(source.map(([p, d]) => ({ path: p, data: Buffer.from(d) })) as never) as never);
  const parts: [string, string, Buffer][] = [
    ["files.zip", "application/zip", zip],
    ["preview.html", "text/html; charset=utf-8", Buffer.from(`<!doctype html><title>${name}</title><p>${name} runs`)],
    ["card.webp", "image/webp", Buffer.from(`card of ${name}`)],
    ["desktop.webp", "image/webp", Buffer.from(`desktop of ${name}`)],
  ];
  if (over.code) parts.push(["code.txt", "text/plain; charset=utf-8", Buffer.from(over.code)]);
  const fields = {
    name,
    description: "A calm CRM for a sales and service team.",
    kind: "Project",
    type: "Dashboard",
    colour: "Black",
    styles: ["Minimal"],
    ...over.fields,
  } as LibraryFields;
  const manifest = {
    files: source.map(([p, d]) => ({ path: p, sha256: sha(d), bytes: d.length })),
    parts: parts.map(([n, type, d]) => ({ name: n, type, sha256: sha(d), bytes: d.length })),
    seal: "",
  };
  manifest.seal = sha(sealText(manifest as never, fields, PROMPT));
  const draft = {
    source: sha(`design ${name}`),
    slug,
    fields,
    prompt: PROMPT,
    kit: over.kit ?? null,
    report: {
      steps: [{ step: "freeze", note: "2 files", ms: 3 }],
      check: { errors: over.errors ?? 0, warnings: 0, open: [] },
      areas: ["Overview", "Calls"],
      swatches: ["#141413"],
      madeWith: ["React 19"],
    },
    manifest,
  } as unknown as DraftUpload;
  return { draft, parts, slug, zip };
}

export function formOf(d: Pick<ReturnType<typeof makeDraft>, "draft" | "parts">) {
  const form = new FormData();
  form.set("draft", JSON.stringify(d.draft));
  for (const [n, type, data] of d.parts) form.set(n, new Blob([new Uint8Array(data)], { type }), n);
  return form;
}
/** As the owner's PIVOT sends it: a key, no cookies, no page. */
export async function send(site: Site, d: Pick<ReturnType<typeof makeDraft>, "draft" | "parts">, key = UPLOAD_KEY) {
  const form = new Response(formOf(d));
  const res = await site.mf.dispatchFetch(`${SITE}/api/drafts`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": form.headers.get("content-type")! },
    body: Buffer.from(await form.arrayBuffer()),
  });
  return { status: res.status, body: (await res.json()) as { id: string; url: string; error?: string } };
}
export async function publish(o: Owner, id: string, errors = 0) {
  return o.b.post<{ slug: string }>(`/api/admin/drafts/${id}/publish`, {
    mine: true,
    clean: true,
    errors,
    passkey: await o.passkey("publish", id),
  });
}
export async function published(site: Site, o: Owner, over: Parameters<typeof makeDraft>[0] = {}) {
  const d = makeDraft(over);
  const { status, body } = await send(site, d);
  if (status !== 201) throw new Error(`The draft was refused: ${body.error}`);
  const done = await publish(o, body.id, over.errors);
  if (done.status !== 200) throw new Error(`Not published: ${done.body.error}`);
  return { ...d, id: body.id };
}
