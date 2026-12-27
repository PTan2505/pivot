// A component's preview sits in the middle of its view (preview-centre.ts), measured in Chromium.
import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { playwrightStatus } from "../src/capture";
import { withCentre } from "../src/preview-centre";

const installed = (await playwrightStatus()).installed;
const VIEW = { width: 1000, height: 600 };

/** A built page in miniature: Tailwind's layers, then the demo mounted by a script, as React does. */
const page = (demo: string) =>
  withCentre(
    `<!doctype html><html><head><style>@layer theme,base,components,utilities;@layer base{*{box-sizing:border-box;margin:0;padding:0}button{border:0}}@layer utilities{.w-full{width:100%}.max{max-width:400px}.p-8{padding:32px}.screen{min-height:100vh}.flex{display:flex}.between{justify-content:space-between}.if{display:inline-flex}.bg{background:#123}.ml{margin-left:40px}}</style></head><body><div id="root"></div><script>document.getElementById("root").innerHTML=${JSON.stringify(demo)}</script></body></html>`,
  );

describe.skipIf(!installed)("a component's preview is centred", () => {
  let browser: Browser;
  beforeAll(async () => {
    const { chromium } = await import("playwright");
    browser = await chromium.launch();
  });
  afterAll(() => browser?.close());

  const box = async (demo: string, view = VIEW) => {
    const p = await browser.newPage({ viewport: view });
    await p.setContent(page(demo), { waitUntil: "load" });
    await p.waitForTimeout(50);
    const r = await p.evaluate(() => {
      const b = document.getElementById("x")!.getBoundingClientRect();
      const d = document.documentElement;
      return { x: b.x, y: b.y, w: b.width, h: b.height, sideways: d.scrollWidth - d.clientWidth };
    });
    await p.close();
    return r;
  };
  const CARD = `<div id="x" style="width:300px;height:200px"></div>`;
  const centred = { x: 350, y: 200, w: 300, h: 200 };

  it.each([
    ["a card with its own width", CARD],
    ["a card in a padded wrapper", `<div class="p-8">${CARD}</div>`],
    ["a card at the top left of a page with a background", `<main class="screen p-8 bg">${CARD}</main>`],
    [
      "a page that centres itself",
      `<main class="screen flex" style="align-items:center;justify-content:center">${CARD}</main>`,
    ],
  ])("%s", async (_, demo) => {
    expect(await box(demo)).toMatchObject(centred);
  });

  it("a w-full card with a max width, and a lone button", async () => {
    expect(await box(`<div id="x" class="w-full max" style="height:100px"></div>`)).toMatchObject({
      x: 300,
      y: 250,
      w: 400,
    });
    const b = await box(`<button id="x" class="if"><i style="width:120px;height:40px"></i></button>`);
    expect(b).toMatchObject({ x: 440, y: 280, w: 120, h: 40 });
  });

  it("keeps full-width sections full width, and what is inside them where it was", async () => {
    const bar = `<header id="x" class="flex between p-8"><b>Logo</b><b>Menu</b></header>`;
    expect(await box(bar)).toMatchObject({ x: 0, w: 1000 });
    expect(await box(`<section class="w-full p-8">${CARD}</section>`)).toMatchObject({ x: 32, y: 200 });
    // an app layout: a full-width header stays at the top of its page
    expect(await box(`<main class="screen"><header id="x" style="height:60px"></header></main>`)).toMatchObject({
      y: 0,
    });
  });

  it("starts at the top left when it is bigger than the view, so all of it can be scrolled to", async () => {
    const big = await box(`<div id="x" style="width:1400px;height:900px"></div>`);
    expect(big).toMatchObject({ x: 0, y: 0, sideways: 400 });
    expect(await box(CARD, { width: 280, height: 150 })).toMatchObject({ x: 0, y: 0 });
  });
});
