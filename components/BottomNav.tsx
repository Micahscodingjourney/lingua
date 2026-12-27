"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { NavThrow, THROW_MS } from "@/components/lingua/NavThrow";

type NavItem = {
  href: string;
  label: string;
  /** Other sections that belong to this tab, so it stays lit on them. */
  also?: string[];
  icon: (active: boolean) => ReactNode;
};

const navItems: NavItem[] = [
  {
    href: "/dashboard",
    label: "Home",
    icon: (active: boolean) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M3 12L5 10M5 10L12 3L19 10M5 10V20C5 20.5523 5.44772 21 6 21H9M19 10L21 12M19 10V20C19 20.5523 18.5523 21 18 21H15M9 21C9 21 9 15 12 15C15 15 15 21 15 21M9 21H15" stroke={active ? "var(--color-forest-700)" : "var(--color-ink-soft)"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    href: "/dashboard/learn",
    label: "Learn",
    also: ["/dashboard/trace"],
    icon: (active: boolean) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M5 19c3-1 4-4 7-4s4 3 7 2M5 5h6v6H5zM13 9h6" stroke={active ? "var(--color-forest-700)" : "var(--color-ink-soft)"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    href: "/dashboard/immerse",
    label: "Immerse",
    also: ["/dashboard/phrases", "/dashboard/watch", "/dashboard/reading"],
    icon: (active: boolean) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M2.5 9.5c1.6-2.4 3.2-2.4 4.75 0s3.2 2.4 4.75 0 3.2-2.4 4.75 0 3.2 2.4 4.75 0M2.5 16c1.6-2.4 3.2-2.4 4.75 0s3.2 2.4 4.75 0 3.2-2.4 4.75 0 3.2 2.4 4.75 0" stroke={active ? "var(--color-forest-700)" : "var(--color-ink-soft)"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    href: "/dashboard/review",
    label: "Review",
    icon: (active: boolean) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M4 12a8 8 0 0113.7-5.7L20 8.6M20 4v4.6h-4.6M20 12a8 8 0 01-13.7 5.7L4 15.4M4 20v-4.6h4.6" stroke={active ? "var(--color-forest-700)" : "var(--color-ink-soft)"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    href: "/dashboard/signs",
    label: "Signs",
    icon: (active: boolean) => (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M4 5h16v10H4zM12 15v5M8 20h8M8 9h3M13 9h3M8 12h8" stroke={active ? "var(--color-forest-700)" : "var(--color-ink-soft)"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
];

/**
 * Full-screen flows hide the nav so the writing area gets the whole screen.
 * A trailing slash means only the pages below: the phrase shelf keeps the nav, a round of cards doesn't.
 */
const FOCUS_ROUTES = ["/dashboard/lesson", "/dashboard/review", "/dashboard/signs", "/dashboard/phrases/", "/dashboard/watch/"];

function isActive({ href, also = [] }: NavItem, pathname: string) {
  return href === "/dashboard" ? pathname === href : [href, ...also].some((r) => pathname.startsWith(r));
}

type Throw = { from: number; to: number; key: number };

export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const navRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [pending, setPending] = useState<number | null>(null);
  const [toss, setToss] = useState<Throw | null>(null);
  const [lastPath, setLastPath] = useState(pathname);

  // Once the route changes, the tapped tab is the real active tab again.
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setPending(null);
    setToss(null);
  }

  if (FOCUS_ROUTES.some((r) => pathname.startsWith(r))) return null;

  const routeIndex = navItems.findIndex((item) => isActive(item, pathname));
  const activeIndex = pending ?? routeIndex;

  function centerOf(i: number) {
    const el = itemRefs.current[i];
    const nav = navRef.current;
    if (!el || !nav) return 0;
    const a = el.getBoundingClientRect();
    return a.left + a.width / 2 - nav.getBoundingClientRect().left;
  }

  function onTap(e: MouseEvent<HTMLAnchorElement>, i: number, href: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (i === activeIndex || pending !== null || reduceMotion) return;
    e.preventDefault();
    const from = routeIndex >= 0 ? routeIndex : i;
    setPending(i);
    setToss({ from: centerOf(from), to: centerOf(i), key: i });
    router.prefetch(href);
    window.setTimeout(() => router.push(href), THROW_MS);
  }

  return (
    <nav
      ref={navRef}
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-paper/95 backdrop-blur border-t border-rule px-2 pb-safe"
    >
      {toss && <NavThrow key={toss.key} from={toss.from} to={toss.to} />}
      <div className="flex items-center justify-around py-2">
        {navItems.map((item, i) => {
          const active = i === activeIndex;
          return (
            <Link
              key={item.href}
              href={item.href}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              onClick={(e) => onTap(e, i, item.href)}
              aria-current={active ? "page" : undefined}
              className="relative flex flex-col items-center gap-1 px-4 py-2 rounded-xl"
            >
              {active && (
                <motion.span
                  layoutId="nav-active-pill"
                  aria-hidden
                  className="absolute inset-0 rounded-xl bg-[var(--color-forest-50)] shadow-[0_2px_10px_rgba(31,77,58,0.16)]"
                  transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">{item.icon(active)}</span>
              <span
                className={`relative text-[10px] font-medium tracking-wide transition-colors ${
                  active ? "text-[var(--color-forest-700)]" : "text-[var(--color-ink-soft)]"
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
