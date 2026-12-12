// Sign-tagging eval: runs the Claude vision tagging pipeline on hand-labeled
// sign photos and scores text, word boxes, readings and category.
//
//   npm run eval:signs                 # real run, needs ANTHROPIC_API_KEY and photos
//   npm run eval:signs -- --mock       # offline: perturbs the labels, checks the harness
//   npm run eval:signs -- --only station-01,konbini-03
//
// Labels: evals/signs/dataset/labels.jsonl (one JSON object per line, see README).
// Photos: evals/signs/dataset/photos/ or SIGNS_PHOTO_DIR.
// Writes evals/signs/results/<timestamp>.json; exits 1 when a gate fails.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { summarizeEval, type Label, type Prediction } from "./metrics.mts";

export const GATES = {
  maxMeanCer: 0.1,
  minWordRecall: 0.8,
  minWordPrecision: 0.7,
  minBoxHitRate: 0.7,
  minReadingAccuracy: 0.9,
  minCategoryAccuracy: 0.8,
};

const here = import.meta.dirname;
const args = process.argv.slice(2);
const mock = args.includes("--mock");
const only = (() => {
  const i = args.indexOf("--only");
  return i >= 0 ? new Set(args[i + 1].split(",")) : null;
})();
const labelFile = process.env.SIGNS_LABELS || path.join(here, "dataset", mock ? "labels.example.jsonl" : "labels.jsonl");
const photoDir = process.env.SIGNS_PHOTO_DIR || path.join(here, "dataset", "photos");

if (!existsSync(labelFile)) {
  console.error(`No labels at ${path.relative(process.cwd(), labelFile)}. See evals/signs/README.md, or run with --mock.`);
  process.exit(2);
}
const labels: Label[] = readFileSync(labelFile, "utf8")
  .split("\n")
  .filter((l) => l.trim() && !l.startsWith("//"))
  .map((l) => JSON.parse(l))
  .filter((l: Label) => !only || only.has(l.id));

const mediaType = (f: string) =>
  (({ ".png": "image/png", ".webp": "image/webp" }) as Record<string, "image/png" | "image/webp">)[path.extname(f).toLowerCase()] ?? "image/jpeg";

// Deterministic stand-in for the model: drops one word, nudges boxes, flips one reading.
function mockPredict(l: Label, i: number): Prediction {
  return {
    full_text: l.full_text,
    category: l.category,
    words: l.words
      .filter((_, j) => !(i === 0 && j === l.words.length - 1 && l.words.length > 1))
      .map((w, j) => ({
        ...w,
        reading: i === 1 && j === 0 ? w.reading + "ー" : w.reading,
        bbox: { ...w.bbox, x: w.bbox.x + Math.round(w.bbox.w * 0.1) },
      })),
  };
}

async function realPredict(l: Label): Promise<Prediction & { model?: string }> {
  // Path held in a variable so this file type-checks before the pipeline lands.
  const pipeline = "../../lib/server/tagging.ts";
  const { suggestTags } = (await import(pipeline)) as {
    suggestTags: (img: { base64: string; mediaType: string; width: number; height: number }) => Promise<Prediction & { model?: string }>;
  };
  const file = path.join(photoDir, l.file);
  const base64 = readFileSync(file).toString("base64");
  return suggestTags({ base64, mediaType: mediaType(file), width: l.width, height: l.height });
}

const preds: Prediction[] = [];
const errors: { id: string; error: string }[] = [];
const CONCURRENCY = Number(process.env.SIGNS_CONCURRENCY || 3);
for (let i = 0; i < labels.length; i += CONCURRENCY) {
  const batch = labels.slice(i, i + CONCURRENCY);
  const out = await Promise.all(
    batch.map(async (l, k) => {
      try {
        return mock ? mockPredict(l, i + k) : await realPredict(l);
      } catch (e) {
        errors.push({ id: l.id, error: String(e) });
        return { full_text: "", category: "", words: [] };
      }
    }),
  );
  preds.push(...out);
  if (!mock) console.log(`  tagged ${Math.min(i + CONCURRENCY, labels.length)}/${labels.length}`);
}

const { summary, perPhoto } = summarizeEval(labels, preds);
const checks: [string, boolean, string][] = [
  ["mean CER", summary.meanCer <= GATES.maxMeanCer, `${summary.meanCer.toFixed(3)} (max ${GATES.maxMeanCer})`],
  ["word recall", summary.wordRecall >= GATES.minWordRecall, `${pct(summary.wordRecall)} (min ${pct(GATES.minWordRecall)})`],
  ["word precision", summary.wordPrecision >= GATES.minWordPrecision, `${pct(summary.wordPrecision)} (min ${pct(GATES.minWordPrecision)})`],
  ["box hit (IoU>=0.5)", summary.boxHitRate >= GATES.minBoxHitRate, `${pct(summary.boxHitRate)} (min ${pct(GATES.minBoxHitRate)})`],
  ["reading accuracy", summary.readingAccuracy >= GATES.minReadingAccuracy, `${pct(summary.readingAccuracy)} (min ${pct(GATES.minReadingAccuracy)})`],
  ["category accuracy", summary.categoryAccuracy >= GATES.minCategoryAccuracy, `${pct(summary.categoryAccuracy)} (min ${pct(GATES.minCategoryAccuracy)})`],
];
function pct(x: number) {
  return `${(x * 100).toFixed(1)}%`;
}

const ranAt = new Date().toISOString();
const outDir = path.join(here, "results");
mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `${ranAt.replace(/[:.]/g, "-")}${mock ? "-mock" : ""}.json`);
writeFileSync(outFile, JSON.stringify({ ranAt, mock, labelFile: path.relative(here, labelFile), gates: GATES, summary, errors, perPhoto }, null, 2));

console.log(`\nSign-tagging eval${mock ? " (mock)" : ""}: ${summary.photos} photos, mean IoU ${summary.meanIou.toFixed(2)}\n`);
for (const [name, ok, detail] of checks) console.log(`  ${ok ? "PASS" : "FAIL"}  ${name.padEnd(20)} ${detail}`);
const worst = [...perPhoto].sort((a, b) => a.wordRecall - b.wordRecall || b.cer - a.cer).slice(0, 5);
console.log("\nWorst photos:");
for (const p of worst)
  console.log(`  ${p.id}: recall ${pct(p.wordRecall)}, CER ${p.cer.toFixed(2)}${p.missed.length ? `, missed ${p.missed.join(" ")}` : ""}${p.wrongReadings.length ? `, readings ${p.wrongReadings.map((r) => `${r.text} ${r.got}≠${r.expected}`).join(", ")}` : ""}`);
if (errors.length) console.log(`\n${errors.length} errors:`, errors.slice(0, 5));
console.log(`\nFull results: ${path.relative(process.cwd(), outFile)}`);
process.exit(checks.every((c) => c[1]) && !errors.length ? 0 : 1);
