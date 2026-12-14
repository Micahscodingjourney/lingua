// TODO: rotate daily from the vocabulary seed once the backend serves it.
const WORD = { text: "木漏れ日", reading: "こもれび", romaji: "komorebi", meaning: "Sunlight filtering through the leaves of trees" };

export default function WordOfDayCard() {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-rule bg-white p-5 shadow-[0_1px_0_var(--color-rule)]">
      <div className="flex items-start justify-between gap-4">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Word of the day</p>
        {/* Little red seal, like the stamp on a calendar page */}
        <span lang="ja" aria-hidden="true" className="font-jp grid h-8 w-8 rotate-[-6deg] place-items-center rounded-md border-2 border-shu/70 text-sm text-shu">
          今
        </span>
      </div>
      <p lang="ja" className="font-jp mt-2 text-4xl leading-tight">
        <ruby>
          {WORD.text}
          <rt className="text-xs tracking-widest text-ink-soft">{WORD.reading}</rt>
        </ruby>
      </p>
      <p className="mt-1 text-sm font-medium text-forest-700">{WORD.romaji}</p>
      <p className="mt-3 text-sm leading-relaxed text-ink-soft">{WORD.meaning}</p>
      <button
        type="button"
        className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-forest-700/40 px-4 py-2 text-xs font-semibold text-forest-700 transition-colors hover:border-forest-700 hover:bg-forest-50"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Save word
      </button>
    </div>
  );
}
