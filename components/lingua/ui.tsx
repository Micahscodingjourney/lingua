"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import type { TraceGrade } from "@/lib/lingua/types";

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
  variant?: "primary" | "ghost" | "quiet";
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit";
}) {
  const styles = {
    primary: "bg-forest-700 text-white hover:bg-forest-900 disabled:bg-forest-300",
    ghost: "border border-forest-700 text-forest-700 hover:bg-forest-50 disabled:opacity-40",
    quiet: "text-ink-soft hover:text-ink disabled:opacity-40",
  }[variant];
  return (
    <motion.button
      type={type}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      onClick={onClick}
      disabled={disabled}
      className={`min-h-12 rounded-full px-6 text-[15px] font-semibold tracking-wide transition-colors ${styles} ${className}`}
    >
      {children}
    </motion.button>
  );
}

export function ProgressBar({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-paper-2 ${className}`} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div className="h-full rounded-full bg-forest-500" initial={false} animate={{ width: `${Math.min(1, value) * 100}%` }} transition={{ type: "spring", stiffness: 140, damping: 22 }} />
    </div>
  );
}

export function TopBar({ title, backHref = "/dashboard", progress }: { title?: string; backHref?: string; progress?: number }) {
  return (
    <header className="sticky top-0 z-10 bg-paper/90 px-5 pt-4 pb-3 backdrop-blur">
      <div className="flex items-center gap-3">
        <Link href={backHref} aria-label="Close" className="-ml-2 grid h-10 w-10 place-items-center rounded-full text-ink-soft hover:bg-paper-2">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
        {progress !== undefined ? <ProgressBar value={progress} /> : <h1 className="font-display text-xl">{title}</h1>}
      </div>
    </header>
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
      {choices.map((c) => {
        const state = picked == null ? "idle" : c === answer ? "right" : c === picked ? "wrong" : "dim";
        const cls = {
          idle: "border-rule bg-white hover:border-forest-300",
          right: "border-forest-500 bg-forest-50 text-forest-900",
          wrong: "border-shu bg-shu-50 text-shu",
          dim: "border-rule bg-white opacity-50",
        }[state];
        return (
          <motion.button
            key={c}
            whileTap={picked == null ? { scale: 0.97 } : undefined}
            animate={state === "wrong" ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
            transition={{ duration: 0.32 }}
            disabled={picked != null}
            onClick={() => onPick(c)}
            className={`min-h-14 rounded-2xl border-2 px-3 py-3 text-lg font-medium transition-colors ${jp ? "font-jp" : ""} ${cls}`}
          >
            {c}
          </motion.button>
        );
      })}
    </div>
  );
}
