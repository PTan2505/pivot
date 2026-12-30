#!/usr/bin/env node
// A house style as one stylesheet, its typeface inside (craft/house.md):
//
//   node house-style.mjs <quiet|big-figures|ruled|warm> [--lang <code>] [--face <name>] > look.css
//
// house.css and charts.css, then the style's own sheet, then its font as data, so a mockup is one file that needs no network. Every
// style brings its own face, --face swaps it for another one here; --lang adds the letters of a language Latin alone can't write (vi, pl, cs, tr…).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CRAFT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../craft");
const VARIABLE = { weight: "100 900" };
const VIETNAMESE = [400, 500, 600].map((w) => ({
  family: "Be Vietnam Pro",
  file: "be-vietnam-pro",
  weight: w,
  end: `-${w}`,
}));
const MONO = [400, 500].map((w) => ({ family: "Geist Mono", file: "geist-mono", weight: w, end: `-${w}` }));
export const STYLES = {
  quiet: [{ family: "Geist", file: "geist", ...VARIABLE }],
  "big-figures": VIETNAMESE,
  ruled: [{ family: "Geist", file: "geist", ...VARIABLE }, ...MONO],
  warm: [{ family: "Manrope", file: "manrope", weight: "200 800" }],
};
const RANGES = {
  latin:
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  "latin-ext":
    "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
  vietnamese:
    "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB",
};
/** Languages the Latin file can write by itself. */
const PLAIN = new Set(["en", "de", "fr", "es", "it", "pt", "nl", "da", "sv", "no", "nb", "fi", "is", "ca"]);

/** The faces --face can put in the place of a style's own. */
export const FACES = { geist: STYLES.quiet, "be-vietnam-pro": VIETNAMESE, manrope: STYLES.warm };

export function houseStyle(style, lang = "en", face = "") {
  if (!STYLES[style]) throw new Error(`Styles: ${Object.keys(STYLES).join(", ")}`);
  if (face && !FACES[face]) throw new Error(`Faces: ${Object.keys(FACES).join(", ")}`);
  // the monospace of a style stays: only the face people read changes
  const faces = face ? [...FACES[face], ...STYLES[style].filter((f) => f.family.endsWith("Mono"))] : STYLES[style];
  const sets = ["latin"];
  if (!PLAIN.has(lang)) sets.push("latin-ext");
  if (lang === "vi") sets.push("vietnamese");
  const read = (...p) => fs.readFileSync(path.join(CRAFT, ...p));
  const fonts = faces.flatMap((f) =>
    sets.map((set) => {
      const data = read("fonts", `${f.file}-${set}${f.end ?? ""}.woff2`).toString("base64");
      return `@font-face{font-family:"${f.family}";font-weight:${f.weight};font-display:swap;src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${RANGES[set]}}`;
    }),
  );
  const swap = face ? `[data-theme] { --font: "${faces[0].family}", system-ui, sans-serif; }` : "";
  return [
    read("house.css"),
    read("charts.css"),
    style === "quiet" ? "" : read("styles", `${style}.css`),
    swap,
    ...fonts,
  ]
    .filter(String)
    .join("\n");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const option = (name) => (args.includes(name) ? (args.splice(args.indexOf(name), 2)[1] ?? "") : "").toLowerCase();
  const lang = option("--lang").split("-")[0] || "en";
  const face = option("--face");
  try {
    process.stdout.write(houseStyle(args[0], lang, face));
  } catch (e) {
    console.error(`Couldn't write the style: ${e.message}`);
    process.exit(1);
  }
}
