// May this be passed on? The licence of every font and npm package inside a library item, and the THIRD_PARTY.md that
// goes with it (docs/hosted-library-requirements.md §8, steps 11 and the refusals). Reads files only.
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

/** Licences that allow passing the work on inside another one, with their notice kept. */
const ALLOWED = new Set([
  "MIT",
  "MIT-0",
  "ISC",
  "0BSD",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "Apache-2.0",
  "BlueOak-1.0.0",
  "Zlib",
  "Unlicense",
  "CC0-1.0",
  "CC-BY-4.0",
  "Python-2.0",
  "OFL-1.1",
]);

/** An SPDX expression whose every required part is allowed: `A OR B` needs one, `A AND B` needs both. */
export function licenceAllowed(spdx: string): boolean {
  const e = spdx.trim().replace(/^\((.*)\)$/, "$1");
  if (/[()]/.test(e)) return false;
  return e.split(/\s+OR\s+/).some((any) => any.split(/\s+AND\s+/).every((l) => ALLOWED.has(l.trim())));
}

// ---- fonts -----------------------------------------------------------------------------------------------------------

const WOFF2_TAGS =
  "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill"
    .split(" ")
    .map((t) => t.replace("_", " "));

/** The font's `name` table, out of a WOFF2, WOFF, TrueType or OpenType file. */
function nameTable(b: Buffer): Buffer | null {
  const kind = b.toString("latin1", 0, 4);
  if (kind === "wOF2") {
    const count = b.readUInt16BE(12);
    let at = 48;
    const uintBase128 = () => {
      let n = 0;
      for (let i = 0; i < 5; i++) {
        const c = b[at++];
        n = n * 128 + (c & 127);
        if (!(c & 128)) break;
      }
      return n;
    };
    let offset = 0;
    let found: [number, number] | null = null;
    for (let i = 0; i < count; i++) {
      const flags = b[at++];
      const known = flags & 63;
      const tag = known === 63 ? b.toString("latin1", at, (at += 4)) : WOFF2_TAGS[known];
      const version = flags >> 6;
      const original = uintBase128();
      const transformed = tag === "glyf" || tag === "loca" ? version !== 3 : version !== 0;
      const length = transformed ? uintBase128() : original;
      if (tag === "name") found = [offset, length];
      offset += length;
    }
    if (!found) return null;
    const data = zlib.brotliDecompressSync(b.subarray(at, at + b.readUInt32BE(20)));
    return data.subarray(found[0], found[0] + found[1]);
  }
  const woff = kind === "wOFF";
  if (!woff && kind !== "OTTO" && kind !== "true" && b.readUInt32BE(0) !== 0x00010000) return null;
  const count = b.readUInt16BE(woff ? 12 : 4);
  for (let i = 0; i < count; i++) {
    const e = woff ? 44 + i * 20 : 12 + i * 16;
    if (b.toString("latin1", e, e + 4) !== "name") continue;
    if (!woff) return b.subarray(b.readUInt32BE(e + 8), b.readUInt32BE(e + 8) + b.readUInt32BE(e + 12));
    const [offset, packed, length] = [4, 8, 12].map((o) => b.readUInt32BE(e + o));
    const body = b.subarray(offset, offset + packed);
    return packed < length ? zlib.inflateSync(body) : body;
  }
  return null;
}

export interface FontLicence {
  family: string;
  copyright: string;
  /** What the font says of its licence: its text and its address. */
  licence: string;
  ofl: boolean;
}

/** What a font file says about itself; null when it can't be read. */
export function fontLicence(data: Buffer): FontLicence | null {
  try {
    const t = nameTable(data);
    if (!t) return null;
    const strings = t.readUInt16BE(4);
    const names = new Map<number, string>();
    for (let i = 0; i < t.readUInt16BE(2); i++) {
      const [platform, , , id, length, offset] = [0, 2, 4, 6, 8, 10].map((o) => t.readUInt16BE(6 + i * 12 + o));
      const raw = t.subarray(strings + offset, strings + offset + length);
      names.set(id, platform === 1 ? raw.toString("latin1") : Buffer.from(raw).swap16().toString("utf16le"));
    }
    const licence = [names.get(13), names.get(14)].filter(Boolean).join(" ");
    return {
      family: names.get(16) ?? names.get(1) ?? "",
      copyright: names.get(0) ?? "",
      licence,
      ofl: /open font licen[cs]e|scripts\.sil\.org\/OFL|openfontlicense\.org/i.test(licence),
    };
  } catch {
    return null;
  }
}

export const FONT_FILE = /\.(woff2?|ttf|otf)$/i;

// ---- npm packages ------------------------------------------------------------------------------------------------------

export interface PackageLicence {
  name: string;
  version: string;
  licence: string;
  /** Its licence file, when it ships one. */
  text: string;
  allowed: boolean;
}

type Lock = {
  packages?: Record<string, { version?: string; dev?: boolean; devOptional?: boolean; optional?: boolean }>;
};

/** The packages the item runs on (not its build tools), with the licence each ships. `dir` is the installed project. */
export async function packageLicences(dir: string, lock: Lock): Promise<PackageLicence[]> {
  const out = new Map<string, PackageLicence>();
  for (const [at, info] of Object.entries(lock.packages ?? {})) {
    if (!at || info.dev || info.devOptional) continue;
    const folder = path.join(dir, at);
    const pkg = await fs.readFile(path.join(folder, "package.json"), "utf8").then(JSON.parse, () => null);
    // an optional package for another system isn't installed here, and isn't in the item either
    if (!pkg) {
      if (info.optional) continue;
      throw new Error(`${at} is in the lock file but not installed.`);
    }
    const old = Array.isArray(pkg.licenses) ? pkg.licenses.map((l: { type?: string }) => l.type).join(" OR ") : "";
    const licence = String((typeof pkg.license === "object" ? pkg.license?.type : pkg.license) || old || "unknown");
    const file = (await fs.readdir(folder)).find((f) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f));
    const text = file ? (await fs.readFile(path.join(folder, file), "utf8")).trim() : "";
    out.set(`${pkg.name}@${pkg.version}`, {
      name: pkg.name,
      version: pkg.version,
      licence,
      text,
      allowed: licenceAllowed(licence),
    });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ---- the notice --------------------------------------------------------------------------------------------------------

/** THIRD_PARTY.md: what inside isn't the owner's, whose it is, and on which terms. */
export function thirdPartyNotice(title: string, packages: PackageLicence[], fonts: (FontLicence & { path: string })[]) {
  const out = [
    "# Work by others",
    `"${title}" is built with the work below. Each part keeps its own licence, whatever LICENSE.md says about the rest.`,
  ];
  if (fonts.length) {
    out.push("## Fonts");
    const families = new Map<string, typeof fonts>();
    for (const f of fonts) families.set(f.copyright, [...(families.get(f.copyright) ?? []), f]);
    for (const [copyright, all] of families)
      out.push(
        `### ${[...new Set(all.map((f) => f.family.replace(/ (Thin|ExtraLight|Light|Medium|SemiBold|Bold|ExtraBold|Black)$/, "")))].join(", ")}`,
        `${all.map((f) => `\`${f.path}\``).join(", ")}\n\n${copyright}\n\nThis Font Software is licensed under the SIL Open Font License, Version 1.1, printed at the end of this file.`,
      );
  }
  if (packages.length) {
    out.push(
      "## npm packages",
      packages.map((p) => `- ${p.name} ${p.version} (${p.licence})`).join("\n"),
      ...packages
        .filter((p) => p.text)
        .map((p) => `### ${p.name} ${p.version}\n\n\`\`\`text\n${p.text.replace(/```/g, "'''")}\n\`\`\``),
    );
  }
  if (fonts.length) out.push("## SIL Open Font License, Version 1.1", `\`\`\`text\n${OFL}\n\`\`\``);
  return `${out.join("\n\n")}\n`;
}

/** The licence's own text, word for word. */
const OFL = `SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.`;
