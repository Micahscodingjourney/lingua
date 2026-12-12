import Link from "next/link";
import { redirect } from "next/navigation";
import { deleteAccount, signout } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/server";

const ERRORS: Record<string, string> = {
  confirm: "Type DELETE in capitals to confirm.",
  failed: "We couldn't delete your account. Please try again, or email us if it keeps happening.",
};

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await searchParams;
  const message = error ? (ERRORS[error] ?? ERRORS.failed) : null;
  const provider = user.app_metadata?.provider;
  const signedInWith = provider === "apple" ? "Apple" : provider === "google" ? "Google" : null;

  return (
    <div className="px-5 pt-12 pb-28 space-y-6">
      <Link href="/dashboard" className="text-sm text-ink-soft">
        ← Back
      </Link>
      <h1 className="font-display text-3xl text-ink">Account</h1>

      <section className="bg-white rounded-2xl p-5 shadow-card space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Signed in as</p>
        <p className="text-ink break-all">{user.email ?? "Hidden email"}</p>
        {signedInWith && <p className="text-sm text-ink-soft">with {signedInWith}</p>}
        <form action={signout} className="pt-3">
          <button type="submit" className="text-sm font-semibold text-forest-700">
            Sign out
          </button>
        </form>
      </section>

      <section className="bg-white rounded-2xl p-5 shadow-card space-y-3">
        <h2 className="text-lg font-semibold text-ink">Delete account</h2>
        <p className="text-sm text-ink-soft">
          This permanently deletes your account, your progress, reviews and streak. It can&apos;t be undone.
        </p>
        {message && (
          <p role="alert" className="text-sm text-shu bg-shu-50 rounded-lg px-3 py-2">
            {message}
          </p>
        )}
        <form action={deleteAccount} className="space-y-3">
          <label className="block text-sm text-ink">
            Type <span className="font-semibold">DELETE</span> to confirm
            <input
              name="confirm"
              autoComplete="off"
              autoCapitalize="characters"
              className="mt-1 block w-full rounded-xl border border-rule bg-paper px-3 py-2 text-ink"
            />
          </label>
          <button
            type="submit"
            className="w-full rounded-xl bg-shu py-3 text-sm font-semibold text-white active:opacity-90"
          >
            Delete my account
          </button>
        </form>
      </section>
    </div>
  );
}
