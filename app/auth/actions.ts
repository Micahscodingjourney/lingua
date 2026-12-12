"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Where the browser came from, e.g. http://localhost:3000 or http://192.168.1.23:3000. */
async function siteOrigin() {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Sends the browser to Google. Google returns to Supabase, which returns to
 * /auth/callback on the same address the user started from, so this works on
 * localhost, on a phone over Wi-Fi, and in production. That address must be
 * listed under Supabase > Authentication > URL Configuration > Redirect URLs.
 */
export async function signInWithGoogle() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await siteOrigin()}/auth/callback` },
  });

  if (error || !data.url) {
    redirect("/login?error=google_unavailable");
  }
  redirect(data.url);
}

export async function signout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

/**
 * Permanently deletes the signed-in user. Profiles, review cards, attempts and
 * sign answers go with it (on delete cascade); sign photos they uploaded stay,
 * with uploaded_by set to null. Required by App Store guideline 5.1.1(v).
 */
export async function deleteAccount(formData: FormData) {
  if (formData.get("confirm") !== "DELETE") {
    redirect("/dashboard/account?error=confirm");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await createAdminClient().auth.admin.deleteUser(user.id);
  if (error) redirect("/dashboard/account?error=failed");

  // The session's tokens are now invalid; clear its cookies locally.
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/login?deleted=1");
}
