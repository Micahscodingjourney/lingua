"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { CloseIcon } from "./icons";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-300 focus-visible:ring-offset-2 focus-visible:ring-offset-night";

const PILL = `group inline-flex min-h-13 items-center justify-center gap-2.5 rounded-full px-6 text-[15px] font-semibold transition-colors duration-200 ${FOCUS}`;
const LOUD = "bg-paper text-forest-900 hover:bg-white disabled:bg-night-3 disabled:text-paper/80";
const QUIET = "border border-night-3 bg-night-2 text-paper hover:border-forest-500 disabled:opacity-60";

/** The one thing to do next, with the lights down. */
export function NightButton({ children, onClick, disabled, quiet = false, submit = false, className = "", ref }: { children: ReactNode; onClick?: () => void; disabled?: boolean; quiet?: boolean; submit?: boolean; className?: string; ref?: Ref<HTMLButtonElement> }) {
  return (
    <motion.button
      ref={ref}
      type={submit ? "submit" : "button"}
      onClick={onClick}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={`${PILL} ${quiet ? QUIET : LOUD} ${className}`}
    >
      {children}
    </motion.button>
  );
}

/** The same, when what comes next is another page. */
export const NightLink = ({ href, quiet = false, children }: { href: string; quiet?: boolean; children: ReactNode }) => (
  <Link href={href} className={`${PILL} ${quiet ? QUIET : LOUD}`}>
    {children}
  </Link>
);

/** A keyboard shortcut, shown where there is a keyboard. */
export const Key = ({ children }: { children: ReactNode }) => (
  <kbd className="ml-1.5 hidden rounded border border-night-3 px-1 font-sans text-[10px] font-medium text-[#8fa197] [@media(hover:hover)_and_(min-width:1024px)]:inline">{children}</kbd>
);

/** A small round button with its name underneath. */
export function RoundButton({ label, children, onClick, pressed, disabled, keys }: { label: string; children: ReactNode; onClick: () => void; pressed?: boolean; disabled?: boolean; keys?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={pressed} className="group flex w-20 flex-col items-center gap-1.5 text-[11.5px] leading-tight font-medium text-[#a9bab0] disabled:opacity-40 focus-visible:outline-none">
      <span
        className={`grid h-13 w-13 place-items-center rounded-full border transition-[background-color,border-color,color,transform] duration-200 group-active:scale-95 group-focus-visible:ring-2 group-focus-visible:ring-forest-300 ${
          pressed ? "border-paper bg-paper text-forest-900" : "border-night-3 bg-night-2 text-paper group-hover:border-forest-500 group-hover:bg-night-3"
        }`}
      >
        {children}
      </span>
      <span className="whitespace-nowrap">
        {label}
        {keys && <Key>{keys}</Key>}
      </span>
    </button>
  );
}

/** A panel that slides up over the subtitles. It stays below the video, which must never be covered. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const still = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => before?.focus?.();
  }, []);
  return (
    <motion.div className="absolute inset-0 z-30 flex flex-col justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-night/70 lg:split:rounded-3xl" />
      <motion.div
        ref={ref}
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        initial={still ? false : { y: 40 }}
        animate={{ y: 0 }}
        exit={still ? undefined : { y: 40 }}
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
        className="relative max-h-full overflow-y-auto overscroll-contain rounded-t-3xl border-t border-night-3 bg-night-2 px-5 pt-4 pb-safe-8 text-paper outline-none lg:rounded-3xl lg:border"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className={`-mr-2 grid h-10 w-10 place-items-center rounded-full text-[#a9bab0] hover:bg-night-3 hover:text-paper ${FOCUS}`}>
            <CloseIcon size={20} />
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

/** Pick one of a few, side by side. */
export function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full border border-night-3 bg-night p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-9 flex-1 rounded-full px-3 text-sm font-semibold transition-colors ${FOCUS} ${o.value === value ? "bg-paper text-forest-900" : "text-[#a9bab0] hover:text-paper"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={`relative h-8 w-13 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-40 ${FOCUS} ${on ? "bg-forest-300" : "bg-night-3"}`}>
      <span className={`absolute top-1 left-1 h-6 w-6 rounded-full transition-[transform,background-color] duration-200 ${on ? "translate-x-5 bg-night" : "bg-[#a9bab0]"}`} />
    </button>
  );
}
