"use client";

import { useState } from "react";
import { getGoogleSignInUrlForApp, signInWithAppleToken } from "@/app/auth/actions";
import { GoogleIcon } from "@/components/auth/GoogleIcon";
import { LinguaAuth, callbackPathFromNativeUrl, isCanceled } from "@/lib/native/auth";
import { NATIVE_AUTH_SCHEME } from "@/lib/native/platform";

type Busy = "apple" | "google" | null;

/**
 * Sign-in buttons for the iOS app. Apple's guideline 4.8 asks apps that offer
 * Google sign-in to offer Sign in with Apple too, so it comes first here.
 */
export function NativeSignIn({ errors }: { errors: Record<string, string> }) {
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);

  async function withApple() {
    setBusy("apple");
    setError(null);
    try {
      const nonce = crypto.randomUUID();
      const apple = await LinguaAuth.signInWithApple({ nonce });
      const result = await signInWithAppleToken({ ...apple, nonce });
      if ("error" in result) throw new Error(result.error);
      window.location.assign("/dashboard");
    } catch (e) {
      if (!isCanceled(e)) setError(errors.apple_failed);
      setBusy(null);
    }
  }

  async function withGoogle() {
    setBusy("google");
    setError(null);
    try {
      const start = await getGoogleSignInUrlForApp();
      if ("error" in start) throw new Error(start.error);
      const { url } = await LinguaAuth.openAuthSession({ url: start.url, callbackScheme: NATIVE_AUTH_SCHEME });
      window.location.assign(callbackPathFromNativeUrl(url));
    } catch (e) {
      if (!isCanceled(e)) setError(errors.auth_callback_failed);
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p role="alert" className="text-sm text-red-500 bg-red-50 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={withApple}
        disabled={busy !== null}
        className="w-full flex items-center justify-center gap-2 rounded-xl bg-black py-3 text-[15px] font-semibold text-white active:bg-[#222] disabled:opacity-60"
      >
        {/* U+F8FF renders as the Apple logo on Apple devices, the only place this shows. */}
        <span aria-hidden="true" className="text-lg leading-none">{""}</span>
        {busy === "apple" ? "Signing in…" : "Sign in with Apple"}
      </button>
      <button
        type="button"
        onClick={withGoogle}
        disabled={busy !== null}
        className="w-full flex items-center justify-center gap-3 rounded-xl border border-[#E4E2DD] bg-white py-3 text-sm font-semibold text-[#1A1A2E] active:bg-[#F2F1EC] disabled:opacity-60"
      >
        <GoogleIcon />
        {busy === "google" ? "Opening Google…" : "Continue with Google"}
      </button>
    </div>
  );
}
