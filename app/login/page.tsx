import { signInWithGoogle } from "@/app/auth/actions";

const ERRORS: Record<string, string> = {
  auth_callback_failed: "Google sign-in didn't finish. Please try again.",
  google_unavailable: "Google sign-in isn't available right now. Please try again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; deleted?: string }>;
}) {
  const { error, deleted } = await searchParams;
  const message = error ? (ERRORS[error] ?? ERRORS.auth_callback_failed) : null;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 bg-[#F7F5F0]">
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
          Sign in or create your account with Google.
        </p>

        {deleted && !message && (
          <p role="status" className="mb-4 text-sm text-forest-700 bg-forest-50 rounded-lg px-3 py-2">
            Your account and progress were deleted.
          </p>
        )}

        {message && (
          <p role="alert" className="mb-4 text-sm text-red-500 bg-red-50 rounded-lg px-3 py-2">
            {message}
          </p>
        )}

        {/* A plain server-action form: it works even before the page's JavaScript loads. */}
        <form action={signInWithGoogle}>
          <button
            type="submit"
            className="w-full flex items-center justify-center gap-3 rounded-xl border border-[#E4E2DD] bg-white py-3 text-sm font-semibold text-[#1A1A2E] hover:bg-[#FAFAF8] active:bg-[#F2F1EC] transition-colors"
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
              <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17z" />
              <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
              <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
            </svg>
            Continue with Google
          </button>
        </form>
      </div>
    </div>
  );
}
