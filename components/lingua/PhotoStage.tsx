"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { SignPhoto, WordBox } from "@/lib/lingua/types";
import { CONTEXT_ZOOM, FULL_VIEW, quadBounds, zoomTo, type ZoomOptions } from "@/lib/lingua/zoom";

const DEFAULT_W = 4;
const DEFAULT_H = 3;

/**
 * A real-world photo (sign, menu, packaging) on a stage that can glide in to
 * one word and dim everything else. Words are positioned in photo fractions
 * inside the zoomed layer, so tap targets and outlines move with the zoom.
 */
export default function PhotoStage({
  photo,
  focusId,
  highlightId,
  tappable,
  wrongId,
  onTap,
  context,
}: {
  photo: SignPhoto;
  /** Level 2: frame the word with more of the photo around it. */
  context?: boolean;
  /** Word to zoom into and spotlight. Leave out to show the whole photo (find-it). */
  focusId?: string;
  /** Word to outline without zooming (e.g. the answer after a find-it). */
  highlightId?: string;
  tappable?: boolean;
  wrongId?: string;
  onTap?: (w: WordBox) => void;
}) {
  const width = photo.width ?? DEFAULT_W;
  const height = photo.height ?? DEFAULT_H;
  const reduceMotion = useReducedMotion();
  const maskId = useId();
  const focus = photo.words.find((w) => w.id === focusId);

  // Start on the whole photo, then glide in, so the learner sees where the word sits.
  // Remount (key) the stage per question to start again from the whole photo.
  const [zoomed, setZoomed] = useState(false);
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => setZoomed(true), reduceMotion ? 0 : 450);
    return () => clearTimeout(t);
  }, [focus, photo.id, reduceMotion]);

  const target = useMemo(() => {
    if (!focus) return FULL_VIEW;
    const opts: ZoomOptions = context ? CONTEXT_ZOOM : {};
    return zoomTo(focus.quad ? quadBounds(focus.quad) : focus, width, height, opts);
  }, [focus, width, height, context]);
  const view = focus && zoomed ? target : FULL_VIEW;

  const spotlight = !!focus && zoomed;
  const canZoom = target.scale > 1.05;
  const transition = reduceMotion ? { duration: 0 } : { type: "tween" as const, ease: "easeInOut" as const, duration: 1.2 };

  return (
    <figure
      className="relative w-full overflow-hidden rounded-2xl bg-ink shadow-card"
      style={{ aspectRatio: `${width} / ${height}` }}
      data-testid="photo-stage"
      data-zoomed={spotlight ? "true" : "false"}
    >
      <motion.div
        className="absolute inset-0"
        style={{ transformOrigin: "0 0" }}
        initial={false}
        animate={{ x: `${view.x * 100}%`, y: `${view.y * 100}%`, scale: view.scale }}
        transition={transition}
      >
        {photo.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.imageUrl} alt={photo.alt} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <MockSign photo={photo} />
        )}

        {focus && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <defs>
              <mask id={maskId}>
                <rect x="0" y="0" width="100" height="100" fill="white" />
                <polygon points={outline(focus)} fill="black" />
              </mask>
            </defs>
            <motion.rect
              x="0"
              y="0"
              width="100"
              height="100"
              fill="#0f1a14"
              mask={`url(#${maskId})`}
              initial={false}
              animate={{ opacity: spotlight ? (context ? 0.4 : 0.6) : 0 }}
              transition={transition}
            />
            <motion.polygon
              points={outline(focus)}
              fill="none"
              stroke="#8fb9a1"
              // viewBox units; divide by the zoom so the line stays about 3px on a phone.
              strokeWidth={0.7 / view.scale}
              strokeLinejoin="round"
              initial={false}
              animate={{ opacity: spotlight ? 1 : 0 }}
              transition={transition}
            />
          </svg>
        )}

        {photo.words.map((w) => {
          const on = w.id === highlightId && w.id !== focusId;
          const wrong = w.id === wrongId;
          return (
            <motion.button
              key={w.id}
              type="button"
              disabled={!tappable}
              onClick={() => onTap?.(w)}
              aria-label={tappable ? `Word ${w.text}` : undefined}
              initial={false}
              animate={on ? { boxShadow: ["0 0 0 0px rgba(143,185,161,0.9)", "0 0 0 6px rgba(143,185,161,0)"] } : { boxShadow: "0 0 0 0px rgba(0,0,0,0)" }}
              transition={on ? { duration: 1.4, repeat: Infinity } : undefined}
              className={`absolute rounded-lg border-solid ${on ? "border-forest-300" : wrong ? "border-shu" : tappable ? "border-white/40 border-dashed" : "border-transparent"}`}
              style={{
                left: `${w.x * 100}%`,
                top: `${w.y * 100}%`,
                width: `${w.w * 100}%`,
                height: `${w.h * 100}%`,
                // Keep the border about 3px on screen at any zoom.
                borderWidth: 3 / view.scale,
              }}
            />
          );
        })}
      </motion.div>

      {canZoom && (
        <button
          type="button"
          onClick={() => setZoomed((z) => !z)}
          className="absolute bottom-2 right-2 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur"
        >
          {spotlight ? "Whole photo" : "Zoom in"}
        </button>
      )}
      <figcaption className="sr-only">{photo.alt}</figcaption>
    </figure>
  );
}

/** SVG points in the 0..100 viewBox: the word's quad if tagged, else its box corners. */
function outline(w: WordBox): string {
  const pts: [number, number][] = w.quad ?? [
    [w.x, w.y],
    [w.x + w.w, w.y],
    [w.x + w.w, w.y + w.h],
    [w.x, w.y + w.h],
  ];
  return pts.map(([x, y]) => `${(x * 100).toFixed(3)},${(y * 100).toFixed(3)}`).join(" ");
}

/** Stand-ins until real photos arrive: a JR-style station board, or a menu board for restaurants. */
function MockSign({ photo }: { photo: SignPhoto }) {
  if (photo.category === "restaurant") return <MockMenu photo={photo} />;
  return (
    <div className="absolute inset-0 bg-gradient-to-b from-[#2b3440] to-[#151b22]">
      <div className="absolute inset-x-[4%] top-[14%] bottom-[22%] rounded-md bg-[#f4c430]" />
      {photo.words.map((w) => (
        <div
          key={w.id}
          className="absolute grid place-items-center font-jp font-semibold text-[#1a1a1a]"
          style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%`, width: `${w.w * 100}%`, height: `${w.h * 100}%`, fontSize: "clamp(2rem, 11vw, 3.4rem)" }}
          lang="ja"
        >
          {w.text}
        </div>
      ))}
      <div className="absolute inset-x-[4%] bottom-[8%] flex justify-between text-[11px] font-semibold tracking-widest text-white/70">
        <span>EXIT</span>
        <span>→</span>
      </div>
    </div>
  );
}

/** A wooden menu board with small text, so zooming has something to do. Text scales with the stage width. */
function MockMenu({ photo }: { photo: SignPhoto }) {
  return (
    <div className="absolute inset-0 bg-[#3b2a1d] [container-type:inline-size]">
      <div className="absolute inset-[5%] rounded-sm bg-[#f3ead8] shadow-inner" />
      {photo.words.map((w) => (
        <div
          key={w.id}
          className="absolute flex items-center font-jp font-semibold text-[#2a1d12]"
          style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%`, width: `${w.w * 100}%`, height: `${w.h * 100}%`, fontSize: `${w.h * 60}cqw` }}
          lang="ja"
        >
          {w.text}
        </div>
      ))}
    </div>
  );
}
