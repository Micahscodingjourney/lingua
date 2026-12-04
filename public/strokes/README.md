# Stroke data

One JSON file per character, named by its Unicode code point in lowercase hex
(`3042.json` is あ). Each file has `strokes` (SVG paths) and `medians`, in the
format Hanzi Writer expects.

Source: [hanzi-writer-data-youyin](https://github.com/MadLadSquad/hanzi-writer-data-youyin)
(commit 55e81e6), which converts [animCJK](https://github.com/parsimonhi/animCJK)
Japanese data. animCJK data is released under the Arphic Public License and the
GNU LGPL; keep this credit and those licenses with the files.

To add characters, copy `data/<char>.json` from that repo and save it here as
`<hex code point>.json`, keeping only `strokes` and `medians`.
