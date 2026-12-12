# Stroke data

Hanzi Writer JSON for every character the app can trace, one file per character,
named by Unicode code point in lowercase hex (`あ` → `3042.json`), so URLs stay ASCII.

- Source: [hanzi-writer-data-youyin](https://github.com/MadLadSquad/hanzi-writer-data-youyin) (MIT, see `LICENSE`), `data/<char>.json`.
- Its Japanese kanji and kana come from [AnimCJK](https://github.com/parsimonhi/animCJK) (Arphic Public License / LGPL). Credit both on the in-app credits screen and keep these files separate from app code.
- Looped hiragana (あ お す な ぬ ね の は ほ ま み む め よ る, plus ず ば ぱ ぼ ぽ ょ ぁ ぉ) come split into extra pieces upstream, so a learner writing the loop in one movement would fail. `scripts/merge-split-kana.mjs` merges the pieces back to the schoolbook stroke count from [KanjiVG](https://kanjivg.tagaini.net) and replaces their medians with KanjiVG centerlines. Those 23 files carry a `source` field and are derived from KanjiVG, so they are **CC BY-SA 3.0** (credit Ulrich Apel and KanjiVG contributors). Re-run the script after adding new kana.

To add characters:

```bash
c=日; curl -sfo "public/stroke-data/$(node -p "'$c'.codePointAt(0).toString(16)").json" \
  "https://raw.githubusercontent.com/MadLadSquad/hanzi-writer-data-youyin/master/data/$c.json"
```
