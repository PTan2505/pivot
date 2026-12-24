// Writes src/scene/glyphs.json: the outlines (in em) of the letters the 3D scene cuts out of its typefaces.
// Run `pnpm --filter site glyphs` after changing the words below or a @fontsource package.
import { readFileSync, writeFileSync } from "node:fs";
import opentype from "opentype.js";

const HEADLINE = "Aa Design the UI before Claude Code builds it.";
const FONTS = {
  geist: { file: "geist/files/geist-latin-500-normal.woff", text: HEADLINE },
  // Steel sets the headline in capitals
  mono: { file: "geist-mono/files/geist-mono-latin-500-normal.woff", text: HEADLINE + HEADLINE.toUpperCase() },
  caslon: { file: "libre-caslon-text/files/libre-caslon-text-latin-400-normal.woff", text: HEADLINE },
};

const round = (n) => Math.round(n * 1e4) / 1e4;
const load = (file) => {
  const b = readFileSync(new URL(`../node_modules/@fontsource/${file}`, import.meta.url));
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};

/** opentype.js draws y downwards; three.js wants it upwards. */
function command(c) {
  const at = (x, y) => [round(x), round(-y)];
  if (c.type === "Z") return ["Z"];
  if (c.type === "Q") return ["Q", ...at(c.x1, c.y1), ...at(c.x, c.y)];
  if (c.type === "C") return ["C", ...at(c.x1, c.y1), ...at(c.x2, c.y2), ...at(c.x, c.y)];
  return [c.type, ...at(c.x, c.y)];
}

const out = {};
for (const [name, { file, text }] of Object.entries(FONTS)) {
  const font = load(file);
  const letters = [...new Set(text)];
  const g = {};
  const k = {};
  for (const a of letters) {
    const glyph = font.charToGlyph(a);
    g[a] = { a: round(glyph.advanceWidth / font.unitsPerEm), d: glyph.getPath(0, 0, 1).commands.map(command) };
    for (const b of letters) {
      const kern = font.getKerningValue(glyph, font.charToGlyph(b));
      if (kern) k[a + b] = round(kern / font.unitsPerEm);
    }
  }
  out[name] = { g, k };
}
writeFileSync(new URL("../src/scene/glyphs.json", import.meta.url), JSON.stringify(out) + "\n");
