// How far a component's preview may be from 21st's (fidelity.ts, docs/preview-fidelity-plan.md Phase 1): the signals
// read from the code and the built page, the verdict, and (with Chromium) what the page does when it opens.
import fsp from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { playwrightStatus } from "../src/capture";
import {
  checkPage,
  classSelector,
  fidelityOf,
  isReferenceUrl,
  isUtility,
  undefinedVars,
  unstyledClasses,
  type PageCheck,
} from "../src/fidelity";

const quiet: PageCheck = { errors: [], blocked: [], empty: false };

describe("signals from the code and the built page", () => {
  it("writes a class's selector the way Tailwind does", () => {
    expect(classSelector("hover:bg-muted")).toBe(".hover\\:bg-muted");
    expect(classSelector("grid-cols-[auto_minmax(0,1fr)]")).toBe(".grid-cols-\\[auto_minmax\\(0\\,1fr\\)\\]");
    expect(classSelector("size-0.5")).toBe(".size-0\\.5");
  });

  it("lists the classes in class strings that produced no CSS", () => {
    const html = "<style>.flex{display:flex}.p-4{padding:1rem}.gap-2{gap:.5rem}.hover\\:bg-muted:hover{}</style>";
    const code = [
      'export const A = () => <div className="flex p-4 gap-2 bg-chart-9 hover:bg-muted">',
      // a template's dynamic part is left out
      "<span className={`flex p-4 ${tone} shadow-glow`} />",
      // marker classes make no CSS of their own
      '<li className="group flex p-4 peer/item">',
      // one word can't be told from other text, and prose isn't a class string
      '<b className="nonsense-one" aria-label="Search the chats here" />',
      // a string that is mostly unknown words isn't a class string
      '<i className="flex alpha-one beta-two gamma-three" />',
    ].join("\n");
    expect(unstyledClasses([{ path: "demo.tsx", code }], html)).toEqual(["bg-chart-9", "shadow-glow"]);
    // only script files are read
    expect(unstyledClasses([{ path: "theme.css", code }], html)).toEqual([]);
  });

  it("reads CSS only, and reports only Tailwind utilities", () => {
    // `e.page` in the bundle is no `.page` rule; prose that happens to hold two class-like words isn't reported
    const html = "<style>.flex{}.p-4{}</style><script>const e={page:1};e.page;e.year;</script>";
    const code = [
      'const a = <p className="flex p-4 edge-tile bg-chart-9" />;',
      'const b = "Moving the page to flex p-4 next year";',
    ].join("\n");
    expect(unstyledClasses([{ path: "c.tsx", code }], html)).toEqual(["bg-chart-9"]);
    expect(isUtility("data-[state=open]:-translate-x-1/2")).toBe(true);
    expect(isUtility("[mask-image:linear-gradient(black,transparent)]")).toBe(true);
    expect(isUtility("edge-tile")).toBe(false);
    expect(isUtility("year")).toBe(false);
  });

  it("finds CSS that a component ships in its own script", () => {
    const html = '<script>const CSS=".chatcn-scroll{scrollbar-width:thin}.flex{display:flex}"</script>';
    const code = 'const x = <div className="flex chatcn-scroll" />;';
    expect(unstyledClasses([{ path: "c.tsx", code }], html)).toEqual([]);
  });

  it("lists the CSS variables used with no fallback that nothing defines", () => {
    const html = "<style>:root{--background:#fff;--color-card:#eee}</style>";
    const code = [
      "const a = { color: 'var(--background)', b: 'var(--brand)', c: 'var(--soft, 4px)' };",
      '<div className="bg-(color:--chip) rounded-(--radius-card) bg-(--color-card)" />',
      "<div style={{ '--own': '1px', width: 'var(--own)' }} />",
      "el.style.setProperty('--live', '2px'); const w = 'var(--live)';",
      "const t = 'var(--tw-ring-color)';",
      // a library that sets a variable at run time keeps its name as a string
      'const keys = ["--anchor-width"]; const w = "var(--anchor-width)";',
    ].join("\n");
    expect(undefinedVars([{ path: "demo.tsx", code }], html)).toEqual(["--brand", "--chip", "--radius-card"]);
  });

  it("accepts 21st's image host only, over https", () => {
    expect(isReferenceUrl("https://cdn.21st.dev/a/b/preview.webp")).toBe(true);
    expect(isReferenceUrl("http://cdn.21st.dev/a.webp")).toBe(false);
    expect(isReferenceUrl("https://evil.example/cdn.21st.dev.webp")).toBe(false);
    expect(isReferenceUrl(undefined)).toBe(false);
  });
});

describe("the verdict", () => {
  const files = [{ path: "demo.tsx", code: 'const x = <div className="flex p-4" />;' }];
  const html = "<style>.flex{}.p-4{}</style>";

  it("is clean with no signal, and keeps the score and the reference size", async () => {
    const { report: r } = await fidelityOf(files, html, "/x.html", {
      page: async () => ({ ...quiet, score: 0.91, reference: { width: 1600, height: 1154 } }),
    });
    expect(r).toMatchObject({ verdict: "clean", reasons: [], score: 0.91, reference: { width: 1600, height: 1154 } });
    expect(r.checkedAt).toMatch(/^\d{4}-/);
  });

  it("is check with any signal, each in plain words", async () => {
    const { report: r } = await fidelityOf(
      [
        {
          path: "demo.tsx",
          code: 'const x = <div className="flex p-4 bg-chart-9" style={{ color: "var(--brand)" }} />;',
        },
      ],
      html,
      "/x.html",
      {
        page: async () => ({
          errors: ["TypeError: x is undefined"],
          blocked: [{ host: "images.unsplash.com", count: 3 }],
          empty: true,
        }),
      },
    );
    expect(r.verdict).toBe("check");
    expect(r.reasons).toEqual([
      "The page threw 1 error: TypeError: x is undefined",
      "3 requests refused, since the preview has no network: images.unsplash.com (3).",
      "1 class produced no CSS: bg-chart-9.",
      "1 CSS variable used but never defined: --brand.",
      "The preview rendered almost nothing.",
    ]);
  });

  it("is unknown when the page can't be opened, unless the code already shows a signal", async () => {
    const broken = async () => {
      throw new Error("Executable doesn't exist");
    };
    const { report: r } = await fidelityOf(files, html, "/x.html", { page: broken });
    expect(r).toMatchObject({ verdict: "unknown", reasons: [] });
    expect(r.note).toContain("couldn't be opened");
    const { report: withSignal } = await fidelityOf(
      [{ path: "demo.tsx", code: 'const x = <div className="flex p-4 bg-chart-9" />;' }],
      html,
      "/x.html",
      { page: broken },
    );
    expect(withSignal.verdict).toBe("check");
  });

  it("says why there is no score", async () => {
    const { report: r } = await fidelityOf(files, html, "/x.html", {
      referenceNote: "There is no 21st preview image to compare with.",
      page: async () => quiet,
    });
    expect(r).toMatchObject({ verdict: "clean", note: "There is no 21st preview image to compare with." });
    expect(r.score).toBeUndefined();
  });
});

const chromium = await playwrightStatus();
let tmp: string;
let server: http.Server;
let hits = 0;

beforeAll(async () => {
  tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "pivot-fidelity-"));
  server = http.createServer((_req, res) => {
    hits++;
    res.end("x");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
});
afterAll(async () => {
  server.close();
  await fsp.rm(tmp, { recursive: true, force: true });
});

const READY =
  '<script>requestAnimationFrame(()=>requestAnimationFrame(()=>parent.postMessage({type:"21st-preview-ready"},"*")))</script>';

/** A white picture with a black box and a grey box, side by side or stacked. */
async function picture(width: number, height: number, layout: "row" | "column") {
  const box = (w: number, h: number, v: number) =>
    sharp({ create: { width: Math.round(w), height: Math.round(h), channels: 3, background: { r: v, g: v, b: v } } })
      .png()
      .toBuffer();
  const [a, b] =
    layout === "row"
      ? [
          { input: await box(width * 0.3, height * 0.5, 0), left: width * 0.15, top: height * 0.25 },
          { input: await box(width * 0.3, height * 0.5, 140), left: width * 0.55, top: height * 0.25 },
        ]
      : [
          { input: await box(width * 0.5, height * 0.3, 0), left: width * 0.25, top: height * 0.15 },
          { input: await box(width * 0.5, height * 0.3, 140), left: width * 0.25, top: height * 0.55 },
        ];
  return sharp({ create: { width, height, channels: 3, background: { r: 255, g: 255, b: 255 } } })
    .composite([
      { ...a, left: Math.round(a.left), top: Math.round(a.top) },
      { ...b, left: Math.round(b.left), top: Math.round(b.top) },
    ])
    .webp({ lossless: true })
    .toBuffer();
}

describe.skipIf(!chromium.installed)("opening the page in Chromium", () => {
  it("counts errors and refused requests, and compares with 21st's picture at its size", async () => {
    const port = (server.address() as { port: number }).port;
    const page = `<!doctype html><html><body style="margin:0;background:#fff">
<div style="position:absolute;left:15vw;top:25vh;width:30vw;height:50vh;background:#000"></div>
<div style="position:absolute;left:55vw;top:25vh;width:30vw;height:50vh;background:rgb(140,140,140)"></div>
<img style="opacity:0;position:absolute" src="http://127.0.0.1:${port}/photo.png"><img style="opacity:0;position:absolute" src="https://images.example/a.png">
<script>setTimeout(() => { throw new Error("boom in the demo"); });</script>${READY}</body></html>`;
    const file = path.join(tmp, "page.html");
    await fsp.writeFile(file, page);
    const before = hits;

    const same = await checkPage(file, { reference: await picture(1164, 872, "row") });
    expect(hits).toBe(before); // nothing left the page
    expect(same.errors.some((e) => e.includes("boom in the demo"))).toBe(true);
    expect(same.blocked).toEqual(
      expect.arrayContaining([
        { host: `127.0.0.1:${port}`, count: 1 },
        { host: "images.example", count: 1 },
      ]),
    );
    expect(same.empty).toBe(false);
    expect(same.reference).toEqual({ width: 1164, height: 872 });
    // PIVOT's screenshot of the page as checked, at the size of 21st's image
    expect(await sharp(same.shot!).metadata()).toMatchObject({ format: "png", width: 1164, height: 872 });
    // an image over 1400 px wide is taken at device scale 2: the frame is half its size, and the score still holds
    const retina = await checkPage(file, { reference: await picture(1600, 1154, "row") });
    const other = await checkPage(file, { reference: await picture(1164, 872, "column") });
    expect(same.score!).toBeGreaterThan(0.9);
    expect(retina.score!).toBeGreaterThan(0.9);
    expect(await sharp(retina.shot!).metadata()).toMatchObject({ width: 1600, height: 1154 });
    expect(other.score!).toBeLessThan(same.score! - 0.2);
  }, 60_000);

  it("sees an empty render, and says when 21st's picture can't be read", async () => {
    const file = path.join(tmp, "empty.html");
    await fsp.writeFile(file, `<!doctype html><html><body style="margin:0;background:#fff">${READY}</body></html>`);
    const r = await checkPage(file, { reference: Buffer.from("not an image") });
    expect(r).toMatchObject({ empty: true, errors: [], blocked: [] });
    expect(r.note).toBe("21st's preview image isn't a WebP, PNG or JPEG.");
    expect(r.score).toBeUndefined();
  }, 60_000);
});
