/** PIVOT's wordmark on a 586×136 grid: the P's three parts wear the accent. */
export const WORDMARK = { width: 586, height: 136 };
export const WORDMARK_PARTS: { d: string; x: number; accent?: boolean }[] = [
  { d: "M0 0H94A40 34 0 0 1 134 34H22A22 34 0 0 1 0 0Z", x: 0, accent: true },
  { d: "M22 68H134A40 34 0 0 1 94 102H34V116A20 20 0 0 1 14 136H0V90A22 22 0 0 1 22 68Z", x: 0, accent: true },
  { d: "M96 33H134V69H96Z", x: 0, accent: true },
  { d: "M0 0H34V110A26 26 0 0 1 8 136H0Z", x: 154 },
  { d: "M0 0H36L64 94L92 0H128L84 136H44Z", x: 206 },
  {
    d: "M68 0A68 68 0 1 1 68 136A68 68 0 1 1 68 0ZM68 34A34 34 0 1 0 68 102A34 34 0 1 0 68 34Z",
    x: 342,
  },
  { d: "M0 0H98V34H50V110A26 26 0 0 1 24 136H16V34H0Z", x: 488 },
];
