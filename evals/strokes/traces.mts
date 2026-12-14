// Synthetic trace generation for the stroke scorer eval.
// Coordinates are Hanzi Writer's 1024-unit character space (y up).

export type Pt = { x: number; y: number };
export type CharData = { strokes: string[]; medians: number[][][] };

export type CaseKind =
  | "clean" // follows the median closely: must pass
  | "sloppy" // wobbly and a little off-size, like a fast finger: should pass
  | "reversed" // right path, wrong direction: must fail
  | "wrong-order" // draws the next stroke instead of this one: must fail
  | "shifted" // right shape in the wrong place: must fail
  | "scribble"; // unrelated zig-zag: must fail

export const SHOULD_PASS: Record<CaseKind, boolean> = {
  clean: true,
  sloppy: true,
  reversed: false,
  "wrong-order": false,
  shifted: false,
  scribble: false,
};

// Small seeded PRNG so every run draws the same traces.
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r: () => number) {
  const u = Math.max(r(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

export function pathLength(pts: Pt[]) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return d;
}

// Evenly resample a polyline to n points.
export function resample(pts: Pt[], n: number): Pt[] {
  if (pts.length < 2) return Array.from({ length: n }, () => ({ ...pts[0] }));
  const total = pathLength(pts);
  if (total === 0) return Array.from({ length: n }, () => ({ ...pts[0] }));
  const out: Pt[] = [{ ...pts[0] }];
  const step = total / (n - 1);
  let acc = 0;
  let i = 1;
  let prev = pts[0];
  while (out.length < n - 1 && i < pts.length) {
    const cur = pts[i];
    const seg = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    if (acc + seg >= step && seg > 0) {
      const t = (step - acc) / seg;
      const p = { x: prev.x + t * (cur.x - prev.x), y: prev.y + t * (cur.y - prev.y) };
      out.push(p);
      prev = p;
      acc = 0;
    } else {
      acc += seg;
      prev = cur;
      i++;
    }
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  return out;
}

export const toPts = (m: number[][]): Pt[] => m.map(([x, y]) => ({ x, y }));

function centroid(pts: Pt[]): Pt {
  return { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
}

/** The attempt to draw for `strokeNum` under a given case. */
export function makeAttempt(data: CharData, strokeNum: number, kind: CaseKind, seed: number): Pt[] | null {
  const r = rng(seed);
  const base = resample(toPts(data.medians[strokeNum]), 24);
  switch (kind) {
    case "clean":
      return base.map((p) => ({ x: p.x + gauss(r) * 8, y: p.y + gauss(r) * 8 }));
    case "sloppy": {
      const c = centroid(base);
      const k = 0.88 + r() * 0.24;
      const dx = (r() - 0.5) * 60;
      const dy = (r() - 0.5) * 60;
      return base.map((p) => ({
        x: c.x + (p.x - c.x) * k + dx + gauss(r) * 22,
        y: c.y + (p.y - c.y) * k + dy + gauss(r) * 22,
      }));
    }
    case "reversed":
      return [...base].reverse();
    case "wrong-order": {
      const next = data.medians[strokeNum + 1];
      return next ? resample(toPts(next), 24) : null;
    }
    case "shifted": {
      // Push the stroke 350 units toward the far side of the box.
      const c = centroid(base);
      const sx = c.x < 512 ? 350 : -350;
      const sy = c.y < 388 ? 350 : -350;
      return base.map((p) => ({ x: p.x + sx, y: p.y + sy }));
    }
    case "scribble": {
      const pts: Pt[] = [];
      const x0 = 150 + r() * 700;
      const y0 = 0 + r() * 700;
      for (let i = 0; i < 24; i++) pts.push({ x: x0 + (i % 2 ? 180 : 0) + gauss(r) * 10, y: y0 - i * 12 });
      return pts;
    }
  }
}

export type StrokeOutcome = {
  char: string;
  stroke: number;
  kind: CaseKind;
  expected: boolean;
  accepted: boolean;
};

export type Summary = {
  total: number;
  falseRejectRate: number; // good traces the scorer failed
  falseAcceptRate: number; // bad traces the scorer passed
  byKind: Record<string, { n: number; accepted: number; rate: number }>;
  worst: { char: string; kind: CaseKind; stroke: number }[];
};

export function summarize(outcomes: StrokeOutcome[]): Summary {
  const byKind: Summary["byKind"] = {};
  for (const o of outcomes) {
    const k = (byKind[o.kind] ??= { n: 0, accepted: 0, rate: 0 });
    k.n++;
    if (o.accepted) k.accepted++;
  }
  for (const k of Object.values(byKind)) k.rate = k.n ? k.accepted / k.n : 0;
  const good = outcomes.filter((o) => o.expected);
  const bad = outcomes.filter((o) => !o.expected);
  const rate = (xs: StrokeOutcome[], f: (o: StrokeOutcome) => boolean) => (xs.length ? xs.filter(f).length / xs.length : 0);
  return {
    total: outcomes.length,
    falseRejectRate: rate(good, (o) => !o.accepted),
    falseAcceptRate: rate(bad, (o) => o.accepted),
    byKind,
    worst: outcomes.filter((o) => o.accepted !== o.expected).map(({ char, kind, stroke }) => ({ char, kind, stroke })),
  };
}
