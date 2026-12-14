"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, TopBar } from "./ui";
import { UPLOAD_TERMS, UPLOAD_TERMS_VERSION } from "@/lib/lingua/upload-terms";
import { shrinkPhoto } from "@/lib/lingua/shrink-photo";

const KINDS = [
  { id: "menu", label: "Menu", category: "restaurants" },
  { id: "sign", label: "Sign", category: "streets" },
  { id: "board", label: "Station board", category: "trains" },
  { id: "packaging", label: "Packaging", category: "shops" },
  { id: "notice", label: "Notice or poster text", category: "notices" },
] as const;

const ERRORS: Record<string, string> = {
  terms_not_accepted: "Please agree to the photo terms first.",
  photo_too_large: "That photo is too large. Try a smaller one.",
  unsupported_image_type: "Use a JPEG, PNG or WebP photo.",
  photo_too_small: "That photo is too small to read. Use one at least 800 pixels on its short side.",
  not_an_image: "That file doesn't look like a photo.",
  too_many_pending_uploads: "You have 20 photos waiting for review. Try again once some are checked.",
};

/** Share a real-world photo (menu, sign, packaging) for the Japan in the Wild feed. */
export default function SharePhoto() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("menu");
  const [location, setLocation] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  const pickFile = (f: File | null) => {
    setError(null);
    setFile(f);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(f ? URL.createObjectURL(f) : null);
  };

  const submit = async () => {
    if (!file || !agreed) return;
    setState("sending");
    setError(null);
    const k = KINDS.find((x) => x.id === kind)!;
    const body = new FormData();
    body.set("photo", await shrinkPhoto(file));
    body.set("kind", k.id);
    body.set("category", k.category);
    if (location.trim()) body.set("location", location.trim());
    body.set("accept_terms", UPLOAD_TERMS_VERSION);
    try {
      const res = await fetch("/api/signs/upload", { method: "POST", body });
      if (res.ok) return setState("done");
      // Vercel answers an oversized body itself, with a non-JSON 413.
      if (res.status === 413) {
        setError(ERRORS.photo_too_large);
        return setState("idle");
      }
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError(ERRORS[j.error ?? ""] ?? "Something went wrong. Please try again.");
    } catch {
      setError("You seem to be offline. Please try again.");
    }
    setState("idle");
  };

  if (state === "done") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">Thank you</p>
        <h1 className="font-display text-4xl">Photo sent for review</h1>
        <p className="text-ink-soft">We check every photo and mark its words. Once it&apos;s approved, learners who know those characters will see it.</p>
        <Button onClick={() => { pickFile(null); setAgreed(false); setState("idle"); }}>Share another</Button>
        <Link href="/dashboard/signs" className="text-forest-700 underline underline-offset-4">
          Back to Japan in the Wild
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Share a photo" backHref="/dashboard/signs" />
      <section className="flex flex-1 flex-col gap-5 px-5 pb-8">
        <h1 className="font-display text-[1.65rem] leading-tight">Seen Japanese out in the world?</h1>
        <p className="text-ink-soft">Menus, shop signs, station boards and packaging all help. Location data is removed from every photo.</p>

        <label className="relative grid aspect-[4/3] w-full cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-forest-300 bg-white text-ink-soft">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Your photo" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <span>Tap to take or choose a photo</span>
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="sr-only"
            aria-label="Photo"
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
        </label>

        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 text-sm font-semibold">What is it?</legend>
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={kind === k.id}
              onClick={() => setKind(k.id)}
              className={`rounded-full border px-4 py-2 text-sm ${kind === k.id ? "border-forest-700 bg-forest-700 text-white" : "border-ink/15 bg-white"}`}
            >
              {k.label}
            </button>
          ))}
        </fieldset>

        <label className="flex flex-col gap-1 text-sm font-semibold">
          Where was it? <span className="font-normal text-ink-soft">Optional, for example &quot;a ramen shop in Osaka&quot;</span>
          <input
            value={location}
            maxLength={200}
            onChange={(e) => setLocation(e.target.value)}
            className="rounded-xl border border-ink/15 bg-white px-3 py-2 font-normal"
          />
        </label>

        <div className="rounded-2xl bg-white p-4 text-sm shadow-card">
          <p className="mb-2 font-semibold">Photo terms</p>
          <ul className="list-disc space-y-1 pl-5 text-ink-soft">
            {UPLOAD_TERMS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <label className="mt-3 flex items-start gap-2 font-semibold">
            <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />I agree to these terms
          </label>
        </div>

        {error && (
          <p role="alert" className="text-shu">
            {error}
          </p>
        )}
        <Button className="mt-auto" disabled={!file || !agreed || state === "sending"} onClick={submit}>
          {state === "sending" ? "Sending…" : "Send for review"}
        </Button>
        <Link href="/photos" className="text-center text-xs text-ink-soft underline underline-offset-4">
          About photos in Lingua, credits and removal requests
        </Link>
      </section>
    </div>
  );
}
