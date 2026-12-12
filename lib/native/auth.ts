"use client";

import { registerPlugin } from "@capacitor/core";

/** Swift side: ios/App/App/LinguaAuthPlugin.swift. */
export interface LinguaAuthPlugin {
  openAuthSession(options: { url: string; callbackScheme: string }): Promise<{ url: string }>;
  signInWithApple(options: { nonce: string }): Promise<{
    identityToken: string;
    givenName: string;
    familyName: string;
    email: string;
  }>;
}

export const LinguaAuth = registerPlugin<LinguaAuthPlugin>("LinguaAuth");

/** True when the plugin rejected because the user closed the sheet. */
export function isCanceled(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "CANCELED";
}

/**
 * Turns the URL the sign-in sheet returned (lingua://auth/callback?code=...)
 * into the site's own callback path. The code exchange must run in the web
 * view, because that is where the PKCE verifier cookie lives.
 */
export function callbackPathFromNativeUrl(nativeUrl: string): string {
  const url = new URL(nativeUrl);
  const code = url.searchParams.get("code");
  if (!code) return "/login?error=auth_callback_failed";
  return `/auth/callback?code=${encodeURIComponent(code)}`;
}
