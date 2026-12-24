import * as THREE from "three";
import { onModeChange, pageMode, preferredMode, setPageMode } from "@/lib/mode";
import { COMMAND } from "@/copy";
import { getPage, INITIAL, type Look, mark, QUESTIONS, say, setPage, unmark } from "@/page-state";
import { refById, REFS } from "@/refs";
import { type Key, shotAt } from "./camera";
import type { GlyphFont } from "./geometry";
import { clamp, cssVar, isPortrait, lerp, rad, seg, smooth } from "./math";
import { type Loop, Spring, startLoop } from "./motion";
import {
  CHIPS,
  createApproveButton,
  createHeroParts,
  createKeypad,
  createPin,
  createRack,
  createShadowCatcher,
  RACK,
  type RackPage,
} from "./objects";
import { createPageModel, headlineLetter, measurePage, type PageMeasures } from "./page-model";
import { cameraKeys, type Marks, type Step, STEPS } from "./script";
import { createStudio } from "./studio";
import { disposeTree, imageTexture } from "./textures";

/** What the page's own buttons can ask of the stage. */
export interface StageApi {
  approve(): void;
  answer(question: number, option: number): void;
  pressKey(question: number, option: number): void;
  showVersion(look: Look): void;
  turnRack(by: 1 | -1): void;
  faceRackPage(id: string): void;
  toggleRackPage(id: string): void;
  backToMint(): void;
  nextTypeface(): void;
  pressChip(n: number): void;
  switchCorners(): void;
  swapPicture(): void;
  copyCommand(): void;
  pinNote(): void;
  startOver(): void;
  dispose(): void;
}

type PieceKind = "slab" | "nav" | "tile" | "letter" | "cta" | "sample" | "chip";
/** A part of the page model that can be lifted, pulled off, thrown and pressed. */
interface Piece {
  kind: PieceKind;
  n: number;
  object: THREE.Object3D;
  home: THREE.Vector3;
  x: Spring;
  y: Spring;
  lift: Spring;
  flip: Spring;
}
interface Hit {
  point: THREE.Vector3;
  piece?: Piece;
  /** The empty space round the headline's letters. */
  headline?: boolean;
  page?: RackPage;
}
interface Grab {
  mode: "turn" | "piece" | "seam" | "orbit" | "none";
  step: Step;
  hit: Hit | null;
  x: number;
  y: number;
  time: number;
  /** Spring values when the grab began. */
  turn: number;
  az: number;
  el: number;
  piece?: Piece;
  px: number;
  py: number;
  speed: number;
  /** The seam being dragged, where it started and where it is. */
  seam?: [number, number];
  from: number;
  at: number;
  locked: boolean;
}

/**
 * Where each of the first four steps stands in the world; the world moves past the camera. They stand close enough
 * for the next object to come in while the last one leaves: from below on a wide screen, from the right on a tall
 * one, so neither crosses the words.
 */
const placesFor = (portrait: boolean) =>
  portrait ? [0, 11, 22, 33].map((x) => [x, 0]) : [0, 14, 26, 39].map((y) => [0, -y]);
/** How far the hero's parts float in front of the slab. */
const HERO_LIFT: Partial<Record<PieceKind, number[]>> = {
  tile: [1.3, 2.5, 0.7, 1.8],
  sample: [1.6],
  chip: [2.4, 2.9, 2.2, 2.6],
};
const TYPEFACES: { id: GlyphFont; name: string }[] = [
  { id: "geist", name: "Geist" },
  { id: "caslon", name: "Libre Caslon" },
  { id: "mono", name: "Geist Mono" },
];
const FAR = 1e4;

const ANSWERED = [
  [
    "Still: this page now cuts from step to step.",
    "Standard: this page now moves less.",
    "Advanced: this page moves with your scroll.",
  ],
  ["One version will come back.", "Two versions will come back.", "Three versions will come back."],
  ["The finished page will be a phone page.", "The finished page will be a desktop page."],
];
const ANSWER_CHANGES = [
  ["no travelling", "less motion", ""],
  ["one version", "two versions", ""],
  ["phone first", ""],
];

/**
 * Runs the landing page's 3D objects over the page in `root`. The scroll drives the camera and the parts; the
 * pointer can lift, drag and press them; what a press changes goes to the page state and to <html>'s attributes.
 * Rejects when WebGL can't start; `onLost` is called when it stops later.
 */
export async function mountStage(
  canvas: HTMLCanvasElement,
  root: HTMLElement,
  signal: AbortSignal,
  onLost: () => void,
): Promise<StageApi> {
  const html = document.documentElement;
  const fonts = ["500 20px Geist", "400 20px Geist", '500 20px "Geist Mono"', '400 20px "Libre Caslon Text"'];
  const [images] = await Promise.all([
    Promise.all(REFS.map(async (r) => [r.id, await imageTexture(r.src)] as const)),
    ...fonts.map((f) => document.fonts.load(f)),
  ]);
  signal.throwIfAborted();
  const textures = new Map(images);
  for (const t of textures.values()) t.userData.shared = true;
  const texture = (id: string) => textures.get(id)!;

  const studio = createStudio(canvas);
  const { renderer, scene, camera } = studio;
  const ghost = canvas.nextElementSibling as HTMLCanvasElement;
  const abort = new AbortController();
  const live = { signal: abort.signal };
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const t = window.setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
    return t;
  };
  const cancel = (t: number) => {
    clearTimeout(t);
    timers.delete(t);
  };

  /* ---------------------------------------------------------------- elements */

  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const $$ = <T extends HTMLElement = HTMLElement>(s: string) => [...root.querySelectorAll<T>(s)];
  const sections = Object.fromEntries(STEPS.map((k) => [k, $(`[data-scene=${k}]`)])) as Record<Step, HTMLElement>;
  const words = Object.fromEntries(STEPS.map((k) => [k, sections[k].querySelector("[data-words]")])) as Record<
    Step,
    HTMLElement
  >;
  const finished = $("[data-page]");
  const tags = ["look", "references", "type", "goal"].map((k) => $(`[data-tag=${k}]`));
  const noteTags = [0, 1].map((n) => $(`[data-note="${n}"]`));
  const keyHits = $$("[data-hit^=key]");
  const chipHits = $$("[data-hit^=chip]");
  const sampleHit = $("[data-hit=sample]");
  const pageHits = new Map($$("[data-hit=page]").map((e) => [e.dataset.id!, e]));
  const approveHit = $("[data-hit=approve]");

  const placed = new WeakMap<HTMLElement, number>();
  /** Puts a floating label at a point, kept inside the viewport. */
  function place(el: HTMLElement | null, [x, y]: [number, number], on: boolean, dx: number, dy: number) {
    if (!el) return;
    el.toggleAttribute("data-on", on);
    el.style.visibility = on || el.tagName === "BUTTON" ? "visible" : "hidden"; // a button stays in the Tab order
    el.classList.toggle("pointer-events-none", !on);
    if (on) placed.set(el, performance.now());
    else if (performance.now() - (placed.get(el) ?? -1e4) > 400) return; // it follows its object until it has faded
    const left = Math.round(clamp(x + dx, 8, innerWidth - el.offsetWidth - 8));
    el.style.translate = `${left}px ${Math.round(y + dy)}px`;
  }
  /** Lays an HTML button over an object, so it can be reached by keyboard and touch. */
  function cover(el: HTMLElement, on: boolean, corners?: () => THREE.Vector3[]) {
    el.toggleAttribute("data-off", !on);
    if (!on || !corners) return;
    const p = corners().map((v) => studio.project(v.x, v.y, v.z));
    const xs = p.map((q) => q[0]);
    const ys = p.map((q) => q[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    el.style.transform = `translate(${x}px, ${y}px)`;
    el.style.width = `${Math.max(...xs) - x}px`;
    el.style.height = `${Math.max(...ys) - y}px`;
  }
  const rect = (o: THREE.Object3D, w: number, h: number, z: number) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => o.localToWorld(new THREE.Vector3((x * w) / 2, (y * h) / 2, z)));

  /* ---------------------------------------------------------------- state */

  let mode = pageMode();
  let look: Look = "slate";
  const accent = new THREE.Color();
  const ground = new THREE.Color();
  const readColors = () => {
    accent.set(cssVar("--acc"));
    ground.set(cssVar("--bg"));
  };
  const typeface = () => (html.dataset.type ?? "geist") as GlyphFont;

  // springs: the hero's parts leaving the slab, walking round, turning the rack, the smaller headline, approving
  const burst = new Spring(0, 1.1, 0.22);
  const orbitAz = new Spring(0, 1.3, 0.12);
  const orbitEl = new Spring(0, 1.3, 0.12);
  const rackTurn = new Spring(0, 0.8, 0);
  const recast = new Spring(1.1, 0.55);
  const press = new Spring(0, 0.3);
  const sink = new Spring(0, 0.7);
  const pinDrops = [new Spring(1, 0.5, 0.15), new Spring(1, 0.5, 0.15)];

  /** Reference pages the visitor pulled out (true) or pushed back (false). */
  const rackPicks = new Map<string, boolean>();
  const changes = new Map<string, string>();
  let ownNotes: { id: number; pin: THREE.Group; drop: Spring }[] = [];
  let noteId = 0;
  let round = 2;
  let headlineSmall = false;
  let buttonBig = false;
  let nextSlot = 0;
  let answersFrom = 0;
  let notesFrom = 0;
  let pickedKey = "";
  let started = performance.now();

  /** 1 moves fully, 0.5 less, 0 cuts from step to step (the visitor's answer at Options). */
  const motion = () => [0, 0.5, 1][getPage().answers[0]] ?? 1;
  const versions = () => [1, 2, 3][getPage().answers[1]] ?? 3;

  /** Notes a change for the closing line, or forgets it. */
  function keep(key: string, text: string | false) {
    if (text) changes.set(key, text);
    else changes.delete(key);
    setPage({ changes: [...changes.values()] });
  }

  /* ---------------------------------------------------------------- building the objects */

  const world = new THREE.Group();
  world.matrixAutoUpdate = false;
  scene.add(world);
  let places = placesFor(isPortrait());
  const anchors = places.map(() => {
    const o = new THREE.Group();
    o.matrixAutoUpdate = false;
    world.add(o);
    return o;
  });
  const wallShadow = createShadowCatcher();
  wallShadow.position.z = -2.1;
  scene.add(wallShadow);
  const floorShadow = createShadowCatcher();
  floorShadow.rotation.x = -Math.PI / 2;
  world.add(floorShadow);

  function construct() {
    studio.size();
    studio.setMode(mode);
    studio.setLook(look === "slate");
    readColors();
    // a phone page on a wide screen carries its own top bar
    const ownBar = html.dataset.first === "phone" && !isPortrait();
    const page = measurePage(
      finished,
      ownBar ? $("[data-phone-bar]") : $("[data-bar]"),
      ownBar ? finished.getBoundingClientRect() : { left: 0, top: 0 },
    );
    const font = typeface();
    const options = { font, square: html.dataset.corner === "square", tiles: getPage().tiles, texture };
    const slate = createPageModel("slate", page, mode, options);
    const edit = createPageModel("edit", page, mode, options);
    const brut = createPageModel("brut", page, mode, options);
    const pad = createKeypad(slate.mats);
    const rack = createRack(slate.mats, texture);
    const hero = createHeroParts(slate.mats, page, font, mode);
    const approve = createApproveButton(slate.mats, page.h);
    const [first] = page.lines;
    const pins = [
      createPin(first.x + first.w * 1.06, first.y + page.size * 0.5, "#ff7a66"),
      createPin(page.cta.x + page.cta.w * 0.36, page.cta.y, "#ff7a66"),
    ];
    anchors[1].add(pad.group);
    anchors[2].add(rack.group);
    slate.group.add(hero.group);
    scene.add(slate.group, edit.group, brut.group, approve.group, ...pins);
    if (notesFrom) slate.showCommand();

    const pieces: Piece[] = [];
    const add = (object: THREE.Object3D, kind: PieceKind, n = 0) => {
      const piece: Piece = {
        kind,
        n,
        object,
        home: object.position.clone(),
        x: new Spring(0, 0.6, 0.3),
        y: new Spring(0, 0.6, 0.3),
        lift: new Spring(0, 0.32, 0.1),
        flip: new Spring(0, 0.8, 0.05),
      };
      object.userData.piece = piece;
      pieces.push(piece);
    };
    slate.tiles.children.forEach((o, i) => add(o, "tile", i));
    add(slate.nav, "nav");
    add(slate.cta, "cta");
    for (const o of slate.letters.children) add(o, "letter");
    add(slate.slab, "slab");
    add(hero.sample, "sample");
    hero.chips.forEach((o, i) => add(o, "chip", i));
    // the gaps between letters count as the headline too
    for (const l of page.lines) {
      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(l.w, page.size * 0.86),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      const { x, y } = slate.letters.position;
      plate.position.set(l.x + l.w / 2 - x, l.y + page.size * 0.34 - y, 0.03);
      plate.userData.headline = true;
      slate.letters.add(plate);
    }
    for (const p of rack.pages) p.group.userData.page = p;

    const { slab } = slate.mats;
    return {
      page,
      models: { slate, edit, brut },
      pad,
      rack,
      hero,
      approve,
      pins,
      pieces,
      slabColor: slab.color.clone(),
      slabCoat: slab.clearcoat,
      slabReflection: slab.envMapIntensity,
      letterReflection: slate.mats.letters.envMapIntensity,
    };
  }
  type Kit = ReturnType<typeof construct>;

  let kit!: Kit;
  let marks!: Marks;
  let keys: Key[] = [];
  /** Which way each step's object faces, in radians: towards the camera halfway through its step. */
  let facing: number[] = [];
  /** Objects taken out, freed after the next frame so their shader programs are reused. */
  let retired: THREE.Object3D[] = [];

  const placeMatrix = (p: number, m: THREE.Matrix4) => {
    const i = Math.min(2, Math.floor(p));
    const t = p >= 3 ? 1 : smooth(p - i);
    return m.makeTranslation(lerp(places[i][0], places[i + 1][0], t), lerp(places[i][1], places[i + 1][1], t), 0);
  };

  function build() {
    if (kit) {
      const { models, pad, rack, approve, pins } = kit;
      const old = [models.slate, models.edit, models.brut, pad, rack, approve].map((o) => o.group);
      for (const o of [...old, ...pins]) {
        o.removeFromParent();
        retired.push(o);
      }
    }
    kit = construct();
    const { w, h } = kit.page;
    for (const { pin } of ownNotes) {
      pin.position.x = clamp(pin.position.x, -w / 2 + 0.3, w / 2 - 0.3);
      pin.position.y = clamp(pin.position.y, -h / 2 + 0.3, h / 2 - 0.3);
    }
    marks = Object.fromEntries(
      STEPS.map((k) => {
        // steps overlap by a screen, so their words change places without moving (`.scene` in index.css)
        const top = sections[k].getBoundingClientRect().top + scrollY;
        const start = k === "ask" ? top : top + innerHeight / 2;
        const end = top + sections[k].offsetHeight - innerHeight - (k === "build" ? 0 : innerHeight / 2);
        return [k, [start, end]];
      }),
    ) as Marks;
    keys = cameraKeys(marks, kit.page);
    facing = STEPS.map((k) => (k === "ask" || k === "build" ? 0 : rad(shotAt(keys, lerp(...marks[k], 0.5)).az)));
    places = placesFor(isPortrait());
    floorShadow.position.set(places[2][0], places[2][1] - 2.86, 0);
    const turn = new THREE.Matrix4();
    anchors.forEach((o, i) => placeMatrix(i, o.matrix).multiply(turn.makeRotationY(-facing[i])));
  }
  build();

  /** Shapes the headline's letters for the other typefaces in idle moments, so a press answers at once. */
  function shapeAhead() {
    if (!("requestIdleCallback" in window)) return;
    const { size, letters } = kit.page;
    const todo = TYPEFACES.flatMap(({ id }) =>
      [...new Set(letters.map((l) => l.c))].map((c) => [id, c, size] as const),
    );
    const work = (idle: IdleDeadline) => {
      while (todo.length && idle.timeRemaining() > 6) headlineLetter(...todo.shift()!);
      if (todo.length && !abort.signal.aborted) requestIdleCallback(work);
    };
    requestIdleCallback(work);
  }

  /** Keeps the last picture over the new one and fades it out, so a rebuilt model doesn't jump. */
  function dissolve(ms = 480) {
    if (canvas.style.opacity === "0" || motion() === 0) return;
    renderer.render(scene, camera);
    ghost.width = canvas.width;
    ghost.height = canvas.height;
    ghost.getContext("2d")?.drawImage(canvas, 0, 0);
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: "cubic-bezier(0.4, 0, 0.2, 1)" });
  }

  /** Lays the page out again: another typeface, corner, size or viewport. */
  function rebuild(ms = 1500, soft = true) {
    if (soft) dissolve();
    build();
    loop.jump();
    loop.kick(ms);
  }

  /* ---------------------------------------------------------------- what the objects do to the page */

  function tint(id: string | null) {
    const colors = id ? refById(id).tint : null;
    for (const [i, name] of ["--accent", "--accent-light"].entries())
      if (colors) html.style.setProperty(name, colors[i]);
      else html.style.removeProperty(name);
    tintedBy = id;
    setPage({ tinted: !!id });
    readColors();
    if (look === "slate") {
      kit.models.slate.mats.accent.color.copy(accent);
      kit.pad.on.copy(accent);
      kit.rack.on.copy(accent);
    }
    loop.kick(1200);
  }
  let tintedBy: string | null = null;

  function setTile(n: number, id: string) {
    setPage({ tiles: getPage().tiles.map((t, i) => (i === n ? id : t)) });
    for (const m of Object.values(kit.models)) m.pictures[n].map = texture(id);
    const piece = kit.pieces.find((p) => p.kind === "tile" && p.n === n)!;
    piece.flip.reset(0);
    piece.flip.to = 1;
    later(() => piece.flip.reset(0), 1400);
    loop.kick(1600);
  }
  /** Puts the next unused sample page on the page; returns its title. */
  function nextTile(n: number) {
    const used = getPage().tiles;
    let i = REFS.findIndex((r) => r.id === used[n]);
    do i = (i + 1) % REFS.length;
    while (used.includes(REFS[i].id));
    setTile(n, REFS[i].id);
    return REFS[i].title;
  }

  function toggleRackPage(p: RackPage) {
    const on = rackPicks.get(p.id) !== true;
    const { title } = refById(p.id);
    const at = getPage().tiles.indexOf(p.id);
    rackPicks.set(p.id, on);
    if (on) {
      if (at < 0) setTile(nextSlot++ % 4, p.id);
      tint(p.id);
      keep("accent", `accent from ${title}`);
      say("ref", `${title} is on your page now, and its colour is the accent.`);
    } else {
      const spare = kit.rack.pages.find((q) => q !== p && !getPage().tiles.includes(q.id));
      if (at >= 0 && spare) setTile(at, spare.id);
      if (tintedBy === p.id) {
        tint(null);
        keep("accent", false);
      }
      say("ref", `${title} is off your page.`);
    }
    loop.kick(900);
  }

  function nextTypeface() {
    const i = (TYPEFACES.findIndex((t) => t.id === typeface()) + 1) % TYPEFACES.length;
    const { id, name } = TYPEFACES[i];
    mark("type", i ? id : null);
    setPage({ typeface: name });
    rebuild();
    for (const p of kit.pieces) if (p.kind === "letter") p.lift.v = 5;
    keep("type", i > 0 && `headlines in ${name}`);
    const line = `Headlines are set in ${name}.`;
    say(stepUnder() === "brief" ? "brief" : "ask", line);
  }

  function switchCorners() {
    const square = !getPage().square;
    mark("corner", square ? "square" : null);
    setPage({ square });
    rebuild();
    keep("corner", square && "square corners");
    say("brief", square ? "Every corner on this site is square now." : "Corners are round again.");
  }

  function pressChip(n: number) {
    const { name, color, ref } = CHIPS[n];
    if (!color) {
      const next = mode === "light" ? "dark" : "light";
      setPageMode(next);
      return say("ask", `The whole site is ${next} now.`);
    }
    tint(ref);
    keep("accent", !!ref && `${n === 3 ? "an iris" : "a coral"} accent`);
    say("ask", `${name} is the accent now.`);
  }

  function copyCommand() {
    const here = stepUnder() === "brief" ? "brief" : "ask";
    kit.pieces.find((p) => p.kind === "cta")!.lift.v = -9;
    navigator.clipboard.writeText(COMMAND).then(
      () => say(here, "The command is on your clipboard."),
      () => say(here, `Copy it by hand: ${COMMAND}`),
    );
    loop.kick(900);
  }

  function pressPiece(p: Piece) {
    if (p.kind === "tile") nextTile(p.n);
    else if (p.kind === "cta") copyCommand();
    else if (p.kind === "letter" || p.kind === "sample") nextTypeface();
    else if (p.kind === "chip") pressChip(p.n);
    else p.lift.v = 7;
    loop.kick(1600);
  }

  /** A note on a part, and what it changes. */
  function noteFor(kind: PieceKind, n: number): { text: string; act: () => [said: string, change: string | false] } {
    if (kind === "letter")
      return {
        text: headlineSmall ? "Bigger again." : "Smaller, please.",
        act() {
          headlineSmall = !headlineSmall;
          html.style.setProperty("--headline", headlineSmall ? "0.84" : "1");
          rebuild();
          return headlineSmall
            ? ["a smaller headline, here and on every step", "a smaller headline"]
            : ["the headline is big again", false];
        },
      };
    if (kind === "cta")
      return {
        text: buttonBig ? "Too big now." : "Bigger button.",
        act() {
          buttonBig = !buttonBig;
          html.style.setProperty("--button", buttonBig ? "66px" : "52px");
          rebuild();
          return buttonBig
            ? ["a bigger install button", "a bigger install button"]
            : ["the button is back to size", false];
        },
      };
    if (kind === "tile")
      return { text: "Another picture.", act: () => [`${nextTile(n)} takes this picture's place`, false] };
    const next = mode === "light" ? "dark" : "light";
    return {
      text: next === "light" ? "Try it in light." : "Try it in dark.",
      act() {
        setPageMode(next);
        return [`the whole site in ${next}`, next !== preferredMode() && `the whole site in ${next}`];
      },
    };
  }
  function dropNote(x: number, y: number, kind: PieceKind, n = 0) {
    const { w, h } = kit.page;
    const part = ["letter", "cta", "tile"].includes(kind) ? kind : "slab";
    const note = noteFor(part, n);
    if (ownNotes.length > 2) disposeNote(ownNotes.shift()!);
    const id = ++noteId;
    const pin = createPin(clamp(x, -w / 2 + 0.3, w / 2 - 0.3), clamp(y, -h / 2 + 0.3, h / 2 - 0.3), cssVar("--accent"));
    const drop = new Spring(1, 0.5, 0.15);
    drop.to = 0;
    scene.add(pin);
    ownNotes.push({ id, pin, drop });
    setPage({ notes: [...getPage().notes, { id, text: note.text }].slice(-3) });
    loop.kick(1500);
    later(() => {
      const [said, change] = note.act();
      say("fb", `Round ${++round}: ${said}.`);
      keep(`note-${part}`, change);
      loop.kick(1500);
    }, 900);
  }
  function disposeNote({ pin }: { pin: THREE.Object3D }) {
    pin.removeFromParent();
    disposeTree(pin);
  }

  function answer(question: number, option: number, byVisitor: boolean) {
    setPage({ answers: getPage().answers.map((a, i) => (i === question ? option : a)) });
    if (question === 2 && !isPortrait()) {
      const first = option === 0 ? "phone" : null;
      if ((html.dataset.first ?? null) !== first) {
        mark("first", first);
        rebuild();
      }
    }
    if (byVisitor) {
      const nothing = question === 2 && isPortrait(); // the finished page already is a phone page here
      keep(`answer-${question}`, !nothing && (ANSWER_CHANGES[question][option] || false));
      say("opt", nothing ? "On a wider screen, this answer changes the finished page." : ANSWERED[question][option]);
    }
    loop.kick(900);
  }
  /** The answers the page gives by itself when Options is reached. */
  const ownAnswers = () => [2, 2, isPortrait() ? 0 : 1];

  function approve() {
    if (getPage().approved) return;
    press.to = 1;
    setPage({ approved: true });
    loop.kick(1500);
    later(() => {
      press.to = 0.55;
      sink.to = 1;
      mark("approved", "");
      loop.kick(1500);
    }, 170);
  }

  function startOver() {
    unmark();
    for (const n of ownNotes) disposeNote(n);
    ownNotes = [];
    rackPicks.clear();
    changes.clear();
    headlineSmall = buttonBig = false;
    round = 2;
    nextSlot = 0;
    tintedBy = null;
    press.to = sink.to = 0;
    notesFrom = 0;
    recast.reset(1.1);
    for (const s of pinDrops) s.reset(1);
    setPage({ ...INITIAL, look, answers: ownAnswers(), picked: getPage().picked });
    if (pageMode() !== preferredMode()) setPageMode(preferredMode());
    else rebuild();
    scrollTo(0, 0);
  }

  /* ---------------------------------------------------------------- scrolling to a place */

  let trip = 0;
  const stopTrip = () => void trip++;
  function travel(to: number, ms: number) {
    const id = ++trip;
    const from = scrollY;
    if (motion() === 0) return scrollTo(0, Math.round(to));
    const start = performance.now();
    const go = (now: number) => {
      if (id !== trip || abort.signal.aborted) return;
      const t = clamp((now - start) / ms);
      scrollTo(0, lerp(from, Math.round(to), smooth(t)));
      if (t < 1) requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }
  for (const e of ["wheel", "touchstart", "keydown"]) addEventListener(e, stopTrip, { passive: true, ...live });
  // Tab reaches a button before its step is on screen: go there
  root.addEventListener(
    "focusin",
    ({ target }) => {
      if (!(target instanceof HTMLButtonElement) || finished.contains(target)) return;
      const step = target.closest<HTMLElement>("[data-scene]")?.dataset.scene as Step | undefined;
      if (!step) return;
      if (scrollY < marks[step][0] || scrollY > marks[step][1]) travel(lerp(...marks[step], 0.45), 700);
    },
    live,
  );

  /** The stretches of Versions where a seam crosses the page, one for each version after the first. */
  const seams = (): [number, number][] =>
    versions() === 3
      ? [
          [0.04, 0.2],
          [0.38, 0.54],
          [0.74, 0.9],
        ]
      : versions() === 2
        ? [
            [0.06, 0.26],
            [0.62, 0.84],
          ]
        : [];

  /* ---------------------------------------------------------------- hands */

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const dragPlane = new THREE.Plane();
  const dragPoint = new THREE.Vector3();
  let hovered: Piece | RackPage | null = null;
  let grab: Grab | null = null;
  let travelled = 0;
  let lastMove: PointerEvent | null = null;
  let hoverQueued = false;
  /** The camera's own angle, so walking round stops before the model's back shows. */
  let cameraAz = 0;

  function stepUnder(): Step | null {
    const y = loop.y;
    const h = innerHeight;
    for (const [k, past] of [
      ["ask", 0.6],
      ["opt", 0.5],
      ["ref", 0.45],
      ["brief", 0.5],
      ["ver", 0.5],
      ["fb", 0.5],
      ["app", 0.6],
    ] as const)
      if (y < marks[k][1] + h * past) return k;
    return y < lerp(...marks.build, 0.4) ? "build" : null;
  }
  const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
  const inherited = <T>(o: THREE.Object3D | null, key: string): T | undefined =>
    o ? ((o.userData[key] as T | undefined) ?? inherited<T>(o.parent, key)) : undefined;
  function aimRay(e: PointerEvent) {
    pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
  }
  function pick(e: PointerEvent, step: Step): Hit | null {
    aimRay(e);
    const { models, pad, rack } = kit;
    const roots =
      step === "ref"
        ? [rack.group]
        : step === "opt"
          ? [pad.group]
          : step === "app" || step === "ver"
            ? [models.slate.group, models.edit.group, models.brut.group]
            : [models.slate.group];
    const hit = raycaster.intersectObjects(roots, true).find((h) => shown(h.object));
    if (!hit) return null;
    const headline = inherited<boolean>(hit.object, "headline");
    return {
      point: hit.point,
      headline,
      piece: headline ? undefined : inherited<Piece>(hit.object, "piece"),
      page: inherited<RackPage>(hit.object, "page"),
    };
  }
  /** Whether a pointer event belongs to the objects rather than to the text and controls over them. */
  const onStage = (e: PointerEvent) =>
    e.target instanceof Element &&
    !e.target.closest("a, button, input, [data-bar], [data-page], [data-install], [data-words] :is(p, h1, h2, li)");
  const cursor = (name: string) => {
    if (document.body.dataset.cursor !== name) document.body.dataset.cursor = name;
  };

  function hover() {
    hoverQueued = false;
    if (!lastMove || grab) return;
    const step = onStage(lastMove) ? stepUnder() : null;
    const hit = step && pick(lastMove, step);
    const before = hovered;
    if (!hit) hovered = null;
    else if (step === "ref") hovered = hit.page ?? null;
    else hovered = step === "app" || step === "ver" || hit.piece?.kind === "slab" ? null : (hit.piece ?? null);
    const pressable =
      hit?.page || hit?.piece?.kind === "sample" || hit?.piece?.kind === "chip" || (step === "brief" && hit);
    cursor(!hit ? "" : step === "fb" ? "pin" : pressable ? "press" : step === "ver" ? "seam" : "grab");
    if (before !== hovered) loop.kick(600);
  }

  function drag(e: PointerEvent, g: Grab) {
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    travelled = Math.max(travelled, Math.hypot(dx, dy));
    if (travelled < 5) return;
    loop.kick(500);
    cursor("hold");
    const dt = Math.max(8, e.timeStamp - g.time) / 1000;
    if (g.mode === "turn") {
      const to = g.turn + dx * 0.0065;
      g.speed = lerp(g.speed, (to - rackTurn.x) / dt, 0.4);
      rackTurn.reset(to);
      g.time = e.timeStamp;
    } else if (g.mode === "piece" && g.piece && g.hit) {
      aimRay(e);
      if (!raycaster.ray.intersectPlane(dragPlane, dragPoint)) return;
      const { piece } = g;
      const scale = piece.kind === "letter" ? piece.object.parent!.scale.x : 1;
      const x = g.px + (dragPoint.x - g.hit.point.x) / scale;
      const y = g.py + (dragPoint.y - g.hit.point.y) / scale;
      piece.x.v = lerp(piece.x.v, (x - piece.x.x) / dt, 0.35);
      piece.y.v = lerp(piece.y.v, (y - piece.y.x) / dt, 0.35);
      piece.x.x = x;
      piece.y.x = y;
      g.time = e.timeStamp;
    } else if (g.mode === "seam") {
      if (g.locked || Math.abs(dx) > Math.abs(dy) * 1.2) {
        g.locked = true;
        dragSeam(g, dx);
      } else if (Math.abs(dy) > 12) g.mode = "none"; // the finger scrolls the page
    } else if (g.mode === "orbit") {
      orbitAz.to = clamp(g.az - dx * 0.16, -62 - cameraAz, 48 - cameraAz);
      orbitEl.to = clamp(g.el - dy * (e.pointerType === "mouse" ? 0.12 : 0), -22, 30);
    }
  }
  /** The seam follows the hand: dragging sideways scrolls through its stretch. */
  function dragSeam(g: Grab, dx: number) {
    if (!g.seam) {
      const u = seg(loop.y, ...marks.ver);
      const all = seams();
      const inside = all.find(([a, b]) => u > a && u < b);
      g.seam = inside ?? (dx > 0 ? all.find(([a]) => a >= u) : all.findLast(([, b]) => b <= u));
      if (!g.seam) return;
      g.from = inside ? seg(u, ...inside) : dx > 0 ? 0 : 1;
    }
    const half = kit.page.w / 2;
    g.at = clamp(g.from + dx / (studio.project(half, 0, 0)[0] - studio.project(-half, 0, 0)[0]));
    scrollTo(0, lerp(...marks.ver, lerp(...g.seam, g.at)));
  }

  addEventListener(
    "pointermove",
    (e) => {
      lastMove = e;
      if (grab) return drag(e, grab);
      if (e.pointerType !== "mouse" || hoverQueued) return;
      hoverQueued = true;
      requestAnimationFrame(hover);
    },
    { passive: true, ...live },
  );
  addEventListener(
    "pointerdown",
    (e) => {
      const step = !e.button && onStage(e) ? stepUnder() : null;
      if (!step) return;
      const hit = pick(e, step);
      const mouse = e.pointerType === "mouse";
      if (!hit && step !== "ref" && !mouse) return;
      const piece = hit?.piece;
      const loose = piece && piece.kind !== "slab" && !["fb", "app", "ver"].includes(step);
      grab = {
        mode: step === "ref" ? "turn" : step === "ver" && hit && versions() > 1 ? "seam" : loose ? "piece" : "orbit",
        step,
        hit,
        x: e.clientX,
        y: e.clientY,
        time: e.timeStamp,
        turn: rackTurn.x,
        az: orbitAz.x,
        el: orbitEl.x,
        piece: loose ? piece : undefined,
        px: piece?.x.x ?? 0,
        py: piece?.y.x ?? 0,
        speed: 0,
        from: 0,
        at: 0,
        locked: false,
      };
      travelled = 0;
      if (grab.mode === "seam") stopTrip();
      if (hit) dragPlane.set(new THREE.Vector3(0, 0, 1), -hit.point.z);
      if (mouse) e.preventDefault();
      loop.kick(600);
    },
    live,
  );
  function release(e: PointerEvent) {
    if (!grab) return;
    const g = grab;
    grab = null;
    if (e.pointerType !== "mouse") hovered = null;
    cursor("");
    orbitAz.to = orbitEl.to = 0;
    if (g.seam) {
      const [a, b] = g.seam;
      travel(lerp(...marks.ver, g.at > 0.5 ? b + 0.035 : Math.max(0.005, a - 0.035)), 500);
    }
    if (g.speed) rackTurn.to = rackTurn.x + clamp(g.speed * 0.28, -2.6, 2.6);
    if (travelled < 5 && e.type === "pointerup" && g.hit) {
      const { piece, page, headline, point } = g.hit;
      if (g.step === "ref") {
        if (page) toggleRackPage(page);
      } else if (g.step === "fb") dropNote(point.x, point.y, headline ? "letter" : (piece?.kind ?? "slab"), piece?.n);
      else if (g.piece) pressPiece(g.piece);
      else if (g.step === "brief" && headline) nextTypeface();
      else if (g.step === "brief" && piece?.kind === "slab") switchCorners();
    }
    loop.kick(1600);
  }
  addEventListener("pointerup", release, live);
  addEventListener("pointercancel", release, live);

  /* ---------------------------------------------------------------- one frame */

  const mixed = (out: THREE.Color, a: THREE.Color, b: THREE.Color, t: number) => out.copy(a).lerp(b, t);
  const turnMatrix = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const bounds = new THREE.Box3();

  function draw(y: number, dt: number, now: number) {
    const { page, models, pad, rack, hero, pieces, pins } = kit;
    const { slate, edit, brut } = models;
    const h = innerHeight;
    const portrait = isPortrait();
    let moving = false;
    const step = (s: Spring) => {
      if (s.step(dt)) moving = true;
    };
    /** How far through a step's pinned stretch the page is. */
    const through = (k: Step) => seg(y, ...marks[k]);
    const reached = (k: Step) => y > marks[k][0] - h * 0.5;

    /* the entrance: the parts leave the slab while the key light passes once */
    const age = (now - started) / 1000;
    if (age > 0.35) step(burst);
    if (age < 2.8) moving = true;
    const lightX = lerp(4, -7, smooth(age / 1.9));

    /* who is on stage */
    const ask = through("ask");
    const inHero = y < marks.ask[1] + h * 0.98;
    const pageOn = y > marks.ref[1];
    slate.group.visible = inHero || pageOn;
    hero.group.visible = inHero;
    pad.group.visible = y > marks.opt[0] - h && y < marks.opt[1] + h;
    rack.group.visible = y > marks.ref[0] - h && y < marks.ref[1] + h;

    /* Options: the keys go down one after another, unless the visitor was faster */
    const { answers } = getPage();
    if (reached("opt")) answersFrom ||= now;
    if (answersFrom && answers.includes(-1)) {
      answers.forEach((a, i) => {
        if (a < 0 && now - answersFrom > 250 + i * 300) answer(i, ownAnswers()[i], false);
      });
      moving = true;
    }
    for (const k of pad.keys) {
      k.down.to = answers[k.question] === k.option ? 1 : 0;
      step(k.down);
      k.group.position.z = 0.1 - 0.26 * k.down.x;
      const t = clamp(k.down.x);
      mixed(k.cap.color, k.off, pad.on, t);
      mixed(k.text.color, pad.ink, pad.onAccent, t);
    }

    /* References: the rack turns with the scroll and the picks slide out as they pass */
    const atRef = through("ref");
    step(rackTurn);
    const arrive = smooth(seg(y, marks.ref[0] - h, marks.ref[0]));
    rack.turn.rotation.z = -rad(238 * atRef - 40 * (1 - arrive)) + rackTurn.x;
    const picked: string[] = [];
    for (const p of rack.pages) {
      p.out.to = (rackPicks.get(p.id) ?? atRef > p.at) ? 1 : 0;
      if (p.out.to) picked.push(refById(p.id).title);
      p.hover.to = hovered === p ? 1 : 0;
      step(p.out);
      step(p.hover);
      p.group.position.y = -RACK.radius - 0.62 * p.out.x - 0.3 * p.hover.x;
      mixed(p.frame.color, p.off, rack.on, clamp(p.out.x));
    }
    if (picked.join() !== pickedKey) {
      pickedKey = picked.join();
      setPage({ picked });
    }

    /* Brief: the page's layers arrive from above, hold apart, then settle into the page */
    const arriving = seg(y, marks.ref[1], marks.brief[0] + h * 0.1);
    const apart = 1 - smooth(seg(y, marks.brief[1] - h * 0.35, marks.ver[0]));
    const heroLift = burst.x * (1 + 0.35 * ask) * (portrait ? 0.6 : 1);
    [slate.slab, slate.tiles, slate.letters, slate.cta, slate.nav].forEach((o, i) => {
      const height = [0, 1.7, 3.7, 1.7, 5.2][i];
      const t = smooth(seg(arriving, i * 0.1, 0.6 + i * 0.1));
      o.position.z = height * smooth(clamp(apart - i * 0.02)) + (1 - t) * (i ? 5 : -2);
      o.visible = inHero ? o !== slate.letters : pageOn;
    });
    if (inHero) {
      slate.slab.position.z = slate.tiles.position.z = 0;
      slate.nav.position.z = 1.9 * heroLift;
      slate.cta.position.z = 2.7 * heroLift;
    }
    slate.lead.visible = !inHero;

    /* every part can be lifted, pulled off and let go */
    for (const p of pieces) {
      const held = grab?.mode === "piece" && grab.piece === p;
      p.lift.to = held || hovered === p ? (p.kind === "letter" ? 0.35 : 0.5) : 0;
      if (!held) {
        step(p.x);
        step(p.y);
      }
      step(p.lift);
      step(p.flip);
      const { position, rotation } = p.object;
      position.x = p.home.x + p.x.x;
      position.y = p.home.y + p.y.x;
      if (p.kind === "nav" || p.kind === "cta" || p.kind === "slab") position.z += p.lift.x;
      else {
        position.z = p.home.z + p.lift.x + (inHero ? heroLift * (HERO_LIFT[p.kind]?.[p.n] ?? 0) : 0);
        rotation.y = clamp(p.x.v * 0.02, -0.5, 0.5) + p.flip.x * Math.PI * 2;
        rotation.x = clamp(-p.y.v * 0.02, -0.5, 0.5);
      }
    }

    /* Versions: a seam crosses the page and the site wears what it uncovers */
    const lineUp = y > marks.fb[1] + h * 0.15 && y < marks.build[0] + h * 0.2;
    const count = versions();
    const atVer = through("ver");
    const [s0, s1, s2 = s1] = seams();
    const sweep = (s0 ? [s0, s1, s2] : []).map((s) =>
      grab?.mode === "seam" ? seg(atVer, ...s) : smooth(seg(atVer, ...s)),
    );
    const [toEdit = 0, toBrut = 0, toSlate = 0] = sweep;
    if (lineUp) {
      // Approve: the three stand side by side; approving sinks the other two
      const spread = smooth(seg(y, marks.fb[1] + h * 0.15, marks.app[0]));
      const leave = seg(y, marks.app[1] - h * 0.05, marks.app[1] + h * 0.62) ** 2;
      for (const [m, side, n] of [
        [edit, -1, 1],
        [brut, 1, 2],
      ] as const) {
        m.window(-FAR, FAR);
        m.group.visible = leave < 1 && sink.x < 0.985 && count > n;
        m.group.position.set(
          side * (page.w + 0.9) * (lerp(1.7, 1, spread) + 1.3 * leave),
          0,
          (portrait ? 0 : 1.6) * spread - 4.4 * sink.x,
        );
        m.group.rotation.y = -side * 0.3 * (spread + leave);
      }
      slate.window(-FAR, FAR);
    } else {
      const edge = page.w / 2 + 1;
      const at = (t: number) => lerp(-edge, edge, t);
      for (const m of [edit, brut]) {
        m.group.position.set(0, 0, 0);
        m.group.rotation.y = 0;
      }
      slate.window(toSlate || !toEdit ? -FAR : at(toEdit), toSlate ? at(toSlate) : FAR);
      if (!toSlate && toEdit === 1) slate.group.visible = false;
      edit.window(toBrut ? at(toBrut) : -FAR, at(toEdit));
      brut.window(toSlate ? at(toSlate) : -FAR, at(toBrut));
      edit.group.visible = toEdit > 0 && toBrut < 1;
      brut.group.visible = count === 3 && toBrut > 0 && toSlate < 1;
    }
    // the site changes when the seam is halfway, with a little give so it doesn't flicker there
    const hold = sweep.some((v) => Math.abs(v - 0.5) < 0.04);
    const stay =
      hold &&
      ((toSlate > 0 && look !== "edit") ||
        (toSlate === 0 && toBrut > 0 && look !== "slate") ||
        (toBrut === 0 && look !== "brut"));
    const wear: Look = stay ? look : toSlate > 0.5 ? "slate" : toBrut > 0.5 ? "brut" : toEdit > 0.5 ? "edit" : "slate";
    if (wear !== look) {
      look = wear;
      mark("look", wear);
      setPage({ look });
      studio.setLook(wear === "slate");
      readColors();
      loop.kick(1200);
    }

    /* Feedback: two notes drop, then the next round answers them */
    if (reached("fb") && !notesFrom) {
      notesFrom = now;
      pinDrops.forEach((s, i) =>
        later(
          () => {
            s.to = 0;
            loop.kick(900);
          },
          150 + i * 90,
        ),
      );
      later(
        () => {
          recast.to = 1;
          if (round === 2) say("fb", "Round 2: a tighter headline, the command on the button.");
          kit.models.slate.showCommand();
          loop.kick(1500);
        },
        y > marks.fb[1] ? 0 : 1500,
      );
    }
    const notesOn = reached("fb") && y < marks.fb[1] + h * 0.12;
    const lifted = seg(y, marks.fb[1] + h * 0.1, marks.fb[1] + h * 0.6);
    const pinsHere = smooth(seg(y, marks.fb[0] - h * 0.7, marks.fb[0] - h * 0.45)) * (1 - smooth(lifted));
    pinDrops.forEach((s, i) => {
      step(s);
      const pin = pins[i];
      pin.scale.setScalar(Math.max(0.001, smooth(1 - s.x) * pinsHere));
      pin.visible = !!notesFrom && pinsHere > 0;
      pin.position.z = (i ? 0.24 : 0.02) + s.x * 6 + lifted * lifted * 3;
    });
    for (const { pin, drop } of ownNotes) {
      step(drop);
      pin.scale.setScalar(Math.max(0.001, smooth(1 - drop.x) * pinsHere));
      pin.visible = pinsHere > 0;
      pin.position.z = 0.04 + drop.x * 6 + lifted * lifted * 3;
    }
    if (notesFrom && now - notesFrom < 2400) moving = true;
    step(recast);
    slate.letters.scale.x = slate.letters.scale.y = recast.x;

    /* Approve */
    step(press);
    step(sink);
    const rise = 1 - (1 - seg(y, marks.fb[1] + h * 0.35, marks.app[0])) ** 3;
    const fall = seg(y, marks.app[1], marks.app[1] + h * 0.6) ** 2;
    kit.approve.group.visible = rise > 0 && fall < 1;
    kit.approve.group.position.y = kit.approve.y - 8 * (1 - rise + fall);
    kit.approve.cap.position.z = 0.02 - 0.3 * press.x;

    /* Build: the model flattens and the real page takes over */
    const atBuild = through("build");
    const flatten = smooth(seg(atBuild, 0.5, 0.8));
    const real = y >= marks.build[0] ? seg(atBuild, 0.86, 0.96) : 0;
    const { slab, letters } = slate.mats;
    slate.setDepth(1 - 0.998 * flatten);
    mixed(slab.color, kit.slabColor, ground, flatten);
    slab.clearcoat = kit.slabCoat * (1 - flatten);
    slab.envMapIntensity = lerp(kit.slabReflection, 0.12, flatten);
    letters.envMapIntensity = kit.letterReflection * (1 - 0.7 * flatten);
    finished.style.opacity = String(real);
    finished.style.pointerEvents = real > 0.9 ? "auto" : "none";
    finished.inert = real <= 0.9;

    /* the words change places while the objects do: they hardly move, only settle in and lift away */
    for (const k of STEPS) {
      const [start, end] = marks[k];
      const enter = k === "ask" ? 1 : smooth(seg(y, start - h * (k === "app" ? 0.36 : 0.5), start - h * 0.05));
      const leave = smooth(k === "build" ? seg(atBuild, 0.32, 0.48) : seg(y, end + h * 0.03, end + h * 0.48));
      const seen = Math.min(enter, 1 - leave);
      const { style } = words[k];
      style.opacity = String(seen);
      style.transform =
        seen === 1 || k === "app"
          ? "" /* its button is fixed to the screen */
          : `translateY(${((1 - enter - leave) * 34).toFixed(1)}px)`;
      style.pointerEvents = seen > 0.6 ? "" : "none";
    }

    /* the camera, and the world moving past it */
    let i = 0;
    let between = 0;
    while (i < 7 && y > marks[STEPS[i]][1]) i++;
    if (i && y < marks[STEPS[i]][0]) {
      i--;
      between = seg(y, marks[STEPS[i]][1], marks[STEPS[i + 1]][0]);
    }
    const moves = motion();
    const cut = moves === 0 && i !== 7;
    const nearest = between > 0.5 ? i + 1 : i;
    const progress = cut ? nearest : i + (between ? lerp(between, smooth(between), 0.7) : 0);
    const viewY = !cut ? y : nearest === 7 ? marks.build[0] : lerp(...marks[STEPS[nearest]], 0.5);
    // the finished page fades in over the model, so the model stays until it is covered
    const cutting = moves === 0 && between ? clamp(Math.abs(between - 0.5) / 0.14) : 1;
    canvas.style.opacity = String(real < 1 ? cutting : 0);
    const view = shotAt(keys, viewY);
    const free = y >= marks.build[0] ? 1 - smooth(seg(atBuild, 0.4, 0.78)) : 1;
    if (grab?.mode === "orbit") {
      orbitAz.reset(orbitAz.to);
      orbitEl.reset(orbitEl.to);
    }
    step(orbitAz);
    step(orbitEl);
    cameraAz = view.az;
    view.az += (loop.lean.x * 4 * moves + orbitAz.x) * free;
    view.el = clamp(view.el + (loop.lean.y * 2.5 * moves + orbitEl.x) * free, -48, 74);
    studio.aim(view);

    const from = Math.min(6, Math.floor(progress));
    world.matrix
      .makeRotationY(lerp(facing[from], facing[from + 1], smooth(progress - from)))
      .multiply(placeMatrix(progress, local).invert());
    world.updateMatrixWorld(true);
    if (inHero) {
      slate.group.position.set(world.matrix.elements[12], world.matrix.elements[13], 0);
      slate.group.rotation.y = 0;
    } else if (progress < 3) {
      turnMatrix.multiplyMatrices(world.matrix, anchors[3].matrix);
      slate.group.position.setFromMatrixPosition(turnMatrix);
      slate.group.rotation.y = Math.atan2(turnMatrix.elements[8], turnMatrix.elements[10]);
    } else {
      slate.group.position.set(0, 0, 0);
      slate.group.rotation.y = 0;
    }

    /* light and shadow */
    const isSlate = look === "slate";
    const { key, wash } = studio;
    const targetY = lerp(view.y, 0, clamp(1 - progress * 1.4));
    key.position.set(lightX * 2, targetY + 16, 24);
    key.target.position.set(0, targetY, 0);
    wash.color.copy(isSlate ? accent : ground);
    const glow = isSlate ? (mode === "light" ? 3.2 : 29.6) : 0;
    wash.intensity += (glow - wash.intensity) * (1 - Math.exp(-dt / 0.2));
    const depth = !isSlate ? 0.16 : mode === "light" ? 0.13 : 0.34;
    const off = Math.abs(progress - 2); // the rack stands on a floor, everything else in front of a wall
    const fade = y >= marks.build[0] ? smooth(seg(atBuild, 0.42, 0.74)) : 0;
    floorShadow.material.opacity = depth * clamp(1 - off * 1.8);
    floorShadow.visible = floorShadow.material.opacity > 0.003;
    wallShadow.material.opacity = depth * clamp(off * 2.2 - 0.5) * (1 - fade);
    wallShadow.material.depthWrite = off > 0.75; // approving sinks the other two into it
    wallShadow.visible = off > 0.23;

    const current = y < marks.ask[1] + h * 0.5 ? "ask" : (stepUnder() ?? "done");
    if (html.dataset.step !== current) mark("step", current);

    if (real < 1) renderer.render(scene, camera);
    if (retired.length) {
      for (const o of retired) disposeTree(o);
      retired = [];
    }

    /* labels and hit areas follow the objects */
    const apartOn = y > marks.brief[0] + h * 0.02 && y < marks.brief[1] - h * 0.3;
    const atBrief = through("brief");
    const headlineRight = Math.max(
      ...page.lines.map((l) => page.lines[0].x + (l.x + l.w - page.lines[0].x) * recast.x),
    );
    (
      [
        [page.w * 0.275, -page.h / 2 - 0.25, 0],
        [page.w / 2, page.tiles[0].y, 1.8],
        [headlineRight + 0.2, page.lines[1].y, 3.9],
        [page.cta.x - page.cta.w / 2, page.cta.y, 1.8],
      ] as const
    ).forEach(([x, y, z], n) =>
      place(
        tags[n],
        studio.project(x, y, z),
        apartOn && atBrief > 0.04 + n * 0.05,
        n === 3 ? -tags[n].offsetWidth - 16 : portrait ? 6 : 18,
        -18,
      ),
    );
    pins.forEach(({ position: p }, n) =>
      place(
        noteTags[n],
        studio.project(p.x, p.y, p.z + 1),
        notesOn && !!notesFrom && now - notesFrom > 550 + n * 120,
        14,
        -14,
      ),
    );
    for (const { id, pin, drop } of ownNotes) {
      const { x: px, y: py, z: pz } = pin.position;
      const tag = root.querySelector<HTMLElement>(`[data-own-note="${id}"]`);
      place(tag, studio.project(px, py, pz + 1), notesOn && drop.x < 0.1, 14, -14);
    }
    const padOn = y > marks.opt[0] - h * 0.3 && y < marks.opt[1] + h * 0.3;
    pad.keys.forEach((k, n) => cover(keyHits[n], padOn, () => rect(k.group, k.w, 1.2, 0.6)));
    const rackOn = y > marks.ref[0] - h * 0.3 && y < marks.ref[1] + h * 0.3;
    for (const p of rack.pages) cover(pageHits.get(p.id)!, rackOn, () => rect(p.group, RACK.pageW, RACK.pageH, 0.13));
    const heroOn = y < marks.ask[1] + h * 0.05;
    const boxOf = (o: THREE.Object3D) => () => {
      bounds.setFromObject(o);
      const { min, max } = bounds;
      return [min, max, point.set(min.x, max.y, max.z).clone(), point.set(max.x, min.y, max.z).clone()];
    };
    cover(sampleHit, heroOn, boxOf(hero.sample));
    hero.chips.forEach((c, n) => cover(chipHits[n], heroOn, boxOf(c)));
    const approveOn = y > marks.app[0] - h * 0.3 && y < marks.app[1] + h * 0.2;
    cover(approveHit, approveOn, () =>
      [-1, 1].flatMap((sx) =>
        [-1, 1].map(
          (sy) =>
            new THREE.Vector3((sx * kit.approve.w) / 2, kit.approve.group.position.y + (sy * kit.approve.h) / 2, 0.55),
        ),
      ),
    );
    return moving;
  }

  function warmUp() {
    const were: [THREE.Object3D, visible: boolean, culled: boolean][] = [];
    scene.traverse((o) => {
      were.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    renderer.render(scene, camera);
    for (const [o, visible, culled] of were) {
      o.visible = visible;
      o.frustumCulled = culled;
    }
  }

  /* ---------------------------------------------------------------- run */

  const loop: Loop = startLoop(draw, abort.signal);

  let pending = 0;
  let width = innerWidth;
  let tallness = sections.opt.offsetHeight; // in svh: unchanged while an address bar comes and goes
  addEventListener(
    "resize",
    () => {
      // a phone's address bar changes the height a little on every scroll: that isn't a new layout
      if (innerWidth === width && sections.opt.offsetHeight === tallness) return;
      width = innerWidth;
      tallness = sections.opt.offsetHeight;
      cancel(pending);
      pending = later(() => rebuild(1500, false), 180);
    },
    live,
  );
  onModeChange(() => {
    mode = pageMode();
    rebuild(900);
  }, abort.signal);

  function dispose() {
    if (abort.signal.aborted) return;
    abort.abort();
    timers.forEach(clearTimeout);
    cursor("");
    for (const el of [canvas, finished, ...Object.values(words)])
      for (const p of ["opacity", "transform", "pointer-events"]) el.style.removeProperty(p);
    finished.inert = false;
    mark("look", "slate");
    mark("step", null);
    disposeTree(scene);
    retired.forEach(disposeTree);
    textures.forEach((t) => t.dispose());
    studio.dispose();
  }
  signal.addEventListener("abort", dispose, { once: true });
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      dispose();
      onLost();
    },
    live,
  );

  // shaders are compiled and every part drawn once before the entrance, so nothing stalls when it first shows
  await renderer.compileAsync(scene, camera).catch(() => {});
  signal.throwIfAborted();
  warmUp();
  signal.throwIfAborted();
  started = performance.now();
  later(shapeAhead, 1800);
  burst.reset(0);
  burst.to = 1;
  loop.kick(3000);

  return {
    approve,
    answer: (question, option) => answer(question, option, true),
    pressKey(question, option) {
      const k = kit.pad.keys.find((q) => q.question === question && q.option === option);
      if (k) k.down.v = 6;
      loop.kick(600);
    },
    showVersion(to) {
      const u = { edit: versions() === 3 ? 0.29 : 0.42, brut: 0.64, slate: 0.96 }[to];
      travel(lerp(...marks.ver, u), 700);
    },
    turnRack(by) {
      rackTurn.to += (by * Math.PI) / 3;
      loop.kick(1500);
    },
    faceRackPage(id) {
      const total = kit.rack.turn.rotation.z + kit.rack.pages.find((p) => p.id === id)!.angle;
      rackTurn.to = rackTurn.x - Math.atan2(Math.sin(total), Math.cos(total));
      loop.kick(1500);
    },
    toggleRackPage: (id) => toggleRackPage(kit.rack.pages.find((p) => p.id === id)!),
    backToMint() {
      tint(null);
      keep("accent", false);
      say("ref", "Back to PIVOT mint.");
    },
    nextTypeface,
    pressChip,
    switchCorners,
    swapPicture: () => say("brief", `${nextTile(nextSlot++ % 4)} is on your page now.`),
    copyCommand,
    pinNote() {
      const { page } = kit;
      const [, line] = page.lines;
      const [, tile] = page.tiles;
      const spots: [number, number, PieceKind][] = [
        [line.x + line.w * 0.7, line.y + page.size * 0.3, "letter"],
        [page.cta.x - page.cta.w * 0.3, page.cta.y, "cta"],
        [tile.x, tile.y, "tile"],
        [-page.w * 0.12, -page.h * 0.4, "slab"],
      ];
      const [x, y, kind] = spots[noteId % 4];
      dropNote(x, y, kind, 1);
    },
    startOver,
    dispose,
  };
}
