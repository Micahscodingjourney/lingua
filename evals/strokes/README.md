# Stroke scorer eval

Checks that the tracing scorer accepts strokes a learner who knows the
character would draw, and rejects the mistakes the spec says it must catch
(wrong direction, wrong order, wrong place, nonsense).

```bash
npm run eval:strokes                         # every file in public/stroke-data, all scorers
npm run eval:strokes -- --chars シツソン      # a subset
LENIENCY=1 npm run eval:strokes              # one Hanzi Writer leniency only
STROKE_DIR=some/dir npm run eval:strokes     # other stroke data
```

Set `CHROME_PATH` to use an installed Chrome. A full run takes about six
minutes for 123 characters and writes per-stroke results to
`evals/strokes/results/` (git-ignored). It exits non-zero when a gate fails.

Three scorers see the same seeded traces:

- `hanzi-writer@1`: the quiz `TraceCard` runs in Trace mode
- `hanzi-writer@1.1`: the same quiz in Blind mode
- `server-scoreStroke`: the geometric fallback in `lib/server/scoring.ts`

## How it works

For every character, every stroke `k` and every case below, the runner opens a
fresh Hanzi Writer quiz in headless Chrome, draws strokes `0..k-1` exactly on
their medians, then draws the attempt for stroke `k` with mouse events and
records whether the quiz called `onCorrectStroke` or `onMistake`. This is the
same quiz the `TraceCard` uses, so the eval measures what learners get.

| Case | What is drawn | Expected |
| --- | --- | --- |
| clean | median plus 8-unit jitter | pass |
| sloppy | median scaled 0.88 to 1.12, moved up to 30 units, 22-unit wobble | pass |
| reversed | median drawn end to start | fail |
| wrong-order | the next stroke's median | fail |
| shifted | median moved 350 units on both axes | fail |
| scribble | a zig-zag in a random spot | fail |

Units are Hanzi Writer's 1024-unit character box. Traces are seeded, so runs
are reproducible.

## Gates

- False reject rate (clean + sloppy rejected) at most **5%**
- False accept rate (bad cases accepted) at most **15%**

## Baseline (Dec 12, 2026: hanzi-writer 3.7.3, 123 characters, 1,875 attempts per scorer)

| Scorer | False reject | False accept | Wrong |
| --- | --- | --- | --- |
| hanzi-writer@1 (Trace) | 3.2% | 0.0% | clean: た#2 れ#1; sloppy: お#3 た#2 ふ#3 む#3 や#2 よ#1 ら#1 れ#1 ツ#1 ネ#1 ホ#4 月#3 火#1 男#3 目#3 耳#4 足#2 足#5 金#6 |
| hanzi-writer@1.1 (Blind) | 1.5% | 0.0% | sloppy: お#3 た#2 む#3 や#2 よ#1 ら#1 ツ#1 月#3 男#3 金#6 |
| server-scoreStroke | 0.0% | 1.7% | reversed: お#3 ふ#1 ふ#3 や#2 ら#1 ウ#1 ネ#1 月#3 火#1 耳#4 耳#5 足#5 金#6 金#7; scribble: い#2 ハ#2 田#4 足#4 金#5; wrong-order: 男#3 |

What this says:

- **Trace mode is stricter than Blind mode**, which is backwards for a
  learner: tracing over the guide should be the forgiving step. Hanzi Writer
  at leniency 1 even rejects near-perfect traces of た stroke 2 and れ stroke 1.
- **The server scorer accepts short strokes drawn backwards** (the absolute
  endpoint tolerance). The backend has a fix in review that scales the
  tolerance with stroke length; re-run after it merges.

## Next

- Record real traces from a phone (touch) and add them as fixtures next to the
  synthetic cases.

## Stroke data

The eval reads `public/stroke-data/` directly, so it always grades the data
the app ships. Licensing for those files is in `public/stroke-data/README.md`.
