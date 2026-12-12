/**
 * Zoom-to-word framing for real-world photos (signs, menus, packaging).
 *
 * Given a word's box on a photo, pick a crop window around it and the CSS
 * transform that fills the photo stage with that window. All inputs are
 * fractions of the photo (0..1, origin top left), like WordBox; the photo's
 * pixel size sets the aspect ratio so padding is even on both axes.
 *
 * The stage has the photo's aspect ratio, so the window keeps it too.
 */

export interface FracBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ZoomView {
  /** Window shown, as fractions of the photo. */
  window: FracBox;
  /** Scale for a layer with transform-origin 0 0 (1 = whole photo). */
  scale: number;
  /** Translation as a fraction of the stage size (use as `${x * 100}%`). */
  x: number;
  y: number;
}

export interface ZoomOptions {
  /** Padding around the word, as a multiple of its character size (the box's shorter side, so vertical text works too). */
  padByHeight?: number;
  /** Minimum padding, as a fraction of the photo's short side. */
  padMin?: number;
  /** Smallest window side, as a fraction of the photo's short side, so some context stays visible. */
  minContext?: number;
  /** Never zoom further than this (keeps the source sharp enough). */
  maxScale?: number;
}

export const ZOOM_DEFAULTS: Required<ZoomOptions> = { padByHeight: 0.6, padMin: 0.04, minContext: 0.25, maxScale: 4 };

/** Level 2 (context): more of the photo around the word, so neighbouring text is in view. */
export const CONTEXT_ZOOM: ZoomOptions = { padByHeight: 2.5, minContext: 0.55 };

export const FULL_VIEW: ZoomView = { window: { x: 0, y: 0, w: 1, h: 1 }, scale: 1, x: 0, y: 0 };

/** Union of boxes, for framing several learned words in one view. */
export function unionBox(boxes: FracBox[]): FracBox {
  const x1 = Math.min(...boxes.map((b) => b.x));
  const y1 = Math.min(...boxes.map((b) => b.y));
  const x2 = Math.max(...boxes.map((b) => b.x + b.w));
  const y2 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** Axis-aligned bound of a quad given in photo fractions. */
export function quadBounds(quad: [number, number][]): FracBox {
  const xs = quad.map((p) => p[0]);
  const ys = quad.map((p) => p[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

/**
 * Frame `box` on a photo of `width` x `height` pixels.
 * Works in pixels, then returns fractions.
 */
export function zoomTo(box: FracBox, width: number, height: number, opts: ZoomOptions = {}): ZoomView {
  const o = { ...ZOOM_DEFAULTS, ...opts };
  const W = width;
  const H = height;
  const short = Math.min(W, H);
  const bx = box.x * W;
  const by = box.y * H;
  const bw = box.w * W;
  const bh = box.h * H;

  const pad = Math.max(o.padByHeight * Math.min(bw, bh), o.padMin * short);
  let ww = Math.max(bw + 2 * pad, o.minContext * short, W / o.maxScale);
  let wh = Math.max(bh + 2 * pad, o.minContext * short, H / o.maxScale);

  // Grow the short side to the photo's aspect ratio.
  const aspect = W / H;
  if (ww / wh < aspect) ww = wh * aspect;
  else wh = ww / aspect;
  if (ww > W) {
    ww = W;
    wh = H;
  }

  // Centre on the word, then keep the window inside the photo.
  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  const wx = clamp(cx - ww / 2, 0, W - ww);
  const wy = clamp(cy - wh / 2, 0, H - wh);

  const scale = W / ww;
  const window = { x: wx / W, y: wy / H, w: ww / W, h: wh / H };
  return { window, scale, x: -window.x * scale || 0, y: -window.y * scale || 0 };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), Math.max(lo, hi));
}
