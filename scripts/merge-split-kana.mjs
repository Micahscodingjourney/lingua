#!/usr/bin/env node
/**
 * Merge kana whose stroke data is split into more pieces than real strokes.
 *
 * youyin (via AnimCJK) cuts looped kana such as あ, の and ぬ into extra
 * pieces for its clip-path animation, and some piece medians sit outside the
 * glyph box. Hanzi Writer then expects 4 strokes for あ, and a learner who
 * writes the loop in one movement (as taught) fails stroke 3.
 *
 * For each character whose piece count differs from KanjiVG's schoolbook
 * stroke count, this script:
 *   1. fits KanjiVG's 109×109 centerlines onto the youyin glyph by bounding box,
 *   2. assigns each youyin piece to the nearest KanjiVG stroke,
 *   3. joins those pieces' outlines into one stroke (keeps youyin's brush look),
 *   4. replaces the medians with the fitted KanjiVG centerline (used for
 *      stroke matching and the reveal animation).
 *
 * Output files are derived from KanjiVG (CC BY-SA 3.0) and keep that license;
 * see public/stroke-data/README.md.
 *
 * Usage: node scripts/merge-split-kana.mjs [chars...]   (default: all mismatches)
 *        add --dry-run to report without writing.
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = "public/stroke-data";
const KVG = "https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji";
const MEDIAN_POINTS = 24;
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const only = args.filter((a) => !a.startsWith("--")).join("");

const hex = (ch) => ch.codePointAt(0).toString(16);

/* ---------- minimal SVG path sampler (M, L, C, S, H, V, Z; abs + rel) ---------- */
function samplePath(d, perSegment = 12) {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const pts = [];
  let i = 0, cmd = "", x = 0, y = 0, lastC = null;
  const num = () => parseFloat(tokens[i++]);
  const cubic = (x1, y1, x2, y2, x3, y3) => {
    for (let k = 1; k <= perSegment; k++) {
      const t = k / perSegment, u = 1 - t;
      pts.push([
        u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
        u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
      ]);
    }
    lastC = [x2, y2];
    x = x3;
    y = y3;
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case "M": x = ox + num(); y = oy + num(); pts.push([x, y]); cmd = rel ? "l" : "L"; lastC = null; break;
      case "L": x = ox + num(); y = oy + num(); pts.push([x, y]); lastC = null; break;
      case "H": x = (rel ? x : 0) + num(); pts.push([x, y]); lastC = null; break;
      case "V": y = (rel ? y : 0) + num(); pts.push([x, y]); lastC = null; break;
      case "C": { const a = [ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num()]; cubic(...a); break; }
      case "S": {
        const [rx, ry] = lastC ? [2 * x - lastC[0], 2 * y - lastC[1]] : [x, y];
        const a = [ox + num(), oy + num(), ox + num(), oy + num()];
        cubic(rx, ry, ...a);
        break;
      }
      case "Z": lastC = null; break;
      default: throw new Error(`Unsupported path command ${cmd}`);
    }
  }
  return pts;
}

const outlinePoints = (d) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number).reduce((acc, v, k, arr) => (k % 2 ? acc : [...acc, [v, arr[k + 1]]]), []);

function resample(pts, n) {
  const seg = [0];
  for (let k = 1; k < pts.length; k++) seg.push(seg[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const total = seg.at(-1);
  const out = [];
  for (let j = 0; j < n; j++) {
    const target = (total * j) / (n - 1);
    let k = seg.findIndex((s) => s >= target);
    if (k === -1) k = pts.length - 1;
    if (k === 0) k = 1;
    const t = (target - seg[k - 1]) / (seg[k] - seg[k - 1] || 1);
    out.push([Math.round(pts[k - 1][0] + t * (pts[k][0] - pts[k - 1][0])), Math.round(pts[k - 1][1] + t * (pts[k][1] - pts[k - 1][1]))]);
  }
  return out;
}

const bbox = (pts) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

function distToPolyline([px, py], line) {
  let best = Infinity;
  for (let k = 1; k < line.length; k++) {
    const [ax, ay] = line[k - 1], [bx, by] = line[k];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
  }
  return best;
}

async function kanjiVgStrokes(ch) {
  const id = hex(ch).padStart(5, "0");
  const res = await fetch(`${KVG}/${id}.svg`);
  if (!res.ok) throw new Error(`KanjiVG ${id}: ${res.status}`);
  const svg = await res.text();
  return [...svg.matchAll(/<path[^>]*id="kvg:[0-9a-f]+-s(\d+)"[^>]*\sd="([^"]+)"/g)]
    .sort((a, b) => Number(a[1]) - Number(b[1]))
    .map((m) => samplePath(m[2]));
}

async function fix(ch) {
  const file = join(DIR, `${hex(ch)}.json`);
  const data = JSON.parse(readFileSync(file, "utf8"));
  const kvg = await kanjiVgStrokes(ch);
  if (kvg.length === data.strokes.length) return null;
  if (kvg.length > data.strokes.length) throw new Error(`${ch}: fewer pieces (${data.strokes.length}) than strokes (${kvg.length})`);

  // 1. Fit KanjiVG (y down, 109 box) onto the youyin outline bbox (y up).
  const pieces = data.strokes.map(outlinePoints);
  const [yx0, yy0, yx1, yy1] = bbox(pieces.flat());
  const [kx0, ky0, kx1, ky1] = bbox(kvg.flat());
  const pad = 3.5; // ≈ half a brush width in KanjiVG units: centerlines sit inside the outline
  const sx = (yx1 - yx0) / (kx1 - kx0 + 2 * pad), sy = (yy1 - yy0) / (ky1 - ky0 + 2 * pad);
  const map = ([x, y]) => [yx0 + (x - kx0 + pad) * sx, yy1 - (y - ky0 + pad) * sy];
  const lines = kvg.map((s) => s.map(map));

  // 2. Assign pieces to strokes.
  const owner = pieces.map((pts) => {
    const scores = lines.map((line) => pts.reduce((sum, p) => sum + distToPolyline(p, line), 0) / pts.length);
    return scores.indexOf(Math.min(...scores));
  });
  for (let s = 0; s < lines.length; s++) if (!owner.includes(s)) throw new Error(`${ch}: stroke ${s + 1} got no piece (owners ${owner})`);
  for (let k = 1; k < owner.length; k++) if (owner[k] < owner[k - 1]) throw new Error(`${ch}: pieces out of order (owners ${owner})`);

  // 3–4. Merge outlines, replace medians.
  const merged = {
    strokes: lines.map((_, s) => data.strokes.filter((_, p) => owner[p] === s).join(" ")),
    medians: lines.map((line) => resample(line, MEDIAN_POINTS)),
    source: "outlines: hanzi-writer-data-youyin (pieces merged); medians: KanjiVG (CC BY-SA 3.0)",
  };
  if (!dryRun) writeFileSync(file, JSON.stringify(merged));
  return `${ch} ${data.strokes.length} pieces → ${lines.length} strokes (owners ${owner.map((o) => o + 1).join(",")})`;
}

const chars = only
  ? Array.from(only)
  : readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => String.fromCodePoint(parseInt(f, 16)));
let failed = 0;
for (const ch of chars) {
  try {
    const msg = await fix(ch);
    if (msg) console.log(msg);
  } catch (e) {
    failed++;
    console.error(`skip ${ch}: ${e.message}`);
  }
}
process.exitCode = failed ? 1 : 0;
