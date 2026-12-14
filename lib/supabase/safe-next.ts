/**
 * Only follow same-site paths. `${origin}${next}` with next = "@evil.com" or
 * "//evil.com" would otherwise send a freshly signed-in user to another site.
 */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/dashboard";
  return next;
}
