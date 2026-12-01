// PIVOT's pictures of a built preview (record-page.ts), with Playwright's Chromium: the two screenshots at their sizes,
// a WebM video, and no request leaves the page.
import fsp from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { playwrightStatus } from "../src/capture";
import { recordPage, SETTLE_MAX_MS } from "../src/record-page";

const chromium = await playwrightStatus();
let tmp: string;
let server: http.Server;
let hits = 0;

beforeAll(async () => {
  tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "pivot-record-"));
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

describe.skipIf(!chromium.installed)("recording a built preview", () => {
  it("takes a desktop and a phone screenshot and a video, offline", async () => {
    const port = (server.address() as { port: number }).port;
    const html = `<!doctype html><html><body style="margin:0;background:#111;color:#eee">
<div style="height:2400px;font:48px sans-serif;padding:40px">A tall page</div>
<img src="http://127.0.0.1:${port}/beacon.png">
<script>fetch("http://127.0.0.1:${port}/api").catch(() => {});
requestAnimationFrame(() => requestAnimationFrame(() => parent.postMessage({ type: "21st-preview-ready" }, "*")));</script>
</body></html>`;
    const file = path.join(tmp, "page.html");
    await fsp.writeFile(file, html);
    const r = await recordPage(file, tmp);
    expect(await sharp(r.desktop).metadata()).toMatchObject({ format: "png", width: 2880, height: 1800 });
    expect(await sharp(r.mobile).metadata()).toMatchObject({ format: "png", width: 780, height: 1688 });
    // WebM starts with the EBML header
    expect(r.video.subarray(0, 4).toString("hex")).toBe("1a45dfa3");
    expect(r.video.byteLength).toBeGreaterThan(10_000);
    expect(hits).toBe(0);
  }, 60_000);

  it("pictures the page once its count-ups and entrances have finished (added 2026-11-30)", async () => {
    // a CSS transition that starts after 1.5 s turns the top red; a script rewrites a box every 100 ms for 2.5 s and
    // ends green; a spinner loops for ever and doesn't hold the picture back
    const html = `<!doctype html><html><head><style>
@keyframes spin { to { transform: rotate(360deg) } }
body { margin: 0; background: #111 }
#top { height: 200px; background: #111; transition: background-color 300ms 1500ms }
#top.in { background: #ff0000 }
#box { height: 200px; background: #0000ff }
#spin { width: 20px; height: 20px; background: #888; animation: spin 1s linear infinite }
</style></head><body><div id="top"></div><div id="box">0</div><div id="spin"></div>
<script>
requestAnimationFrame(() => { document.getElementById("top").classList.add("in"); });
let n = 0;
const tick = () => {
  const box = document.getElementById("box");
  box.textContent = String(++n);
  if (n < 25) setTimeout(tick, 100); else box.style.background = "#00ff00";
};
setTimeout(tick, 100);
requestAnimationFrame(() => requestAnimationFrame(() => parent.postMessage({ type: "21st-preview-ready" }, "*")));
</script></body></html>`;
    const file = path.join(tmp, "settle.html");
    await fsp.writeFile(file, html);
    const started = Date.now();
    const r = await recordPage(file, tmp);
    const px = async (png: Buffer, x: number, y: number) => {
      const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
      const i = (y * info.width + x) * info.channels;
      return [data[i], data[i + 1], data[i + 2]];
    };
    for (const png of [r.desktop, r.mobile]) {
      expect(await px(png, 20, 100)).toEqual([255, 0, 0]); // the delayed transition has run
      expect(await px(png, 20, 500)).toEqual([0, 255, 0]); // the script's last change is in
    }
    // the spinner never stops, yet neither picture waited for the cap
    expect(Date.now() - started).toBeLessThan(2 * SETTLE_MAX_MS + 10_000);
  }, 60_000);
});
