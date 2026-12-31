import type { Card, Way } from "../shared/api";

export const WAYS: Record<Way, string> = { prompt: "Prompt", command: "Command", zip: "Zip", code: "Code" };
export const VIA: Record<string, string> = { github: "GitHub", google: "Google", local: "a stand-in account" };
export const INSTALL = "claude plugin install pivot --marketplace PTan2505/pivot";

/** Whole percents that add up to 100, rounded as the pie rounds its own. */
export function percents(values: number[]) {
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const exact = values.map((v) => (v / total) * 100);
  const out = exact.map(Math.floor);
  exact
    .map((e, i) => [e - out[i], i])
    .sort((a, b) => b[0] - a[0])
    .slice(0, Math.max(0, 100 - out.reduce((a, b) => a + b, 0)))
    .forEach(([, i]) => out[i]++);
  return out;
}
export const nf = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, one: string, many = one + "s") => `${nf(n)} ${n === 1 ? one : many}`;
export const day = (at: number | string) =>
  new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const time = (at: number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);
/** "Today", "Yesterday" or the day itself. */
export function dayName(at: number, long = false) {
  const ago = Math.round((midnight(Date.now()) - midnight(at)) / 86_400_000);
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  return long ? new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : day(at);
}
export const when = (at: number) => (dayName(at) === "Today" ? `Today, ${time(at)}` : dayName(at));

export const picture = (i: Pick<Card, "media">, name = "card") => `/media/${i.media}/${name}.webp`;
