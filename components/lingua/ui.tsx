"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import type { TraceGrade } from "@/lib/lingua/types";

const BUTTON_BASE =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold tracking-wide transition-[background-color,box-shadow,color,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper";

const BUTTON_VARIANT = {
  primary:
    "bg-forest-700 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_8px_18px_-10px_rgb(18_48_31/0.7)] hover:bg-forest-900 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_12px_22px_-10px_rgb(18_48_31/0.75)] disabled:bg-forest-300 disabled:shadow-none",
  ghost: "border border-forest-700/70 bg-white/60 text-forest-700 hover:border-forest-700 hover:bg-forest-50 disabled:opacity-40",
  quiet: "text-ink-soft hover:text-ink disabled:opacity-40",
} as const;

type ButtonVariant = keyof typeof BUTTON_VARIANT;

const press = { scale: 0.97 };
const pressSpring = { type: "spring", stiffness: 500, damping: 30 } as const;

export function Button({
  children,
  onClick,
  variant = "primary",
  disabled,
  className = "",
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit";
}) {
  return (
    <motion.button
      type={type}
      whileTap={disabled ? undefined : press}
      transition={pressSpring}
      onClick={onClick}
      disabled={disabled}
      className={`${BUTTON_BASE} ${BUTTON_VARIANT[variant]} ${className}`}
    >
      {children}
    </motion.button>
  );
}

const MotionLink = motion.create(Link);

/** A link that looks and presses like a Button, for calls to action that navigate. */
export function ButtonLink({
  href,
  children,
  variant = "primary",
  className = "",
}: {
  href: string;
  children: ReactNode;
  variant?: ButtonVariant;
  className?: string;
}) {
  return (
    <MotionLink href={href} whileTap={press} transition={pressSpring} className={`${BUTTON_BASE} ${BUTTON_VARIANT[variant]} ${className}`}>
      {children}
    </MotionLink>
  );
}

/** Small right-pointing arrow that nudges forward when its parent `group` is hovered. */
export function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`transition-transform duration-200 group-hover:translate-x-0.5 ${className}`}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function ProgressBar({ value, className = "" }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-ink/[0.07] ${className}`} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      {/* A sliver shows at 0% so the bar reads as a track to fill, not an empty line. */}
      <motion.div className="h-full rounded-full bg-forest-500" initial={false} animate={{ width: `max(0.5rem, ${pct}%)` }} transition={{ type: "spring", stiffness: 140, damping: 22 }} />
    </div>
  );
}

/** True once the page has scrolled, so sticky bars only get a backdrop when content runs under them. */
function useScrolled(threshold = 4) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);
  return scrolled;
}

export function TopBar({ title, backHref = "/dashboard", progress, count }: { title?: string; backHref?: string; progress?: number; count?: string }) {
  const scrolled = useScrolled();
  return (
    <header
      className={`sticky top-0 z-10 px-5 pt-4 pb-3 transition-[background-color,box-shadow] duration-300 ${scrolled ? "bg-paper/85 shadow-[0_1px_0_var(--color-rule)] backdrop-blur-md" : "bg-transparent"}`}
    >
      <div className="flex items-center gap-3">
        <Link href={backHref} aria-label="Close" className="-ml-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
        {progress !== undefined ? <ProgressBar value={progress} /> : <h1 className="font-display text-xl">{title}</h1>}
        {count && <span className="shrink-0 text-xs font-semibold tabular-nums text-ink-soft">{count}</span>}
      </div>
    </header>
  );
}

/** End-of-session screen: a big glyph, a headline and one clear next step. */
export function EndScreen({
  glyph,
  eyebrow,
  title,
  body,
  cta,
  secondary,
  children,
}: {
  glyph?: string;
  eyebrow?: string;
  title: ReactNode;
  body?: ReactNode;
  /** Give `onClick` instead of `href` to go on without leaving the page. */
  cta: { label: string } & ({ href: string } | { onClick: () => void });
  secondary?: { href: string; label: string };
  children?: ReactNode;
}) {
  const rise = (delay: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.45, ease: [0.22, 1, 0.36, 1] as const } });
  return (
    <div data-focus className="flex min-h-dvh flex-col px-6 pt-16 pb-safe-8">
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        {glyph && (
          <motion.span
            initial={{ scale: 0.6, rotate: -10, opacity: 0 }}
            animate={{ scale: 1, rotate: -4, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 16 }}
            className="font-jp grid h-28 w-28 place-items-center rounded-[28px] border-[3px] border-shu/80 text-6xl text-shu"
            lang="ja"
            aria-hidden="true"
          >
            {glyph}
          </motion.span>
        )}
        {eyebrow && (
          <motion.p {...rise(0.1)} className="mt-2 text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">
            {eyebrow}
          </motion.p>
        )}
        <motion.h1 {...rise(0.16)} className="font-display text-4xl leading-tight text-balance">
          {title}
        </motion.h1>
        {body && (
          <motion.p {...rise(0.22)} className="max-w-xs text-ink-soft text-balance">
            {body}
          </motion.p>
        )}
        {children && <motion.div {...rise(0.28)} className="w-full">{children}</motion.div>}
      </div>
      <motion.div {...rise(0.34)} className="mx-auto flex w-full max-w-sm flex-col items-center gap-3">
        {"href" in cta ? (
          <ButtonLink href={cta.href} className="group w-full">
            {cta.label} <Arrow />
          </ButtonLink>
        ) : (
          <Button onClick={cta.onClick} className="group w-full">
            {cta.label} <Arrow />
          </Button>
        )}
        {secondary && (
          <Link href={secondary.href} className="py-2 text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline">
            {secondary.label}
          </Link>
        )}
      </motion.div>
    </div>
  );
}

export function StepLabel({ n, label }: { n: number; label: string }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest-500">
      Step {n} of 5 · {label}
    </p>
  );
}

const GRADE_STYLE: Record<TraceGrade, { label: string; jp: string; cls: string }> = {
  clean: { label: "Clean", jp: "花丸", cls: "bg-kin/15 text-kin border-kin/40" },
  pass: { label: "Pass", jp: "合格", cls: "bg-forest-50 text-forest-700 border-forest-300" },
  repeat: { label: "Once more", jp: "もう一度", cls: "bg-shu-50 text-shu border-shu/40" },
};

/** Grade stamp, styled like a teacher's hanko on a worksheet. */
export function GradeStamp({ grade, score }: { grade: TraceGrade; score: number }) {
  const g = GRADE_STYLE[grade];
  return (
    <motion.div
      initial={{ scale: 1.6, rotate: -14, opacity: 0 }}
      animate={{ scale: 1, rotate: -6, opacity: 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 18 }}
      className={`inline-flex items-center gap-2 rounded-xl border-2 px-3 py-1.5 ${g.cls}`}
    >
      <span className="font-jp text-lg leading-none">{g.jp}</span>
      <span className="text-sm font-semibold">
        {g.label} · {Math.round(score * 100)}%
      </span>
    </motion.div>
  );
}

export function ChoiceGrid({
  choices,
  answer,
  picked,
  onPick,
  jp = false,
}: {
  choices: string[];
  answer: string;
  picked: string | null;
  onPick: (c: string) => void;
  jp?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {choices.map((c, i) => {
        const state = picked == null ? "idle" : c === answer ? "right" : c === picked ? "wrong" : "dim";
        const cls = {
          idle: "border-rule bg-white shadow-[0_1px_0_var(--color-rule)] hover:-translate-y-0.5 hover:border-forest-300 hover:shadow-card",
          right: "border-forest-500 bg-forest-50 text-forest-900",
          wrong: "border-shu bg-shu-50 text-shu",
          dim: "border-rule bg-white text-ink/35",
        }[state];
        return (
          <motion.button
            key={c}
            initial={{ opacity: 0, y: 10 }}
            whileTap={picked == null ? { scale: 0.97 } : undefined}
            animate={state === "wrong" ? { opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] } : state === "right" ? { opacity: 1, y: 0, x: 0, scale: [1, 1.04, 1] } : { opacity: 1, y: 0, x: 0 }}
            transition={picked == null ? { delay: 0.04 * i, duration: 0.3, ease: "easeOut" } : { duration: 0.32 }}
            disabled={picked != null}
            onClick={() => onPick(c)}
            className={`relative min-h-14 rounded-2xl border-2 px-3 py-3 text-lg font-medium transition-[border-color,background-color,box-shadow,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${jp ? "font-jp" : ""} ${cls}`}
          >
            {c}
            {state === "right" && (
              <motion.svg initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 20 }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="absolute top-1/2 right-3 -translate-y-1/2 text-forest-500">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </motion.svg>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}
