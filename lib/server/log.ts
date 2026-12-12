/**
 * Minimal structured logger for route handlers. One JSON line per event so
 * Vercel / Supabase log drains can filter by `event` and `route`.
 * Never log stroke points, image bytes, or auth tokens.
 */
type Level = "debug" | "info" | "warn" | "error";
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const MIN = ORDER[(process.env.LOG_LEVEL as Level) ?? "info"] ?? ORDER.info;

function emit(level: Level, event: string, fields: Record<string, unknown> = {}) {
  if (ORDER[level] < MIN || process.env.NODE_ENV === "test") return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}

export const log = {
  debug: (event: string, f?: Record<string, unknown>) => emit("debug", event, f),
  info: (event: string, f?: Record<string, unknown>) => emit("info", event, f),
  warn: (event: string, f?: Record<string, unknown>) => emit("warn", event, f),
  error: (event: string, f?: Record<string, unknown>) => emit("error", event, f),
};

export function errorFields(e: unknown) {
  if (e instanceof Error) return { error: e.message, name: e.name };
  if (e && typeof e === "object") return { error: JSON.stringify(e) };
  return { error: String(e) };
}
