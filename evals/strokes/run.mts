// Stroke scorer eval: draws synthetic good and bad traces into the real
// Hanzi Writer quiz in headless Chrome and checks which strokes it accepts.
//
//   npm run eval:strokes                      # every bundled character, both scorers
//   npm run eval:strokes -- --chars あカ日      # a subset
//   STROKE_DIR=some/dir npm run eval:strokes  # other stroke data (default public/stroke-data)
//
// Writes evals/strokes/results/<timestamp>.json and exits non-zero when the
// false reject or false accept rate goes over the thresholds below.

import { chromium } from "@playwright/test";
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { makeAttempt, summarize, toPts, SHOULD_PASS, type CaseKind, type CharData, type StrokeOutcome } from "./traces.mts";
import { scoreStroke } from "../../lib/server/scoring.ts";

// Gates. Clean and sloppy traces are what a learner who knows the character
// draws; rejecting them is the failure learners notice most.
const MAX_FALSE_REJECT = 0.05;
const MAX_FALSE_ACCEPT = 0.15;

const root = path.resolve(import.meta.dirname, "../..");
const strokeDir = path.resolve(root, process.env.STROKE_DIR || "public/stroke-data");
const argChars = (() => {
  const i = process.argv.indexOf("--chars");
  return i > 0 ? [...process.argv[i + 1]] : null;
})();
const leniencies = (process.env.LENIENCY || "1,1.1").split(",").map(Number);
const KINDS = Object.keys(SHOULD_PASS) as CaseKind[];

const chars: [string, CharData][] = readdirSync(strokeDir)
  .filter((f) => /^[0-9a-f]+\.json$/.test(f))
  .map((f) => [String.fromCodePoint(parseInt(f, 16)), JSON.parse(readFileSync(path.join(strokeDir, f), "utf8"))] as [string, CharData])
  .filter(([c]) => !argChars || argChars.includes(c));

const SIZE = 300;
const PAD = 20;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
await page.setContent(`<div id="host" style="width:${SIZE}px;height:${SIZE}px"></div>`);
await page.addScriptTag({ path: path.join(root, "node_modules/hanzi-writer/dist/hanzi-writer.min.js") });

type Job = { char: string; data: CharData; leniency: number; stroke: number; prefix: number[][][]; attempt: { x: number; y: number }[] };

// One quiz per job: draw strokes 0..k-1 cleanly, then the attempt for stroke k.
async function runJob(job: Job): Promise<boolean> {
  return page.evaluate(async ({ job, SIZE, PAD }) => {
    const HW = (window as any).HanziWriter;
    const host = document.getElementById("host")!;
    host.innerHTML = "";
    const t = HW.getScalingTransform(SIZE, SIZE, PAD);
    const toScreen = (p: { x: number; y: number }) => ({ x: p.x * t.scale + t.x, y: SIZE - t.y - p.y * t.scale });
    let verdict: boolean | null = null;
    const writer = HW.create(host, job.char, {
      width: SIZE,
      height: SIZE,
      padding: PAD,
      showCharacter: false,
      charDataLoader: (_c: string, ok: (d: unknown) => void) => ok(job.data),
    });
    writer.quiz({
        leniency: job.leniency,
        showHintAfterMisses: false,
        onMistake: (d: any) => d.strokeNum === job.stroke && (verdict = false),
        onCorrectStroke: (d: any) => d.strokeNum === job.stroke && (verdict = true),
        onComplete: () => {},
      });
    const svg = host.querySelector("svg")!;
    const tick = () => new Promise((r) => requestAnimationFrame(() => r(null)));
    async function draw(pts: { x: number; y: number }[]) {
      const rect = svg.getBoundingClientRect();
      const ev = (type: string, p: { x: number; y: number }) =>
        new MouseEvent(type, { clientX: rect.left + p.x, clientY: rect.top + p.y, bubbles: true });
      const s = pts.map(toScreen);
      svg.dispatchEvent(ev("mousedown", s[0]));
      for (const p of s.slice(1)) svg.dispatchEvent(ev("mousemove", p));
      document.dispatchEvent(ev("mouseup", s[s.length - 1]));
      await tick();
      await tick();
    }
    // Wait for the char data to load and the quiz to arm.
    for (let i = 0; i < 50 && !host.querySelector("svg path"); i++) await tick();
    for (const m of job.prefix) await draw(m.map(([x, y]) => ({ x, y })));
    await draw(job.attempt);
    for (let i = 0; i < 30 && verdict === null; i++) await tick();
    writer.cancelQuiz();
    return verdict === true;
  }, { job, SIZE, PAD });
}

// Scorers: Hanzi Writer's quiz (what TraceCard uses) at each leniency, and the
// server-side geometric fallback in lib/server/scoring.ts. Same seeded traces for all.
type Scored = StrokeOutcome & { scorer: string };
const outcomes: Scored[] = [];
const scorers = [...leniencies.map((l) => `hanzi-writer@${l}`), "server-scoreStroke"];
for (const scorer of scorers) {
  let seed = 1;
  for (const [char, data] of chars) {
    for (const kind of KINDS) {
      for (let k = 0; k < data.medians.length; k++) {
        const attempt = makeAttempt(data, k, kind, seed++);
        if (!attempt) continue;
        const accepted = scorer.startsWith("hanzi-writer@")
          ? await runJob({ char, data, leniency: Number(scorer.split("@")[1]), stroke: k, prefix: data.medians.slice(0, k), attempt })
          : scoreStroke(attempt, toPts(data.medians[k])).ok;
        outcomes.push({ char, stroke: k, kind, expected: SHOULD_PASS[kind], accepted, scorer });
      }
    }
  }
}
await browser.close();

const report = {
  ranAt: new Date().toISOString(),
  strokeDir: path.relative(root, strokeDir),
  characters: chars.map(([c]) => c).join(""),
  thresholds: { MAX_FALSE_REJECT, MAX_FALSE_ACCEPT },
  byScorer: Object.fromEntries(scorers.map((sc) => [sc, summarize(outcomes.filter((o) => o.scorer === sc))])),
};
const outDir = path.join(root, "evals/strokes/results");
mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `${report.ranAt.replace(/[:.]/g, "-")}.json`);
writeFileSync(outFile, JSON.stringify({ ...report, outcomes }, null, 2));

let failed = false;
console.log(`Stroke scorer eval: ${chars.length} characters, ${outcomes.length / scorers.length} stroke attempts per scorer\n`);
for (const [l, s] of Object.entries(report.byScorer)) {
  const fr = s.falseRejectRate, fa = s.falseAcceptRate;
  const ok = fr <= MAX_FALSE_REJECT && fa <= MAX_FALSE_ACCEPT;
  failed ||= !ok;
  console.log(`${l}: ${ok ? "PASS" : "FAIL"}  false reject ${(fr * 100).toFixed(1)}%  false accept ${(fa * 100).toFixed(1)}%`);
  for (const [kind, k] of Object.entries(s.byKind))
    console.log(`  ${kind.padEnd(12)} accepted ${String(k.accepted).padStart(3)}/${String(k.n).padEnd(3)} (${(k.rate * 100).toFixed(0)}%)  ${SHOULD_PASS[kind as CaseKind] ? "should pass" : "should fail"}`);
  const misses = s.worst.reduce<Record<string, string[]>>((a, w) => ((a[w.kind] ??= []).push(`${w.char}#${w.stroke + 1}`), a), {});
  for (const [kind, list] of Object.entries(misses)) console.log(`  wrong on ${kind}: ${list.slice(0, 20).join(" ")}${list.length > 20 ? " ..." : ""}`);
  console.log();
}
console.log(`Full results: ${path.relative(root, outFile)}`);
process.exit(failed ? 1 : 0);
