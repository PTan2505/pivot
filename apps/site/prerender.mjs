// Renders the page to HTML at build time and puts it into dist/index.html, so it reads without
// JavaScript (and for crawlers and link previews); src/main.tsx then hydrates it.
import { readFileSync, rmSync, writeFileSync } from "node:fs";

const { render } = await import("./dist-ssr/entry-server.js");
const file = new URL("./dist/index.html", import.meta.url);
const html = readFileSync(file, "utf8").replace("<!--app-->", render());
writeFileSync(file, html);
rmSync(new URL("./dist-ssr", import.meta.url), { recursive: true, force: true });
console.log(`prerendered dist/index.html (${html.length} bytes)`);
