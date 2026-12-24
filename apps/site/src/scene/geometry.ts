import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import GLYPHS from "./glyphs.json";

/** The fonts baked into glyphs.json (scripts/bake-glyphs.mjs). */
export type GlyphFont = "geist" | "caslon" | "mono";

type Command = [string, ...number[]];
interface FontData {
  g: Record<string, { a: number; d: Command[] }>;
  k: Record<string, number>;
}
const FONTS = GLYPHS as unknown as Record<GlyphFont, FontData>;

/** Finished shapes by what they were made from: a rebuilt model reuses most of its parts, and shaping them is slow. */
const made = new Map<string, THREE.BufferGeometry>();

export function extrude(
  key: string,
  shapes: () => THREE.Shape | THREE.Shape[],
  depth: number,
  bevel: number,
  curve = 8,
  segments = 3,
) {
  key = [key, depth, bevel, curve, segments].join();
  let done = made.get(key);
  if (!done) {
    if (made.size > 400) made.clear(); // many window sizes later
    made.set(key, (done = shape(shapes(), depth, bevel, curve, segments)));
  }
  return done.clone();
}

function shape(shapes: THREE.Shape | THREE.Shape[], depth: number, bevel: number, curve: number, segments: number) {
  const g = new THREE.ExtrudeGeometry(shapes, {
    depth: Math.max(0.001, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: segments,
    curveSegments: curve,
  });
  g.translate(0, 0, bevel);
  return toCreasedNormals(g, 0.7);
}

function glyphShapes(commands: Command[]) {
  const p = new THREE.ShapePath();
  for (const [op, ...n] of commands) {
    if (op === "M") p.moveTo(n[0], n[1]);
    else if (op === "L") p.lineTo(n[0], n[1]);
    else if (op === "Q") p.quadraticCurveTo(n[0], n[1], n[2], n[3]);
    else if (op === "C") p.bezierCurveTo(n[0], n[1], n[2], n[3], n[4], n[5]);
    else if (p.currentPath) p.currentPath.autoClose = true;
  }
  // overlapping contours add up, as they do in a font
  (p as unknown as { userData: unknown }).userData = { style: { fillRule: "nonzero" } };
  return p.toShapes();
}

/** One extruded letter, or null for a character without an outline (a space). Depth and bevel are in em. */
export function glyph(font: GlyphFont, ch: string, size: number, depth: number, bevel: number) {
  const data = FONTS[font].g[ch];
  if (!data?.d.length) return null;
  // built at em scale: the same shape serves every size
  const g = extrude(font + ch, () => glyphShapes(data.d), depth, bevel, 12);
  g.scale(size, size, size);
  return g;
}

/** A letter's advance to the next one, kerning included, in em. */
export const advance = (font: GlyphFont, a: string, b?: string) =>
  (FONTS[font].g[a]?.a ?? 0.25) + (b ? (FONTS[font].k[a + b] ?? 0) : 0);

/** Paints the front and the sides of an extruded shape in two colours (material.vertexColors). */
export function twoTone(g: THREE.BufferGeometry, front: string, side: string, bevel = 0.023) {
  const p = g.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const f = new THREE.Color(front);
  const s = new THREE.Color(side);
  g.computeBoundingBox();
  const top = g.boundingBox!.max.z;
  const lip = top - Math.max(bevel, top * 0.02) * 1.02;
  for (let i = 0; i < p.count; i += 3) {
    const c = Math.min(p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)) >= lip ? f : s;
    for (let j = i; j < i + 3; j++) c.toArray(colors, j * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

function roundedRect(w: number, h: number, r: number) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3);
  const x = -w / 2;
  const y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** A rounded slab standing on z = 0. */
export const box = (w: number, h: number, d: number, r = 0.1, bevel = 0.03, segments = 3) =>
  extrude(`box ${w} ${h} ${r}`, () => roundedRect(w, h, r), d, Math.min(bevel, d / 2.2), 10, segments);

/** A flat rounded rectangle with 0–1 uvs, for pictures. */
export function face(w: number, h: number, r: number) {
  const g = new THREE.ShapeGeometry(roundedRect(w, h, r), 10);
  const { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}

/** A disc standing on z = 0. */
export function disc(radius: number, h: number) {
  const circle = () => {
    const s = new THREE.Shape();
    s.absarc(0, 0, radius, 0, Math.PI * 2, false);
    return s;
  };
  return extrude(`disc ${radius}`, circle, h, 0.05, 48, 4);
}

const svgShapes = (d: string) =>
  new SVGLoader()
    .parse(`<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="${d}"/></svg>`)
    .paths.flatMap((p) => p.toShapes());

/** An SVG path with some thickness. */
export const svgSolid = (d: string, depth: number, bevel: number, curve: number, segments: number) =>
  extrude(d, () => svgShapes(d), depth, bevel, curve, segments);

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, cast = true) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

/** Something to press that isn't drawn. */
export const hitPlane = (w: number, h: number) =>
  new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ visible: false }));
