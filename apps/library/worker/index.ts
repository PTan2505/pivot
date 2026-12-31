// The public library's server: the site, its API, the personal links, the previews' host and the address Claude Code
// connects to. docs/hosted-library-requirements.md says what it must hold to; "(A4)" and the like point there.
import OAuthProvider from "@cloudflare/workers-oauth-provider";
import { Hono } from "hono";
import { ZodError } from "zod";
import type { ApiError, Boot } from "../shared/api";
import { account } from "./account";
import { admin } from "./admin";
import { askToConnect, claude, connect } from "./claude";
import { copies } from "./copies";
import { drafts, sweepDrafts } from "./drafts";
import { backup, backupFailed } from "./backup";
import { isOpen, Refused, type Env } from "./env";
import { itemBySlug, itemDetail, items, listCards, servePreview } from "./items";
import { meOf, sessionOf, shutTo, type Ctx } from "./sessions";
import { signin, sweepSignins } from "./signin";

const app = new Hono<{ Bindings: Env }>();

app.onError((e, c) => {
  if (e instanceof Refused) return c.json({ error: e.message, ...e.more } satisfies ApiError, e.status);
  if (e instanceof ZodError || e instanceof SyntaxError)
    return c.json(
      {
        error:
          e instanceof ZodError
            ? `${e.issues[0].path.join(".") || "The request"}: ${e.issues[0].message}`
            : "The request can't be read.",
      },
      400,
    );
  console.error(c.req.method, new URL(c.req.url).pathname, e);
  return c.json({ error: "Something went wrong here. Try again." }, 500);
});

app.use(async (c, next) => {
  // a request that changes something has to come from the site's own pages; PIVOT's drafts carry a key instead
  const path = new URL(c.req.url).pathname;
  if (!["GET", "HEAD"].includes(c.req.method) && !path.startsWith("/api/drafts")) {
    if (c.req.header("origin") !== new URL(c.env.SITE_URL).origin)
      throw new Refused(403, "This request didn't come from the library.", { code: "origin" });
  }
  // closed: nothing is answered but who is asking; drafts carry their own key
  const free = ["/api/me", "/api/signout"].includes(path) || path.startsWith("/api/drafts");
  if (/^\/(api|media)\//.test(path) && !free && !isOpen(c.env) && shutTo(c.env, await sessionOf(c)))
    throw new Refused(403, "The library isn't open yet.", { code: "closed" });
  await next();
  if (path.startsWith("/api/")) c.header("cache-control", "private, no-store");
  if (!isOpen(c.env)) c.header("x-robots-tag", "noindex");
});

app.get("/robots.txt", (c) => c.text(`User-agent: *\n${isOpen(c.env) ? "Disallow: /api/" : "Disallow: /"}\n`));

app.route("/api/drafts", drafts);
app.route("/api/admin", admin);
app.route("/", signin);
app.route("/", items);
app.route("/", copies);
app.route("/", account);
app.route("/", connect);
app.all("/api/*", () => {
  throw new Refused(404, "There is no such address.");
});

// ---- pages ----------------------------------------------------------------------------------------------------------------------------

const policy = (env: Env) =>
  [
    "default-src 'none'",
    "script-src 'self'",
    // the interface sets sizes and positions on elements themselves
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    `frame-src ${env.PREVIEW_URL}`,
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");

/** A picture to ask for with the page, in windows this wide. */
type First = { src: string; media?: string };
const NARROW = "(max-width: 639.98px)";
const WIDE = "(min-width: 640px)";

/** Pages with words of their own while the library is closed. */
const ALWAYS = ["/signin", "/terms", "/privacy"];

/** The page with what it needs to draw at once: who is asking and the list, never a prompt, a command or code (C1). */
async function page(
  c: Ctx,
  more: Partial<Boot> = {},
  head?: { title: string; description?: string; image?: string },
  status = 200,
  /** The pictures the page opens with: asked for with the page, not once its script has run. */
  first: First[] = [],
) {
  const session = await sessionOf(c);
  // closed: every page is the same page, whatever was asked for and whether it exists
  const shut = shutTo(c.env, session);
  if (shut) {
    [more, status, first] = [{}, 200, []];
    if (!ALWAYS.includes(new URL(c.req.url).pathname)) head = undefined;
  }
  const [me, list, html] = await Promise.all([
    meOf(c.env, session),
    shut ? [] : listCards(c.env),
    c.env.ASSETS.fetch(new URL("/index.html", c.req.url)),
  ]);
  const boot: Boot = {
    me,
    items: list,
    previews: c.env.PREVIEW_URL,
    open: isOpen(c.env),
    ...(shut && { shut }),
    ...(c.env.OPERATOR && { operator: c.env.OPERATOR }),
    ...(c.env.CONTACT && { contact: c.env.CONTACT }),
    ...more,
  };
  const title = head ? `${head.title} · PIVOT` : "PIVOT: finished designs to build your app from";
  const about =
    head?.description ?? "Finished designs for apps and consoles. Copy one, and Claude Code builds your app from it.";
  const meta: [string, string][] = [
    ["og:title", head?.title ?? "PIVOT"],
    ["og:description", about],
    ...(head?.image ? ([["og:image", head.image]] as [string, string][]) : []),
  ];
  const res = new HTMLRewriter()
    .on("title", { element: (e) => void e.setInnerContent(title) })
    .on("meta[name=description]", { element: (e) => void e.setAttribute("content", about) })
    .on("head", {
      element(e) {
        const quoted = (s: string) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
        e.append(
          first
            .map(({ src, media }) => {
              const only = media ? ` media="${media}"` : "";
              return `<link rel="preload" as="image" href="${quoted(src)}"${only}>`;
            })
            .join(""),
          { html: true },
        );
        e.append(meta.map(([k, v]) => `<meta property="${k}" content="${quoted(v)}">`).join(""), { html: true });
        e.append(
          `<script type="application/json" id="boot">${JSON.stringify(boot).replaceAll("<", "\\u003c")}</script>`,
          { html: true },
        );
      },
    })
    .transform(html);
  const out = new Response(res.body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
  for (const [k, v] of Object.entries({
    "content-security-policy": policy(c.env),
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  }))
    out.headers.set(k, v);
  return out;
}

app.get("/connect", async (c) => {
  // an app came to ask, and nobody is signed in: sign in first, then back to the same question
  const session = await sessionOf(c);
  if (!session) {
    const u = new URL(c.req.url);
    return c.redirect(`/signin?${new URLSearchParams({ next: u.pathname + u.search })}`);
  }
  if (shutTo(c.env, session)) return page(c);
  let asked: Awaited<ReturnType<typeof askToConnect>>;
  try {
    asked = await askToConnect(c);
  } catch (e) {
    console.error("connect:", e instanceof Error ? e.message : e);
    return page(c, {}, { title: "Connect" }, 400);
  }
  const res = await page(c, { connect: asked.ask }, { title: "Connect" });
  for (const v of asked.cookies.getSetCookie()) res.headers.append("set-cookie", v);
  return res;
});

app.get("/d/:slug", async (c) => {
  const slug = c.req.param("slug");
  const owner = (await sessionOf(c))?.role === "owner";
  const item = await itemDetail(c.env, slug, owner);
  if (item)
    return page(
      c,
      { item },
      { title: item.name, description: item.description, image: `${c.env.SITE_URL}/media/${item.media}/card.webp` },
      200,
      // as the page itself chooses: a narrow window opens a project at phone width, anything else at desktop width
      item.kind === "Project"
        ? [
            { src: `/media/${item.media}/phone.webp`, media: NARROW },
            { src: `/media/${item.media}/desktop.webp`, media: WIDE },
          ]
        : [{ src: `/media/${item.media}/desktop.webp` }],
    );
  const row = await itemBySlug(c.env, slug);
  const withdrawn = !!row?.withdrawn_at;
  return page(
    c,
    { missing: { name: withdrawn ? row!.name : "", withdrawn } },
    { title: "Not here" },
    withdrawn ? 410 : 404,
  );
});

const PAGES: Record<string, string> = {
  "/signin": "Sign in",
  "/claude": "Use it in Claude Code",
  "/account": "Account",
  "/numbers": "Numbers",
  "/users": "Users",
  "/log": "Log",
  "/terms": "Terms",
  "/privacy": "Privacy",
};

app.get("*", async (c) => {
  const path = new URL(c.req.url).pathname;
  if (path === "/") {
    const top = [...(await listCards(c.env))].sort((a, b) => b.copies - a.copies || a.name.localeCompare(b.name));
    // the first row: one card in a narrow window, up to four in a wide one
    const first = top
      .slice(0, 4)
      .map((i, n): First => ({ src: `/media/${i.media}/card.webp`, ...(n && { media: WIDE }) }));
    return page(c, {}, undefined, 200, first);
  }
  if (PAGES[path] || path.startsWith("/drafts/")) return page(c, {}, { title: PAGES[path] ?? "Draft" });
  if (path !== "/index.html") {
    const file = await c.env.ASSETS.fetch(c.req.raw);
    if (file.ok || file.status === 304) {
      // a file of the build has its content in its name, so a browser never needs to ask again
      if (!path.startsWith("/assets/")) return file;
      const kept = new Response(file.body, file);
      kept.headers.set("cache-control", "public, max-age=31536000, immutable");
      return kept;
    }
  }
  return page(c, { missing: { name: "", withdrawn: false } }, { title: "Not here" }, 404);
});

// ---- the whole --------------------------------------------------------------------------------------------------------------------------

let provider: { site: string; is: OAuthProvider<Env> } | null = null;
const providerFor = (env: Env) => {
  if (provider?.site !== env.SITE_URL)
    provider = {
      site: env.SITE_URL,
      is: new OAuthProvider<Env>({
        apiRoute: "/mcp",
        apiHandler: claude as never,
        defaultHandler: { fetch: (req: Request, e: Env, ctx: ExecutionContext) => app.fetch(req, e, ctx) } as never,
        authorizeEndpoint: "/connect",
        tokenEndpoint: "/oauth/token",
        clientRegistrationEndpoint: "/oauth/register",
        scopesSupported: ["library"],
        requiredScopes: ["library"],
        resourceMetadata: { resource: `${env.SITE_URL}/mcp`, resource_name: "PIVOT library" },
      }),
    };
  return provider.is;
};

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { host } = new URL(req.url);
    if (host === new URL(env.PREVIEW_URL).host) return servePreview(req, env);
    // one address: another name pointed at this server gets nothing (DNS rebinding, copies of the site)
    if (host !== new URL(env.SITE_URL).host) return new Response("Not here.", { status: 421 });
    return providerFor(env).fetch(req, env, ctx);
  },
  /** Once a day: the backup, drafts past their 30 days, and sessions and links that are over. One failing stops no other. */
  async scheduled(_: unknown, env: Env): Promise<void> {
    const saved = await backup(env).catch(async (e: unknown) => {
      console.error("backup:", e);
      await backupFailed(env);
      return null;
    });
    const done = await Promise.allSettled([sweepDrafts(env), sweepSignins(env)]);
    for (const d of done) if (d.status === "rejected") console.error("nightly:", d.reason);
    // Cloudflare then lists the night as failed
    if (!saved || done.some((d) => d.status === "rejected")) throw new Error("The nightly work wasn't finished.");
  },
};
