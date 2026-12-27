import { headers } from "next/headers";
import { signInWithGoogle } from "@/app/auth/actions";
import { ForgetPhone } from "@/components/auth/ForgetPhone";
import { GoogleIcon } from "@/components/auth/GoogleIcon";
import { NativeSignIn } from "@/components/auth/NativeSignIn";
import { isNativeUserAgent } from "@/lib/native/platform";

const ERRORS: Record<string, string> = {
  auth_callback_failed: "Google sign-in didn't finish. Please try again.",
  google_unavailable: "Google sign-in isn't available right now. Please try again.",
  apple_failed: "Sign in with Apple didn't finish. Please try again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; deleted?: string }>;
}) {
  const { error, deleted } = await searchParams;
  const message = error ? (ERRORS[error] ?? ERRORS.auth_callback_failed) : null;
  const inApp = isNativeUserAgent((await headers()).get("user-agent"));

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6">
      {/* Logo / wordmark */}
      <div className="mb-10 text-center">
        <h1
          className="text-5xl text-[#1A1A2E]"
          style={{ fontFamily: "var(--font-dm-serif)" }}
        >
          lingua
        </h1>
        <p className="mt-2 text-[#6B6B80] text-sm tracking-wide">
          learn to write it, then find it in the wild
        </p>
      </div>

      <div className="w-full max-w-sm bg-white rounded-3xl shadow-sm p-8">
        <h2 className="text-xl font-semibold text-[#1A1A2E] mb-2">Welcome</h2>
        <p className="text-sm text-[#6B6B80] mb-6">
          {inApp
            ? "Sign in or create your account."
            : "Sign in or create your account with Google."}
        </p>

        {deleted && !message && (
          <p role="status" className="mb-4 text-sm text-forest-700 bg-forest-50 rounded-lg px-3 py-2">
            Your account and progress were deleted.
          </p>
        )}
        {deleted && <ForgetPhone />}

        {message && (
          <p role="alert" className="mb-4 text-sm text-red-500 bg-red-50 rounded-lg px-3 py-2">
            {message}
          </p>
        )}

        {inApp ? (
          <NativeSignIn errors={ERRORS} />
        ) : (
          <>
            {/* A plain server-action form: it works even before the page's JavaScript loads. */}
            <form action={signInWithGoogle}>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-3 rounded-xl border border-[#E4E2DD] bg-white py-3 text-sm font-semibold text-[#1A1A2E] hover:bg-[#FAFAF8] active:bg-[#F2F1EC] transition-colors"
              >
                <GoogleIcon />
                Continue with Google
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
