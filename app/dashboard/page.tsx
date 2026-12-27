import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import WordOfDayCard from "@/components/WordOfDayCard";
import { signout } from "@/app/auth/actions";
import { ReminderCard } from "@/components/native/ReminderCard";
import { Mascot } from "@/components/lingua/Mascot";
import { Reveal } from "@/components/lingua/Reveal";
import { PhraseRow } from "@/components/phrases/PhraseRow";
import { getNextModule, getReviewQueue } from "@/lib/lingua/mock";
import { DECKS } from "@/lib/phrases";

// TODO(srs): streak, XP and level come from the backend once progress is wired up.
const STREAK_DAYS = 7;
const XP = { total: 1030, levelStart: 500, levelEnd: 1500, level: 7 };

const PRACTICE = [
  { href: "/dashboard/trace", glyph: "書", title: "Free writing", body: "Any kana or kanji, stroke by stroke" },
  { href: "/dashboard/signs", glyph: "看", title: "Real signs", body: "Read photos from around Japan" },
  { href: "/dashboard/reading", glyph: "読", title: "Reading", body: "Short texts at your level" },
];

/** Words worth a day each: the ones English has no word for, and four-character sayings. */
const DAILY = DECKS.filter((d) => d.id === "no-word-for-it" || d.id === "four-characters").flatMap((d) => d.phrases);

function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const firstName =
    user.user_metadata?.full_name?.split(" ")[0] ||
    user.email?.split("@")[0] ||
    "there";

  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const next = getNextModule();
  const due = getReviewQueue().length;
  const word = DAILY[Math.floor(+now / 86_400_000) % DAILY.length];
  const levelPct = ((XP.total - XP.levelStart) / (XP.levelEnd - XP.levelStart)) * 100;

  return (
    <div className="px-5 pt-12 pb-4 space-y-6">
      {/* Header */}
      <Reveal className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink-soft">{greeting}</p>
          <h1 className="mt-0.5 font-display text-3xl capitalize">{firstName}</h1>
        </div>

        {/* Streak: a small hanko-style stamp rather than an emoji */}
        <div className="flex items-center gap-2 rounded-full border border-shu/25 bg-white py-1 pr-3.5 pl-1 shadow-[0_1px_0_var(--color-rule)]">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-shu text-xs font-bold text-white tabular-nums">{STREAK_DAYS}</span>
          <span className="text-sm font-semibold text-ink">day streak</span>
        </div>
      </Reveal>

      {/* Mascot */}
      <Mascot size={84} />

      {/* Up next: the one thing to tap */}
      <Reveal order={1}>
        {next ? (
          <Link
            href={`/dashboard/lesson/${next.id}`}
            className="group relative block overflow-hidden rounded-3xl bg-forest-900 p-5 text-white shadow-[0_18px_40px_-22px_rgb(18_48_31/0.9)] transition-transform duration-300 hover:-translate-y-0.5 active:scale-[0.99]"
          >
            <span aria-hidden="true" lang="ja" className="font-jp pointer-events-none absolute -top-4 -right-2 text-[9rem] leading-none text-white/[0.07] select-none">
              {next.characters[0]?.char}
            </span>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-300">Up next</p>
            <p className="mt-1 font-display text-3xl">{next.title}</p>
            <p className="mt-0.5 text-sm text-white/70">{next.subtitle}</p>
            <div className="mt-4 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-forest-300" style={{ width: `${Math.max(4, next.learnedRatio * 100)}%` }} />
              </div>
              <span className="text-xs font-semibold tabular-nums text-white/70">{Math.round(next.learnedRatio * 100)}%</span>
            </div>
            <span className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-paper px-6 text-[15px] font-semibold text-forest-900 transition-colors group-hover:bg-white">
              {next.learnedRatio > 0 ? "Continue lesson" : "Start lesson"} <Chevron />
            </span>
          </Link>
        ) : (
          <Link href="/dashboard/learn" className="group flex items-center justify-between rounded-3xl bg-forest-900 p-5 text-white">
            <span className="font-display text-2xl">See the learning path</span>
            <Chevron />
          </Link>
        )}
      </Reveal>

      {/* Reviews due */}
      <Reveal order={2}>
        <Link
          href="/dashboard/review"
          className="group flex items-center gap-4 rounded-2xl border border-rule bg-white px-4 py-3.5 shadow-[0_1px_0_var(--color-rule)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-forest-300 hover:shadow-card"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-forest-50 font-display text-xl text-forest-700 tabular-nums">{due}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{due === 1 ? "Review due" : "Reviews due"}</span>
            <span className="block text-sm text-ink-soft">{due ? "Write and read from memory" : "All caught up for today"}</span>
          </span>
          <span className="text-forest-700">
            <Chevron />
          </span>
        </Link>
      </Reveal>

      {/* Level */}
      <Reveal order={3} className="rounded-2xl border border-rule bg-white px-4 py-3.5 shadow-[0_1px_0_var(--color-rule)]">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="font-display text-lg">Level {XP.level}</span>
          <span className="text-xs font-semibold tabular-nums text-ink-soft">
            {XP.total.toLocaleString("en-US")} / {XP.levelEnd.toLocaleString("en-US")} XP
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-ink/[0.07]">
          <div className="h-full rounded-full bg-forest-500" style={{ width: `${levelPct}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-ink-soft">{XP.levelEnd - XP.total} XP until level {XP.level + 1}</p>
      </Reveal>

      {/* iOS app only */}
      <ReminderCard />

      {/* Word of the Day */}
      <Reveal order={4}>
        <WordOfDayCard phrase={word} />
      </Reveal>

      {/* Practice */}
      <Reveal order={5}>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Practice</h2>
        <ul className="space-y-3">
          <li>
            <PhraseRow />
          </li>
          {PRACTICE.map((p) => (
            <li key={p.href}>
              <Link
                href={p.href}
                className="group flex items-center gap-4 rounded-2xl border border-rule bg-white px-4 py-3 shadow-[0_1px_0_var(--color-rule)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-forest-300 hover:shadow-card"
              >
                <span lang="ja" aria-hidden="true" className="font-jp grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper-2 text-xl text-forest-700">
                  {p.glyph}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{p.title}</span>
                  <span className="block truncate text-sm text-ink-soft">{p.body}</span>
                </span>
                <span className="text-ink-soft group-hover:text-forest-700">
                  <Chevron />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Reveal>

      {/* Account */}
      <div className="flex items-center gap-4 pt-2">
        <form action={signout}>
          <button type="submit" className="text-xs text-ink-soft transition-colors hover:text-ink">
            Sign out
          </button>
        </form>
        <Link href="/dashboard/account" className="text-xs text-ink-soft transition-colors hover:text-ink">
          Account
        </Link>
      </div>
    </div>
  );
}
