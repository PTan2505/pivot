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

/** Twelve sample pages made for this page (fictional brands); four are picked. */
export const REFS = [
  { src: halden, title: "Halden", kind: "Furniture", picked: true },
  { src: volt, title: "Volt", kind: "Festival" },
  { src: orbit, title: "Orbit", kind: "Developer tool", picked: true },
  { src: saltline, title: "Saltline", kind: "Bakery" },
  { src: koen, title: "Kōen", kind: "Tea house", picked: true },
  { src: maru, title: "Maru", kind: "Studio" },
  { src: atlas, title: "Atlas Journal", kind: "Magazine" },
  { src: fern, title: "Fern", kind: "Accounting", picked: true },
  { src: kerf, title: "Kerf", kind: "Woodshop" },
  { src: stride, title: "Stride", kind: "Running" },
  { src: tally, title: "Tally", kind: "Pricing" },
  { src: quarry, title: "Quarry", kind: "Architecture" },
];
export const PICKS = REFS.filter((r) => r.picked);
