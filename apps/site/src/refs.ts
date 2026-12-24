import halden from "./assets/refs/halden.jpg";
import orbit from "./assets/refs/orbit.jpg";
import koen from "./assets/refs/koen.jpg";
import volt from "./assets/refs/volt.jpg";
import fern from "./assets/refs/fern.jpg";
import atlas from "./assets/refs/atlas.jpg";
import saltline from "./assets/refs/saltline.jpg";
import maru from "./assets/refs/maru.jpg";
import kerf from "./assets/refs/kerf.jpg";
import stride from "./assets/refs/stride.jpg";
import tally from "./assets/refs/tally.jpg";
import quarry from "./assets/refs/quarry.jpg";

export interface Ref {
  id: string;
  src: string;
  title: string;
  kind: string;
  /** The page's own colour, for dark and for light. Each keeps 4.5:1 with the text on it and as text. */
  tint: [dark: string, light: string];
}

/** Twelve sample pages made for this page: the brands are fictional. */
export const REFS: Ref[] = [
  { id: "halden", src: halden, title: "Halden", kind: "furniture", tint: ["#e3a77c", "#99552a"] },
  { id: "volt", src: volt, title: "Volt", kind: "festival", tint: ["#c9ee3f", "#5a6d00"] },
  { id: "orbit", src: orbit, title: "Orbit", kind: "payments", tint: ["#8f9dff", "#4351d6"] },
  { id: "saltline", src: saltline, title: "Saltline", kind: "bakery", tint: ["#f7b08a", "#a84d1c"] },
  { id: "koen", src: koen, title: "Kōen", kind: "tea house", tint: ["#a8c96a", "#4f6b1c"] },
  { id: "maru", src: maru, title: "Maru", kind: "studio", tint: ["#f2a65e", "#9a5410"] },
  { id: "atlas", src: atlas, title: "Atlas Journal", kind: "magazine", tint: ["#7cc7dc", "#1c6d85"] },
  { id: "fern", src: fern, title: "Fern", kind: "accounting", tint: ["#7fd694", "#24743c"] },
  { id: "kerf", src: kerf, title: "Kerf", kind: "woodshop", tint: ["#ff8a70", "#b8391d"] },
  { id: "stride", src: stride, title: "Stride", kind: "running", tint: ["#d0ec5a", "#5c6a08"] },
  { id: "tally", src: tally, title: "Tally", kind: "pricing", tint: ["#a9a4ff", "#5b52d0"] },
  { id: "quarry", src: quarry, title: "Quarry", kind: "architecture", tint: ["#b9c4cc", "#4c5b66"] },
];

/** The four that are picked, in the order they sit on the page. */
export const PICKS = ["halden", "orbit", "koen", "fern"];

export const refById = (id: string) => REFS.find((r) => r.id === id)!;
