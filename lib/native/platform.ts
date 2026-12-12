/**
 * The iOS app (Capacitor, see capacitor.config.ts) appends this to its user
 * agent, so server components can render app-only UI on the first paint.
 */
export const NATIVE_UA_MARKER = "LinguaiOS";

/** Custom URL scheme the system sign-in sheet returns to. */
export const NATIVE_AUTH_SCHEME = "lingua";
export const NATIVE_AUTH_CALLBACK = `${NATIVE_AUTH_SCHEME}://auth/callback`;

export function isNativeUserAgent(userAgent: string | null | undefined): boolean {
  return !!userAgent && userAgent.includes(NATIVE_UA_MARKER);
}
