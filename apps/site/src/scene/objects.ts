import * as THREE from "three";
import { QUESTIONS } from "@/page-state";
import { PICKS, REFS } from "@/refs";
import { advance, box, disc, face, glyph, type GlyphFont, hitPlane, mesh, twoTone } from "./geometry";
import { isPortrait, rad } from "./math";
import { Spring } from "./motion";
import type { Materials, PageMeasures } from "./page-model";
import { canvasTexture } from "./textures";

const lacquer = (color: THREE.ColorRepresentation, roughness = 0.4, clearcoat = 0.5) =>
  new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat, clearcoatRoughness: 0.25 });

/** One line of Geist on a plane, in world units. */
function label(text: string, w: number, h: number, size: number, color: string, left = false) {
  const map = canvasTexture(w * 100, h * 100, (x) => {
    x.fillStyle = "#fff";
    x.font = `${left ? 400 : 500} ${size * 100}px Geist`;
    x.textAlign = left ? "left" : "center";
    x.textBaseline = "middle";
    x.fillText(text, left ? 2 : w * 50, h * 52);
  });
  const material = new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  m.renderOrder = 4;
  return m;
}

/* ---------------------------------------------------------------- hero */

/** The hero's colour chips. The first is the mode's own ink and switches the mode; the others set the accent. */
export const CHIPS = [
  { name: "Light or dark", color: null, ref: null },
  { name: "Mint", color: { dark: "#63d0b5", light: "#187b66" }, ref: null },
  { name: "Coral", color: { dark: "#ff8a70", light: "#ff8a70" }, ref: "kerf" },
  { name: "Iris", color: { dark: "#8f9dff", light: "#8f9dff" }, ref: "orbit" },
];

/** What stands where the headline will go: a type sample, four colour chips and the lines it will fill. */
export function createHeroParts(mats: Materials, page: PageMeasures, font: GlyphFont, mode: "dark" | "light") {
  const group = new THREE.Group();
  const small = isPortrait();
  const size = small ? 1.72 : 3.1;
  const left = page.lines[0].x;
  const top = page.lines[0].y + page.size * 0.72;

  const sample = new THREE.Group();
  let x = 0;
  for (const c of "Aa") {
    const g = glyph(font, c, size, (small ? 0.4 : 0.55) / size, (font === "caslon" ? 0.02 : 0.04) / size)!;
    const letter = mesh(twoTone(g, ...mats.tone, 0.04), mats.letters);
    letter.position.x = x;
    sample.add(letter);
    x += size * (advance(font, c, "a") - 0.02);
  }
  const target = hitPlane(x, size * 0.8);
  target.position.set(x / 2, size * 0.34, 0.3);
  sample.add(target);
  sample.position.set(left, top - size * 0.74, 0);
  group.add(sample);

  const r = small ? 0.32 : 0.52;
  const chips = CHIPS.map((c, i) => {
    const chip = mesh(
      new THREE.CylinderGeometry(r, r, 0.22, 48).rotateX(Math.PI / 2),
      lacquer(c.color?.[mode] ?? mats.tone[0]),
    );
    chip.position.set(
      left + (small ? 2.62 : 4.9) + (i % 2) * r * 2.8,
      top - r - (i >> 1) * r * 2.5 - (small ? 0.15 : 0.25),
      0.11,
    );
    group.add(chip);
    return chip;
  });

  for (const l of page.lines) {
    const slot = new THREE.Mesh(
      face(l.w, page.size * 0.5, 0.12),
      new THREE.MeshStandardMaterial({
        color: mats.ink,
        transparent: true,
        opacity: 0.07,
        roughness: 1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    slot.position.set(l.x + l.w / 2, l.y + page.size * 0.36, 0.008);
    group.add(slot);
  }
  return { group, sample, chips };
}

/* ---------------------------------------------------------------- options */

export interface PadKey {
  group: THREE.Group;
  cap: THREE.MeshPhysicalMaterial;
  text: THREE.MeshBasicMaterial;
  off: THREE.Color;
  question: number;
  option: number;
  w: number;
  down: Spring;
}

/** The keypad: three questions, one row of keys each. */
export function createKeypad(mats: Materials) {
  const group = new THREE.Group();
  const body = mesh(box(8, 8.3, 0.5, 0.5, 0.07, 4), mats.slab);
  body.position.z = -0.32;
  group.add(body);
  const keys: PadKey[] = [];
  QUESTIONS.forEach(({ ask, options }, question) => {
    const y = 2.05 - question * 2.55;
    const title = label(ask, 6, 0.5, 0.3, mats.ink, true);
    title.position.set(-0.55, y + 1.3, 0.19);
    group.add(title);
    const three = options.length === 3;
    const w = three ? 2.24 : 3.47;
    options.forEach((name, option) => {
      const key = new THREE.Group();
      const cap = mats.part.clone();
      const text = label(name, 2.2, 0.6, 0.34, mats.ink);
      text.position.z = 0.627;
      key.add(mesh(box(w, 1.2, 0.62, 0.26, 0.11, 5), cap), text);
      key.position.set((option - (options.length - 1) / 2) * (three ? 2.45 : 3.68), y, 0.1);
      group.add(key);
      keys.push({
        group: key,
        cap,
        text: text.material,
        off: cap.color.clone(),
        question,
        option,
        w,
        down: new Spring(0, 0.4, 0.2),
      });
    });
  });
  return {
    group,
    keys,
    on: mats.accent.color.clone(),
    ink: new THREE.Color(mats.ink),
    onAccent: new THREE.Color(mats.onAccent),
  };
}

/* ---------------------------------------------------------------- references */

export interface RackPage {
  id: string;
  group: THREE.Group;
  frame: THREE.MeshPhysicalMaterial;
  off: THREE.Color;
  /** Where it sits round the rack, in radians. */
  angle: number;
  /** How far through the step it is pulled out by itself (over 1: never). */
  at: number;
  out: Spring;
  hover: Spring;
}

export const RACK = { pageW: 3.5, pageH: 3.5 / 1.6, radius: 3.45 };
/** Where the four picks sit, so each passes the front as it is pulled out. */
const PICK_SLOTS = [
  { upper: true, n: 0, at: 0.1 },
  { upper: false, n: 1, at: 0.23 },
  { upper: false, n: 2, at: 0.48 },
  { upper: true, n: 3, at: 0.84 },
];

/** The reference rack: twelve sample pages on two turning tiers. */
export function createRack(mats: Materials, texture: (id: string) => THREE.Texture) {
  const { pageW, pageH, radius } = RACK;
  const group = new THREE.Group();
  const turn = new THREE.Group();
  group.add(turn);
  for (const [r, h, z, m] of [
    [3.95, 0.28, -0.32, mats.slab],
    [1.5, 5.2, 0, mats.part],
    [3.2, 0.12, 0.22 + pageH, mats.slab],
    [3.3, 0.22, 0.52 + pageH * 2, mats.slab],
  ] as const) {
    const d = mesh(disc(r, h), m);
    d.position.z = z;
    turn.add(d);
  }
  const rest = REFS.filter((r) => !PICKS.includes(r.id)).map((r) => r.id);
  const pages: RackPage[] = [];
  for (const upper of [false, true])
    for (let n = 0; n < 6; n++) {
      const pick = PICK_SLOTS.findIndex((s) => s.upper === upper && s.n === n);
      const id = pick >= 0 ? PICKS[pick] : rest.shift()!;
      const frame = mats.part.clone();
      const page = new THREE.Group();
      const picture = new THREE.Mesh(
        face(pageW - 0.1, pageH - 0.1, 0.1),
        new THREE.MeshStandardMaterial({ map: texture(id), roughness: 0.45, envMapIntensity: 0.55 }),
      );
      picture.position.z = 0.133;
      picture.receiveShadow = true;
      page.add(mesh(box(pageW, pageH, 0.13, 0.13, 0.025), frame), picture);
      page.rotation.x = Math.PI / 2;
      page.position.set(0, -radius, (upper ? pageH + 0.36 : 0.06) + pageH / 2);
      const angle = rad(n * 60 + (upper ? 30 : 0));
      const arm = new THREE.Group();
      arm.rotation.z = angle;
      arm.add(page);
      turn.add(arm);
      pages.push({
        id,
        group: page,
        frame,
        off: frame.color.clone(),
        angle,
        at: pick >= 0 ? PICK_SLOTS[pick].at : 9,
        out: new Spring(0, 0.45, 0.1),
        hover: new Spring(0, 0.3),
      });
    }
  pages.sort((a, b) => a.at - b.at);
  group.rotation.x = -Math.PI / 2;
  group.position.y = -(pageH * 2 + 0.7) / 2 + 0.1;
  return { group, turn, pages, on: mats.accent.color.clone() };
}

/* ---------------------------------------------------------------- feedback, approve */

const PIN_PROFILE = [
  [0, 1],
  [0.2, 0.98],
  [0.23, 0.9],
  [0.14, 0.82],
  [0.11, 0.55],
  [0.22, 0.45],
  [0.23, 0.38],
  [0, 0.36],
].map(([x, y]) => new THREE.Vector2(x, y));

export function createPin(x: number, y: number, color: string) {
  const pin = new THREE.Group();
  const head = mesh(new THREE.LatheGeometry(PIN_PROFILE, 32), lacquer(color, 0.2, 1));
  head.rotation.x = Math.PI / 2;
  const needle = mesh(
    new THREE.CylinderGeometry(0.025, 0.012, 0.4, 10),
    new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.25, color: "#c9d2d5" }),
  );
  needle.rotation.x = Math.PI / 2;
  needle.position.z = 0.2;
  pin.add(head, needle);
  pin.rotation.set(0.18, 0.22, 0);
  pin.position.set(x, y, 0.3);
  return pin;
}

export function createApproveButton(mats: Materials, pageHeight: number) {
  const w = 5.4;
  const scale = isPortrait() ? 0.62 : 1;
  const group = new THREE.Group();
  const base = mesh(box(w + 0.6, 1.9, 0.34, 0.95, 0.06), mats.slab);
  base.position.z = -0.32;
  const cap = new THREE.Group();
  const text = label("Approve this version", w, 0.8, 0.42, mats.onAccent);
  text.position.z = 0.567;
  cap.add(mesh(box(w, 1.3, 0.56, 0.65, 0.12, 5), mats.accent), text);
  group.add(base, cap);
  group.scale.set(scale, scale, 1);
  const y = -pageHeight / 2 - 1.3 * scale;
  group.position.set(0, y, 0.6);
  return { group, cap, y, w: w * scale, h: 1.3 * scale };
}

/* ---------------------------------------------------------------- ground */

/** An invisible plane that only shows the shadow on it. */
export function createShadowCatcher() {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.ShadowMaterial({ transparent: true, opacity: 0 }),
  );
  m.receiveShadow = true;
  m.renderOrder = -5;
  return m;
}
