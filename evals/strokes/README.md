# Stroke scorer eval

Checks that the tracing scorer accepts strokes a learner who knows the
character would draw, and rejects the mistakes the spec says it must catch
(wrong direction, wrong order, wrong place, nonsense).

```bash
npm run eval:strokes                         # fixtures below, leniency 1 and 1.1
npm run eval:strokes -- --chars シツソン      # a subset
STROKE_DIR=public/strokes npm run eval:strokes   # every bundled character
LENIENCY=1 npm run eval:strokes              # one leniency only
```

Set `CHROME_PATH` to use an installed Chrome. The run takes about a minute for
the 24 fixture characters and writes full per-stroke results to
`evals/strokes/results/` (git-ignored). It exits non-zero when a gate fails.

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

## Baseline (Dec 12, 2026, hanzi-writer 3.7.3, 24 characters, 852 attempts)

| Leniency | False reject | False accept | Misses |
| --- | --- | --- | --- |
| 1.0 (Trace mode) | 4.0% | 0.0% | sloppy: ね#1 シ#2 ツ#1 ツ#2 ン#1 目#3 |
| 1.1 (Blind mode) | 0.7% | 0.0% | sloppy: ツ#1 |

Short strokes (the dots in シ, ツ and ン) are where a slightly off trace gets
rejected, so Trace mode is stricter than Blind mode, which is backwards for a
learner. Worth trying leniency 1.1 or higher for Trace too.

## Next

- Run the backend scorer (`scoreStroke` in `lib/server/scoring.ts`) on the
  same traces and compare it with Hanzi Writer.
- Record real traces from a phone (touch) and add them as fixtures next to the
  synthetic cases.

## Fixture data

`fixtures/` holds 24 characters copied from `public/strokes/` (hiragana あ い う
か き さ ぬ ね め, katakana カ シ ツ ソ ン ク, kanji 日 木 水 女 田 口 人 川 目).
Source: [hanzi-writer-data-youyin](https://github.com/MadLadSquad/hanzi-writer-data-youyin),
converted from [animCJK](https://github.com/parsimonhi/animCJK) Japanese data,
released under the Arphic Public License and the GNU LGPL. Keep this credit
with the files.
