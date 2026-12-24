import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Mode } from "@/lib/mode";
import type { Look } from "@/page-state";
import { WORDMARK, WORDMARK_PARTS } from "@/wordmark";
import { advance, box, face, glyph, type GlyphFont, mesh, svgSolid, twoTone } from "./geometry";
import { cssVar, isPortrait } from "./math";
import { canvasTexture, noiseTexture } from "./textures";

/* ---------------------------------------------------------------- materials */

export interface Materials {
  slab: THREE.MeshPhysicalMaterial;
  letters: THREE.MeshPhysicalMaterial;
  accent: THREE.MeshPhysicalMaterial;
  part: THREE.MeshPhysicalMaterial;
  /** Front and side of extruded type. */
  tone: [front: string, side: string];
  ink: string;
  onAccent: string;
  onInk: string;
}

/** What each version is made of: Slate & Mint in glazed slate, Paper, and Steel. */
export function materials(look: Look, mode: Mode): Materials {
  const m = (o: THREE.MeshPhysicalMaterialParameters) =>
    new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, shadowSide: THREE.FrontSide, ...o });
  if (look === "edit")
    return {
      slab: m({ color: "#eeefe9", roughness: 0.95, bumpMap: noiseTexture("grain"), bumpScale: 0.6 }),
      letters: m({ vertexColors: true, roughness: 0.85 }),
      accent: m({ color: "#1b1f1d", roughness: 0.6 }),
      part: m({ color: "#f8f8f4", roughness: 0.95 }),
      tone: ["#1b1f1d", "#8f948b"],
      ink: "#1b1f1d",
      onAccent: "#f3f4f0",
      onInk: "#eef0ee",
    };
  if (look === "brut")
    return {
      slab: m({
        color: "#a3acb1",
        metalness: 0.9,
        roughness: 0.62,
        envMapIntensity: 0.75,
        roughnessMap: noiseTexture("brushed"),
      }),
      letters: m({ vertexColors: true, roughness: 0.6 }),
      accent: m({ color: "#090b0c", roughness: 0.4 }),
      part: m({ color: "#d8dee1", metalness: 0.95, roughness: 0.3 }),
      tone: ["#090b0c", "#7e888d"],
      ink: "#080a0b",
      onAccent: "#eef2f3",
      onInk: "#eef0ee",
    };
  // the page's own accent, unless another version is on the page right now
  const own = document.documentElement.dataset.look === "slate" ? cssVar("--acc") : "";
  if (mode === "light")
    return {
      slab: m({ color: "#ffffff", roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.35 }),
      letters: m({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.3, specularIntensity: 0.12 }),
      accent: m({
        color: own || "#187b66",
        roughness: 0.7,
        clearcoat: 0.2,
        clearcoatRoughness: 0.4,
        envMapIntensity: 0.45,
        specularIntensity: 0.5,
      }),
      part: m({ color: "#e8edef", roughness: 0.45, clearcoat: 0.6 }),
      tone: ["#131c21", "#a9b9bd"],
      ink: "#172024",
      onAccent: "#ffffff",
      onInk: "#ffffff",
    };
  return {
    slab: m({ color: "#2b3a43", roughness: 0.68, clearcoat: 0.3, clearcoatRoughness: 0.4, envMapIntensity: 0.8 }),
    letters: m({ vertexColors: true, roughness: 0.8 }),
    accent: m({
      color: own || "#63d0b5",
      roughness: 0.5,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.6,
    }),
    part: m({ color: "#43525a", roughness: 0.66, clearcoat: 0.2, clearcoatRoughness: 0.4, envMapIntensity: 0.6 }),
    tone: ["#eef2f3", "#7f8e94"],
    ink: "#e2e8ea",
    onAccent: "#0d1614",
    onInk: "#101416",
  };
}

/* ---------------------------------------------------------------- reading the real page */

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface TextLine {
  text: string;
  /** Left edge and baseline, in px inside the element. */
  left: number;
  base: number;
  font: string;
  spacing: string;
}
interface TextBox extends Box {
  px: [number, number];
  lines: TextLine[];
}
export interface PageMeasures {
  w: number;
  h: number;
  /** The headline's size, letters and lines (left edge, baseline, width). */
  size: number;
  letters: { c: string; x: number; y: number; accent: boolean }[];
  lines: { text: string; x: number; y: number; w: number }[];
  lead: TextBox;
  cta: Box & { label: TextBox };
  tiles: Box[];
  bar: Box & { wordmark: Box; links: (TextBox & { filled: boolean })[] };
}

interface Char {
  c: string;
  left: number;
  right: number;
  base: number;
  font: string;
  spacing: string;
  accent: boolean;
}

function readChars(el: Element, cx: CanvasRenderingContext2D) {
  const out: Char[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement!;
    const cs = getComputedStyle(parent);
    cx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = cx.measureText("H");
    for (let i = 0; i < node.data.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const b = range.getClientRects()[0];
      if (!b?.width) continue;
      out.push({
        c: node.data[i],
        left: b.left,
        right: b.right,
        base: b.top + (b.height - up - down) / 2 + up,
        font: cx.font,
        spacing: cs.letterSpacing,
        accent: parent.tagName === "I",
      });
    }
  }
  return out;
}

function toLines(chars: Char[]) {
  const lines: (Char & { text: string })[] = [];
  for (const c of chars) {
    const last = lines.at(-1);
    if (last && Math.abs(last.base - c.base) < 3 && c.left >= last.right - 3) {
      last.text += c.c;
      last.right = c.right;
    } else lines.push({ ...c, text: c.c });
  }
  return lines.map((l) => ({ ...l, text: l.text.trimEnd() })).filter((l) => l.text);
}

/**
 * Reads the finished page as the browser laid it out, in world units (the viewport is 9 high), so the model
 * matches it to the pixel when it flattens into the page at Build.
 */
export function measurePage(page: Element, bar: Element, barOrigin: { left: number; top: number }): PageMeasures {
  const unit = innerHeight / 9;
  const o = page.getBoundingClientRect();
  const w = o.width / unit;
  const h = o.height / unit;
  const cx = document.createElement("canvas").getContext("2d")!;
  const rel = (r: DOMRect, base: { left: number; top: number }): Box => ({
    x: (r.left - base.left + r.width / 2) / unit - w / 2,
    y: h / 2 - (r.top - base.top + r.height / 2) / unit,
    w: r.width / unit,
    h: r.height / unit,
  });
  const text = (el: Element, base: { left: number; top: number }): TextBox => {
    const b = el.getBoundingClientRect();
    return {
      ...rel(b, base),
      px: [b.width, b.height],
      lines: toLines(readChars(el, cx)).map((l) => ({ ...l, left: l.left - b.left, base: l.base - b.top })),
    };
  };
  const $ = (s: string) => page.querySelector(s)!;
  const headline = $("[data-part=headline]");
  const chars = readChars(headline, cx);
  const cta = $("[data-part=cta]");
  return {
    w,
    h,
    size: parseFloat(getComputedStyle(headline).fontSize) / unit,
    letters: chars
      .filter((c) => c.c.trim())
      .map((c) => ({
        c: c.c,
        accent: c.accent,
        x: (c.left - o.left) / unit - w / 2,
        y: h / 2 - (c.base - o.top) / unit,
      })),
    lines: toLines(chars).map((l) => ({
      text: l.text,
      x: (l.left - o.left) / unit - w / 2,
      w: (l.right - l.left) / unit,
      y: h / 2 - (l.base - o.top) / unit,
    })),
    lead: text($("[data-part=lead]"), o),
    cta: { ...rel(cta.getBoundingClientRect(), o), label: text(cta, o) },
    tiles: [...page.querySelectorAll("[data-part=tile]")].map((i) => rel(i.getBoundingClientRect(), o)),
    bar: {
      ...rel(bar.getBoundingClientRect(), barOrigin),
      wordmark: rel(bar.querySelector("[data-wordmark]")!.getBoundingClientRect(), barOrigin),
      links: [...bar.querySelectorAll("[data-link]")]
        .filter((e) => e.getBoundingClientRect().width > 0)
        .map((e) => ({ ...text(e, barOrigin), filled: e.hasAttribute("data-filled") })),
    },
  };
}

/* ---------------------------------------------------------------- the model */

/** Text drawn at the size and place the browser gave it. `swap` centres another label in the same box. */
/** A letter of the headline; thin serifs get a thinner cut, and small letters on a phone a deeper one. */
export const headlineLetter = (font: GlyphFont, c: string, size: number) => {
  const k = isPortrait() ? 2.3 : 1;
  return font === "caslon" ? glyph(font, c, size, 0.066 * k, 0.0035 * k) : glyph(font, c, size, 0.146 * k, 0.0117 * k);
};

/** Pictures and text stay in front of the part they lie on, also when the model is flattened to a sheet. */
const ON_TOP = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -64 };

function textPlane(b: TextBox, color: string, planes: THREE.Plane[], swap?: string) {
  const map = canvasTexture(b.px[0], b.px[1], (x) => {
    x.fillStyle = "#fff";
    for (const l of b.lines) {
      x.font = l.font;
      x.letterSpacing = l.spacing === "normal" ? "0px" : l.spacing;
      if (swap) {
        x.textAlign = "center";
        x.fillText(swap, b.px[0] / 2, l.base);
        break;
      }
      x.fillText(l.text, l.left, l.base);
    }
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(b.w, b.h),
    new THREE.MeshBasicMaterial({
      map,
      color,
      transparent: true,
      toneMapped: false,
      depthWrite: false,
      ...ON_TOP,
      clippingPlanes: planes,
    }),
  );
  m.position.set(b.x, b.y, 0);
  m.renderOrder = 3;
  return m;
}

export interface ModelOptions {
  font: GlyphFont;
  square: boolean;
  /** Reference ids and textures of the four pictures. */
  tiles: string[];
  texture: (id: string) => THREE.Texture;
}

export type PageModel = ReturnType<typeof createPageModel>;

/** The finished page as an object: a slab with its top bar, headline, pictures and button standing on it. */
export function createPageModel(look: Look, page: PageMeasures, mode: Mode, o: ModelOptions) {
  const square = look === "brut" || (look === "slate" && o.square);
  const round = square ? 0.06 : 1;
  const mats = materials(look, mode);
  // left and right: the window a version is seen through while the seam crosses it
  const planes = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e4), new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e4)];
  for (const m of [mats.slab, mats.letters, mats.accent, mats.part]) {
    m.clippingPlanes = planes;
    m.clipShadows = true;
  }
  const group = new THREE.Group();

  const slab = new THREE.Group();
  const thickness = 0.32;
  const body = mesh(box(page.w, page.h, thickness, square ? 0.03 : 0.32, square ? 0.012 : 0.04), mats.slab);
  body.position.z = -thickness;
  slab.add(body);

  // the top bar
  const nav = new THREE.Group();
  const { bar } = page;
  const rail = mesh(box(bar.w, bar.h, 0.1, (bar.h / 2) * round, 0.02), mats.part);
  rail.position.set(bar.x, bar.y, 0);
  nav.add(rail);
  const wordmark = new THREE.Group();
  const scale = bar.wordmark.w / WORDMARK.width;
  for (const { d, x, accent } of WORDMARK_PARTS) {
    const part = mesh(twoTone(svgSolid(d, 5, 0.8, 8, 2), ...mats.tone), accent ? mats.accent : mats.letters, false);
    part.scale.set(scale, -scale, scale);
    part.position.x = x * scale;
    wordmark.add(part);
  }
  wordmark.position.set(bar.wordmark.x - bar.wordmark.w / 2, bar.wordmark.y + bar.wordmark.h / 2, 0.1);
  nav.add(wordmark);
  for (const link of bar.links) {
    if (link.filled) {
      const pill = mesh(
        twoTone(box(link.w, link.h, 0.07, (link.h / 2) * round, 0.015), mats.tone[0], mats.tone[0]),
        mats.letters,
        false,
      );
      pill.position.set(link.x, link.y, 0.1);
      nav.add(pill);
    }
    const label = textPlane(link, link.filled ? mats.onInk : mats.ink, planes);
    label.position.z = link.filled ? 0.175 : 0.105;
    nav.add(label);
  }

  // the four pictures
  const tiles = new THREE.Group();
  const pictures = page.tiles.map((t, i) => {
    const tile = new THREE.Group();
    const r = 0.13 * round;
    const picture = new THREE.MeshStandardMaterial({
      map: o.texture(o.tiles[i]),
      roughness: 0.55,
      envMapIntensity: 0.6,
      clippingPlanes: planes,
      ...ON_TOP,
    });
    const front = new THREE.Mesh(face(t.w - 0.05, t.h - 0.05, Math.max(0.01, r - 0.02)), picture);
    front.position.z = 0.163;
    front.receiveShadow = true;
    tile.add(mesh(box(t.w, t.h, 0.16, r, 0.02), mats.part), front);
    tile.position.set(t.x, t.y, 0);
    tiles.add(tile);
    return picture;
  });

  // the headline, in the version's own typeface
  const letters = new THREE.Group();
  const ox = page.lines[0].x;
  const oy = page.lines[0].y + page.size * 0.72;
  letters.position.set(ox, oy, 0);
  if (look === "slate") {
    for (const c of page.letters) {
      const g = headlineLetter(o.font, c.c, page.size);
      if (!g) continue;
      const m = mesh(twoTone(g, ...mats.tone), c.accent ? mats.accent : mats.letters);
      m.position.set(c.x - ox, c.y - oy, 0);
      letters.add(m);
    }
  } else {
    // Paper and Steel set the same lines in another face, fitted to the same width
    const steel = look === "brut";
    const font: GlyphFont = steel ? "mono" : "caslon";
    const tracking = steel ? -0.055 : -0.03;
    const step = (s: string, i: number) => advance(font, s[i], s[i + 1]) + tracking;
    const lines = page.lines.map((l) => ({ ...l, text: steel ? l.text.toUpperCase() : l.text }));
    const run = (s: string) => [...s].reduce((sum, _, i) => sum + step(s, i), 0);
    const size = Math.min(
      page.size * 1.02,
      Math.max(...lines.map((l) => l.w)) / Math.max(...lines.map((l) => run(l.text))),
    );
    const k = isPortrait() ? 2.3 : 1;
    const cut = steel ? ([0.08 * k, 0.0044 * k] as const) : ([0.058 * k, 0.0058 * k] as const);
    const parts: THREE.BufferGeometry[] = [];
    for (const l of lines) {
      let x = l.x - ox;
      for (let i = 0; i < l.text.length; i++) {
        const g = glyph(font, l.text[i], size, ...cut);
        if (g) parts.push(twoTone(g.translate(x, l.y - oy, 0), ...mats.tone));
        x += step(l.text, i) * size;
      }
    }
    letters.add(mesh(mergeGeometries(parts), mats.letters));
    for (const g of parts) g.dispose();
  }

  // the sentence and the button; feedback puts the command on the button
  const cta = new THREE.Group();
  const lead = textPlane(page.lead, mats.ink, planes);
  lead.position.z = 0.006;
  const pill = mesh(box(page.cta.w, page.cta.h, 0.24, (page.cta.h / 2) * round, 0.05, 4), mats.accent);
  pill.position.set(page.cta.x, page.cta.y, 0);
  const install = textPlane(page.cta.label, mats.onAccent, planes, "Install PIVOT");
  const command = textPlane(page.cta.label, mats.onAccent, planes);
  install.position.z = command.position.z = 0.246;
  command.visible = false;
  cta.add(lead, pill, install, command);

  group.add(slab, nav, tiles, letters, cta);
  return {
    group,
    slab,
    nav,
    tiles,
    pictures,
    letters,
    cta,
    lead,
    mats,
    /** The button says the command instead of "Install PIVOT". */
    showCommand() {
      install.visible = false;
      command.visible = true;
    },
    /** Shows only what lies between two x positions. */
    window(left: number, right: number) {
      planes[0].constant = -left;
      planes[1].constant = right;
    },
    /** Flattens every part towards the slab (1 = full depth). */
    setDepth(d: number) {
      nav.scale.z = tiles.scale.z = cta.scale.z = letters.scale.z = d;
    },
  };
}
