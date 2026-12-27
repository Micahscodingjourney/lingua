"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef, useState } from "react";
import { lookUp, WatchError } from "@/lib/lingua/watch/client";
import { putOnShelf } from "@/lib/lingua/watch/memory";
import { troubleText } from "@/lib/lingua/watch/words";
import { parseYouTubeLink } from "@/lib/lingua/watch/youtube";
import { Arrow } from "../ui";
import { PasteIcon, ReelIcon } from "./icons";
import { Poster } from "./Poster";
import { Trailer } from "./Trailer";

interface Found {
  id: string;
  startMs: number;
  title: string;
  channel: string;
}

const seatFor = ({ id, startMs }: Found) => `/dashboard/watch/${id}${startMs ? `?t=${Math.floor(startMs / 1000)}` : ""}`;

/** The front of the cinema: hand over a link, get a ticket. */
export function BoxOffice({ link = "" }: { link?: string }) {
  const still = useReducedMotion();
  const field = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(link);
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  /** The newest link wins, whichever answer comes back first. */
  const latest = useRef("");

  const find = async (typed: string) => {
    const ref = parseYouTubeLink(typed);
    setProblem(ref ? "" : troubleText("not_a_youtube_link"));
    if (!ref || latest.current === typed) return;
    latest.current = typed;
    setFound(null);
    setLooking(true);
    let next: Found | null = null;
    let trouble = "";
    try {
      next = await lookUp(typed);
    } catch (e) {
      const code = e instanceof WatchError ? e.code : "internal_error";
      // Only YouTube can say no. If our own lookup fails, the player will find out by itself.
      if (code === "embedding_off" || code === "video_not_found" || code === "unauthorized") trouble = troubleText(code);
      else next = { ...ref, title: "", channel: "" };
    }
    if (latest.current !== typed) return;
    setLooking(false);
    setProblem(trouble);
    setFound(next);
    // Put a phone's keyboard away, so the ticket has room.
    if (next) input.current?.blur();
    else latest.current = "";
  };

  const change = (value: string) => {
    setText(value);
    setProblem("");
    if (parseYouTubeLink(value)) void find(value);
    else {
      latest.current = "";
      setLooking(false);
      setFound(null);
    }
  };

  // Arriving from the bookmark: the link is already here.
  const start = useRef(find);
  useEffect(() => {
    if (link) void start.current(link);
  }, [link]);

  const paste = async () => {
    let copied = "";
    try {
      copied = (await navigator.clipboard.readText()).trim();
    } catch {
      // Not allowed here. The learner can still paste into the box.
    }
    if (!copied) return input.current?.focus();
    setText(copied.slice(0, 300));
    void find(copied);
  };

  return (
    <section aria-label="Bring a video" className="relative overflow-hidden rounded-[28px] bg-night text-paper shadow-[0_24px_50px_-26px_rgb(11_24_17/0.95)]">
      <div aria-hidden="true" className="night-sky absolute inset-0" />
      <div aria-hidden="true" className="marquee-bulbs relative h-5" />
      <Trailer className="relative" />

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void find(text);
          else void paste();
        }}
        className="relative px-5 pt-5 pb-6"
      >
        <label htmlFor={field} className="block font-display text-[23px] leading-tight">
          Bring any Japanese video from YouTube
        </label>
        <div className={`mt-3.5 flex items-center rounded-full bg-[#fbf8f0] p-1.5 pl-5 transition-shadow focus-within:shadow-[0_0_0_3px_var(--color-forest-300)] ${problem ? "animate-shake" : ""}`}>
          <input
            ref={input}
            id={field}
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            value={text}
            onChange={(e) => change(e.target.value)}
            placeholder="Paste a link"
            aria-describedby={`${field}-note`}
            className="min-w-0 flex-1 bg-transparent text-[16px] text-ink !outline-none placeholder:text-ink-soft/70"
          />
          <button type="submit" className="group flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-forest-700 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-forest-500 focus-visible:ring-2 focus-visible:ring-forest-300 focus-visible:ring-offset-2 focus-visible:outline-none">
            {looking ? (
              <ReelIcon spin size={20} />
            ) : text ? (
              <Arrow />
            ) : (
              <>
                <PasteIcon size={18} /> Paste
              </>
            )}
            {(looking || text) && <span className="sr-only">{looking ? "Looking it up" : "Find the video"}</span>}
          </button>
        </div>
        <p id={`${field}-note`} role="status" className={`mt-2.5 text-sm leading-snug ${problem ? "text-[#f0a48f]" : "text-[#a9bab0]"}`}>
          {problem || (looking ? "Printing your ticket…" : "Vlogs, cooking, trains, cats. Anything you'd watch anyway.")}
        </p>
      </form>

      <AnimatePresence initial={false}>
        {found && (
          <motion.div
            key={found.id}
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            transition={{ duration: still ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
            onAnimationComplete={() => document.getElementById(`${field}-ticket`)?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" })}
            className="relative overflow-hidden"
          >
            {/* The slot the ticket comes out of. */}
            <div aria-hidden="true" className="relative z-10 mx-4 h-2 rounded-full bg-black shadow-[0_1px_0_rgb(255_255_255/0.12)]" />
            <motion.div
              id={`${field}-ticket`}
              data-testid="ticket"
              initial={still ? false : { y: "-100%" }}
              animate={{ y: 0 }}
              transition={{ duration: 0.75, ease: [0.3, 0.9, 0.4, 1] }}
              className="mx-6 -mt-1 mb-6 scroll-mb-32 rounded-b-2xl bg-[#fbf8f0] p-3 pt-4 text-ink shadow-[0_18px_24px_-14px_rgb(0_0_0/0.8)]"
            >
              <div className="flex gap-3.5">
                <Poster id={found.id} className="w-32 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1 self-center">
                  <p className="line-clamp-2 leading-snug font-semibold" lang={/[ぁ-んァ-ヶ一-龠]/.test(found.title) ? "ja" : undefined}>
                    {found.title || "Your video"}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] text-ink-soft">{found.channel}</p>
                </div>
              </div>
              <Link
                href={seatFor(found)}
                // The lobby shows the title before the player has loaded.
                onClick={() => putOnShelf(found.id, { title: found.title, channel: found.channel })}
                className="group mt-3 flex min-h-12 items-center justify-center gap-2 rounded-full bg-shu px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#b34832] focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                Take my seat <Arrow />
              </Link>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
