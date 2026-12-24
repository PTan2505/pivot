export const STEPS = [
  { id: "ask", n: 1, name: "Ask" },
  { id: "options", n: 2, name: "Options" },
  { id: "references", n: 3, name: "References" },
  { id: "brief", n: 4, name: "Brief" },
  { id: "versions", n: 5, name: "Versions" },
  { id: "feedback", n: 6, name: "Feedback" },
  { id: "approve", n: 7, name: "Approve" },
  { id: "build", n: 8, name: "Build" },
] as const;

export type Look = "slate" | "edit" | "brut";
export const LOOKS: { id: Look; name: string }[] = [
  { id: "edit", name: "Editorial" },
  { id: "brut", name: "Brutalist" },
  { id: "slate", name: "Slate & Mint" },
];

/** Puts a look on the page; colours ease for 0.7 s. */
export function wearLook(look: Look) {
  const html = document.documentElement;
  if (html.dataset.look === look) return;
  html.classList.add("regrade");
  html.dataset.look = look;
  window.clearTimeout((wearLook as unknown as { t?: number }).t);
  (wearLook as unknown as { t?: number }).t = window.setTimeout(() => html.classList.remove("regrade"), 700);
}
