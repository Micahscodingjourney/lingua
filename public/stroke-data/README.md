# Stroke data

Hanzi Writer JSON for every character the app can trace, one file per character,
named by Unicode code point in lowercase hex (`あ` → `3042.json`), so URLs stay ASCII.

- Source: [hanzi-writer-data-youyin](https://github.com/MadLadSquad/hanzi-writer-data-youyin) (MIT, see `LICENSE`), `data/<char>.json`.
- Its Japanese kanji and kana come from [AnimCJK](https://github.com/parsimonhi/animCJK) (Arphic Public License / LGPL). Credit both on the in-app credits screen and keep these files separate from app code.
- Known quirk: some kana are split into more pieces than the schoolbook stroke count (あ and お have 4 pieces, taught as 3). The UI shows the schoolbook count from lesson data and scores against the pieces in the file.

To add characters:

```bash
c=日; curl -sfo "public/stroke-data/$(printf '%x' "'$c").json" \
  "https://raw.githubusercontent.com/MadLadSquad/hanzi-writer-data-youyin/master/data/$c.json"
```
