import Link from "next/link";

/** Plain reading layout for the public privacy and support pages. */
export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-ink">
      <Link href="/" className="text-sm text-ink-soft">
        lingua
      </Link>
      <h1 className="font-display text-4xl mt-6">{title}</h1>
      {updated && <p className="mt-2 text-sm text-ink-soft">Last updated {updated}</p>}
      <div className="mt-8 space-y-5 leading-relaxed [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_a]:text-forest-700 [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1">
        {children}
      </div>
    </main>
  );
}
