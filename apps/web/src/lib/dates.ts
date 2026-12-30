const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "narrow" });

/** 18 Dec */
export const shortDate = (at: string) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** How long ago, in a few words ("just now", "2h ago", "yesterday"); past a week, the date. */
export function ago(at: string) {
  const minutes = Math.round((Date.now() - new Date(at).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 24 * 60) return relative.format(-Math.round(minutes / 60), "hour");
  const days = Math.round(minutes / (24 * 60));
  return days <= 7 ? relative.format(-days, "day") : shortDate(at);
}
