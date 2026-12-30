#!/usr/bin/env node
// Prepares one of your saved designs for the public library and shows what came out (SPEC §26). Everything stays on
// this computer: PIVOT does the work, this only asks for it and waits.
//
//   node scripts/library-draft.mjs "<design's name or id>" [--url http://127.0.0.1:4321] [--out <folder>]
//
// --out also writes the draft's files there: the zip, the preview, the pictures, the prompt and the report.
// Exit code: 0 ready, 1 refused or failed.
import fs from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { url: { type: "string", default: "http://127.0.0.1:4321" }, out: { type: "string" } },
});
const wanted = positionals[0];
const base = new URL(values.url);
if (!wanted) fail('Name the design: node scripts/library-draft.mjs "Clearwater CRM"');
if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname)) fail("PIVOT answers on this computer only.");

function fail(message) {
  console.error(message);
  process.exit(1);
}
async function call(pathname, init) {
  const res = await fetch(new URL(pathname, base), init).catch(() => null);
  if (!res) fail(`No PIVOT answers at ${base.origin}. Start it with npm start.`);
  if (!res.ok) fail((await res.json().catch(() => ({}))).error ?? `PIVOT answered ${res.status}.`);
  return res;
}

const { token } = await (await call("/api/settings/token")).json();
const id = /^[0-9a-f-]{36}$/i.test(wanted);
let { draft } = await (
  await call("/api/library/drafts", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(id ? { id: wanted } : { name: wanted }),
  })
).json();

let said = 0;
const progress = () => {
  for (; said < draft.report.steps.length; said++) {
    const s = draft.report.steps[said];
    console.log(`  ${s.step.padEnd(9)} ${s.note} (${(s.ms / 1000).toFixed(1)}s)`);
  }
};
console.log(`Preparing "${draft.fields.name}"`);
while (draft.status === "preparing") {
  await new Promise((r) => setTimeout(r, 1500));
  ({ draft } = await (await call(`/api/library/drafts/${draft.id}`)).json());
  progress();
}
const list = (title, all) => all.length && console.log(`\n${title}\n${all.map((l) => `- ${l}`).join("\n")}`);
if (draft.status === "refused") list(`Refused at "${draft.step}":`, draft.report.refused);
else {
  const f = draft.fields;
  console.log(`\n${f.name}: ${f.description}\n${[f.kind, f.type, f.colour, ...f.styles].filter(Boolean).join(" · ")}`);
}
list("Still to fill in:", draft.gaps);
list("For you to decide:", draft.report.warnings);
list("Waiting for:", draft.report.waiting);
console.log(`\nDraft ${draft.id}`);

if (values.out && draft.manifest) {
  const out = path.resolve(values.out);
  await fs.mkdir(out, { recursive: true });
  for (const p of draft.manifest.parts) {
    const res = await call(`/api/library/drafts/${draft.id}/file?name=${encodeURIComponent(p.name)}`);
    await fs.writeFile(path.join(out, p.name), Buffer.from(await res.arrayBuffer()));
  }
  await fs.writeFile(path.join(out, "prompt.md"), draft.prompt);
  const { prompt: _, ...report } = draft;
  await fs.writeFile(path.join(out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Its files are in ${out}`);
}
process.exit(draft.status === "ready" ? 0 : 1);
