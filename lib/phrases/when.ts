const UNITS: [unit: Intl.RelativeTimeFormatUnit, ms: number, upTo: number][] = [
  ["minute", 60_000, 60],
  ["hour", 3_600_000, 24],
  ["day", 86_400_000, 14],
  ["week", 7 * 86_400_000, 9],
  ["month", 30 * 86_400_000, Infinity],
];

/** How far off a review is, in words: "now", "in 10 minutes", "tomorrow", "in 3 weeks". */
export function when(due: number, now: number): string {
  const ms = due - now;
  if (ms <= 30_000) return "now";
  const [unit, size] = UNITS.find(([, size, upTo]) => Math.round(ms / size) < upTo)!;
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(Math.max(1, Math.round(ms / size)), unit);
}
