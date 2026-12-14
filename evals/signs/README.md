# Sign-tagging eval

Measures how well the Claude vision tagging pipeline (`suggestTags` in
`lib/server/tagging.ts`) reads real Japanese signs, against photos labeled by
hand. Run it whenever the prompt, the model or the image handling changes, and
compare it with the last run.

```bash
npm run eval:signs -- --mock          # offline harness check, no API key or photos
npm run eval:signs                    # real run: needs ANTHROPIC_API_KEY and photos
npm run eval:signs -- --only station-01,konbini-03
```

The mock run perturbs the example labels on purpose (it drops a word, shifts
boxes and breaks one reading), so it fails the reading gate. That's how you can
see a failure report without spending API calls.

## What is scored

| Metric | How | Gate |
| --- | --- | --- |
| Text accuracy | Character error rate of `full_text`, ignoring line breaks and full/half width | mean CER ≤ 0.10 |
| Word recall | Labeled words found (same text, overlapping box) | ≥ 80% |
| Word precision | Predicted words that match a label (extras count against it) | ≥ 70% |
| Box accuracy | Matched words with IoU ≥ 0.5 | ≥ 70% |
| Reading accuracy | Matched words whose reading is right, compared in hiragana | ≥ 90% |
| Category | `grocery`, `trains`, `restaurants`, `streets` or `health` | ≥ 80% |

Word metrics are pooled over every word, so a busy menu counts more than a
one-word sign. Meanings are saved in the results but not scored yet: they need
a grader model or a human pass, since "exit" and "way out" are both right.

The gates are a first guess. Tune them after the first real run on 50 photos.

## Building the dataset

Aim for **50 photos to start**, about 10 per category, with some hard ones:
glare, angles, vertical text, handwritten menus, mixed kana and kanji.

1. Put photos in `evals/signs/dataset/photos/`. They're git-ignored, so keep
   the master copies in the Supabase `signs` bucket or a shared drive, and set
   `SIGNS_PHOTO_DIR` if they live elsewhere. Same rules as the app: no faces
   and no license plates.
2. Add one line per photo to `evals/signs/dataset/labels.jsonl`, in the format
   of `labels.example.jsonl`:
   - `id`: a short unique name, such as `station-07`
   - `file`: the file name in the photos folder
   - `width`, `height`: the original pixel size (after EXIF rotation)
   - `category`: one of the five above
   - `full_text`: every legible Japanese line on the sign, top to bottom
   - `words`: every learner-useful word, each with `text` as written,
     `reading` in hiragana, a short English `meaning`, and a tight `bbox`
     `{x, y, w, h}` in original pixels with the origin at top left. Skip
     prices, phone numbers and decorative Latin text, the same as the tagging
     prompt.
3. The quickest way to label: run the admin suggest step on the photo, fix
   the suggestion by hand, and save the fixed version as the label. Don't just
   accept the suggestion as it is, or the eval grades the model against itself.

Keep 10 photos as a held-out set that is never used while tuning the prompt,
so the score stays honest.

## Reading results

Each run writes `evals/signs/results/<timestamp>.json` (git-ignored) with the
summary, the gates and per-photo detail: missed words, extra words and wrong
readings. The console shows the five worst photos.
