#!/usr/bin/env node
// Tries a mockup the way its users will, in PIVOT's own Chromium: the task scripts an agent would otherwise write from
// nothing for every design (docs/pivot-skills-plan.md). mockup-check.mjs measures how it looks; this says whether it works.
//
//   node mockup-try.mjs <mockup.html> <tries.mjs> [--out <folder>] [--only "<words of a try's name>"]
//
// tries.mjs lists the tasks, each on a fresh copy of the mockup, several side by side:
//
//   export default [
//     { name: "Lead takes the incident", page: "Shift", run: async (t) => {
//         await t.press("Take incident");
//         await t.fill("Note", "Fan stopped");
//         await t.press("Take incident", { twice: true });
//         await t.sees("Taken by Huy at 10:20");
//       } },
//     { name: "Phone, no signal", page: 6, width: 390, height: 844, run: async (t) => { … } },
//   ];
//
// `t` has: press(what, { twice }), fill(field, text), key(name), go(page), sees(text), hides(text), equal(got, wanted, what),
// text(selector), shot(label), and `page` (Playwright's) for the rest. `what` is a control's words or a CSS selector; with a
// dialog open its own controls come first. Every try ends in a screenshot; with --out they are also joined on one picture.
// Exit code: 0 all passed, 1 one failed, 3 couldn't run.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { contactSheet, settled, withBrowser } from "./mockup-check.mjs";
import { guardContext } from "./motion-qa.mjs";

const AT_ONCE = Math.min(4, Math.max(1, Math.floor(os.cpus().length / 3)));
const LONGEST = 30_000;
const ROLES = [
  "button",
  "link",
  "menuitem",
  "menuitemradio",
  "menuitemcheckbox",
  "tab",
  "option",
  "radio",
  "checkbox",
  "switch",
];
const DIALOGS = "dialog[open], [role=dialog], [role=alertdialog]";
const isSelector = (what) => /^[#.[]|^[a-z]+[#.[:]|[>]/.test(what);

/** What a try works with. `picture` stores a screenshot under a label. */
function hands(page, picture) {
  const shown = (locator) => locator.filter({ visible: true });
  const first = async (places) => {
    for (const place of places) if (await place.count()) return place.first();
    return null;
  };
  const control = async (what) => {
    if (isSelector(what)) return first([shown(page.locator(what))]);
    const dialogs = shown(page.locator(DIALOGS));
    const n = await dialogs.count();
    const scopes = [...(n ? [dialogs.nth(n - 1)] : []), page];
    const places = [];
    for (const scope of scopes)
      for (const exact of [true, false]) {
        const [head, ...rest] = ROLES.map((role) => scope.getByRole(role, { name: what, exact }));
        places.push(shown(rest.reduce((all, one) => all.or(one), head)), shown(scope.getByText(what, { exact })));
      }
    return first(places);
  };
  const wait = () => settled(page);
  const has = async (text) => (await shown(page.getByText(text)).count()) > 0;
  /** Waits up to 1.5 s for something to become true: a page may answer after its motion. */
  const until = async (test) => {
    for (const end = Date.now() + 1500; ; await page.waitForTimeout(60)) {
      if (await test()) return true;
      if (Date.now() > end) return false;
    }
  };
  const t = {
    page,
    async press(what, { twice = false } = {}) {
      const el = await control(what);
      if (!el) throw new Error(`nothing to press called "${what}"`);
      await el[twice ? "dblclick" : "click"]({ timeout: 3000 }).catch((e) => {
        throw new Error(`"${what}" can't be pressed: ${e.message.split("\n")[0]}`);
      });
      await wait();
    },
    async fill(field, text) {
      const el = await first(
        isSelector(field)
          ? [shown(page.locator(field))]
          : [
              shown(page.getByLabel(field)),
              shown(page.getByPlaceholder(field)),
              shown(page.getByRole("textbox", { name: field })),
            ],
      );
      if (!el) throw new Error(`no field called "${field}"`);
      await el.fill(text, { timeout: 3000 });
      await wait();
    },
    async key(name) {
      await page.keyboard.press(name);
      await wait();
    },
    async go(to) {
      const found = await page.evaluate((wanted) => {
        const all = [...document.querySelectorAll(".pv-bar input[type=radio]")];
        const name = (i) => (i.labels?.[0]?.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase();
        const it = all[Number(wanted) - 1] ?? all.find((i) => name(i) === String(wanted).toLowerCase());
        it?.click();
        return Boolean(it);
      }, to);
      if (!found) throw new Error(`no page "${to}" in the page bar`);
      await wait();
    },
    async sees(text) {
      if (!(await until(() => has(text)))) throw new Error(`"${text}" isn't on the screen`);
    },
    async hides(text) {
      if (!(await until(async () => !(await has(text))))) throw new Error(`"${text}" is still on the screen`);
    },
    equal(got, wanted, what = "value") {
      if (got !== wanted) throw new Error(`${what} is ${JSON.stringify(got)}, not ${JSON.stringify(wanted)}`);
    },
    async text(selector) {
      const el = await first([shown(page.locator(selector))]);
      if (!el) throw new Error(`nothing at ${selector}`);
      return (await el.innerText()).replace(/\s+/g, " ").trim();
    },
    shot: (label) => picture(label),
  };
  return t;
}

export async function tryAll(browser, file, tries, { out = null } = {}) {
  const results = new Array(tries.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, tries.length) }, async () => {
      while (next < tries.length) {
        const i = next++;
        const { name, page: to, width = 1440, height = 900, run } = tries[i];
        const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
        const pictures = [];
        let failed = null;
        let timer;
        try {
          await guardContext(context);
          const page = await context.newPage();
          page.on("pageerror", (e) => (failed ??= `the page threw: ${e.message.split("\n")[0]}`));
          const picture = async (label) => {
            if (!out) return;
            const shot = path.join(out, `try-${String(i + 1).padStart(2, "0")}-${pictures.length + 1}.png`);
            await page.screenshot({ path: shot });
            pictures.push({ file: shot, label });
          };
          await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
          await page.evaluate(() => document.fonts.ready.then(() => true));
          const t = hands(page, picture);
          try {
            if (to !== undefined) await t.go(to);
            await Promise.race([
              run(t),
              new Promise((_, no) => {
                timer = setTimeout(() => no(new Error("took longer than 30 s")), LONGEST);
              }),
            ]);
          } catch (e) {
            failed ??= e.message.split("\n")[0];
          }
          await picture(`${failed ? "FAIL " : ""}${name}`);
        } catch (e) {
          failed ??= e.message.split("\n")[0];
        } finally {
          clearTimeout(timer);
          await context.close();
        }
        results[i] = { name, failed, pictures };
      }
    }),
  );
  const pictures = results.flatMap((r) => r.pictures);
  let sheet = null;
  if (out && pictures.length) {
    sheet = path.join(out, "tries.png");
    await contactSheet(browser, sheet, pictures, { columns: pictures.length > 4 ? 3 : 2, tallest: 1.2 });
  }
  return { results, sheet };
}

async function main(argv) {
  const rest = [];
  let out = null;
  let only = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") out = path.resolve(argv[++i] ?? "");
    else if (argv[i] === "--only") only = (argv[++i] ?? "").toLowerCase();
    else if (argv[i].startsWith("--")) throw new Error(`Unknown option ${argv[i]}`);
    else rest.push(path.resolve(argv[i]));
  }
  if (rest.length !== 2)
    throw new Error('Usage: mockup-try.mjs <mockup.html> <tries.mjs> [--out <folder>] [--only "<words>"]');
  const [file, list] = rest;
  fs.accessSync(file, fs.constants.R_OK);
  const all = (await import(pathToFileURL(list).href)).default;
  if (!Array.isArray(all) || !all.length || all.some((t) => !t?.name || typeof t.run !== "function"))
    throw new Error("The tries file exports a list by default, each with a name and a run function");
  const tries = only ? all.filter((t) => t.name.toLowerCase().includes(only)) : all;
  if (!tries.length) throw new Error(`No try is called "${only}"`);
  if (out) fs.mkdirSync(out, { recursive: true });
  const { results, sheet } = await withBrowser((browser) => tryAll(browser, file, tries, { out }));
  const bad = results.filter((r) => r.failed);
  for (const r of results) console.log(r.failed ? `  FAIL  ${r.name}: ${r.failed}` : `  ok    ${r.name}`);
  console.log(`${results.length - bad.length} of ${results.length} passed${sheet ? ` · ${sheet}` : ""}`);
  return bad.length ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)))
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`Couldn't try it: ${e.message}`);
      process.exit(3);
    },
  );
