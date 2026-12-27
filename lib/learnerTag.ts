/**
 * An opaque tag per account, set by middleware.ts, so two people on one phone
 * never see each other's cards, films or words. "guest" before it is there.
 */
export function learnerTag(): string {
  const tag = typeof document === "undefined" ? undefined : /(?:^|; )lingua-learner=([\w-]+)/.exec(document.cookie)?.[1];
  return tag ?? "guest";
}
