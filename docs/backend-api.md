# Backend API (Lingua v2)

Route handlers under `app/api/`, logic as pure functions in `lib/server/`.
All routes need a signed-in Supabase session (cookie) and return JSON.
Errors are `{ "error": "<code>" }` with a matching HTTP status; invalid bodies return 400 with zod `issues`.

## Environment

| Variable | Used by |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | all routes (user client, RLS applies) |
| `SUPABASE_SERVICE_ROLE_KEY` | XP, streak and attempt writes; admin tagging. Server only. |
| `ANTHROPIC_API_KEY` | `POST /api/admin/signs/:id/suggest` |
| `GOOGLE_VISION_API_KEY` | Optional. `POST /api/admin/signs/:id/suggest` runs Vision OCR first for tight per-character outlines (Cloud Vision API enabled, key restricted to it). Without it, Claude's boxes are used. Server only. |
| `LOG_LEVEL` | `debug`, `info` (default), `warn`, `error` |

## Learning

| Route | Body / query | Returns |
|---|---|---|
| `POST /api/lessons/complete` | `{ characterId, trace: number[], blind: number[], read: { correct, responseMs? } }` (arrays are mistakes per stroke) | trace and blind scores, next due dates, XP |
| `GET /api/reviews/due?limit=50` | | `{ totalDue, items: [{ characterId, skill: "write"\|"read", due, state, character }] }`, alternating skills |
| `POST /api/reviews/grade` | `{ characterId, skill: "write", mistakesPerStroke }` or `{ characterId, skill: "read", correct, responseMs? }` | `{ score, rating, nextDue, skillLearned, xp }` |
| `GET /api/progress` | | XP, streak, modules with `unlocked` / `learnedRatio` / `isCheckpoint`, stage ratios, `signQuizUnlocked` |

The server always computes scores and FSRS ratings; clients send only raw results.

## Japan in the Wild

| Route | Body / query | Returns |
|---|---|---|
| `GET /api/signs/feed?category=&limit=20` | | `{ items: SignFeedItem[] }`, 403 `sign_quiz_locked` before katakana is 80% learned |
| `POST /api/signs/answer` | `{ signItemId, value? , tap?: { x, y } }` (tap in original image pixels; level 3 items are always find-it, so send `tap`) | `{ correct, word, bbox, xp, level }` |
| `POST /api/signs/upload` | multipart: `photo` (JPEG/PNG/WebP, 10 MB), `category`, `kind?`, `location?`, `accept_terms` (= `UPLOAD_TERMS_VERSION`) | 201 `{ id, status: "pending" }`; 400 `terms_not_accepted`, 413, 415, 422 `photo_too_small` / `not_an_image`, 429 `too_many_pending_uploads` (20). Re-encoded without EXIF/GPS, at most 3000 px. |

## Phrase cards

| Route | Body / query | Returns |
|---|---|---|
| `POST /api/phrases/sync` | `{ answers?: { id, phraseId, skill: "hear"\|"say", correct, helped, early?, at }[] (200), saves?: SavedPhrase[] (50), removes?: string[] (50) }`. `id` is a uuid made on the phone, `at` is in milliseconds. | `{ cards, saved, xp }`: every card and saved phrase the learner has. 409 `already_recorded` if the same batch arrives twice at once. |

The phone works out schedules itself with the same code (`lib/phrases/schedule.ts`) and keeps working offline; this route
is how phones catch up with each other. Each answer counts once, by its id. Phrase ids that aren't in the decks or among
the learner's saved phrases are skipped.

## News (Lingua's own easy-Japanese articles)

| Route | Body / query | Returns |
|---|---|---|
| `GET /api/articles?limit=20` | | `{ items: [{ article_id, slug, topic, published_on, tier, title, coverage, assisted, sources, correction }] }`: per article the hardest tier at 95% coverage, else the easiest with `assisted: true` |
| `GET /api/articles/:id?tier=` | `tier?` beginner, intermediate or advanced | `{ id, slug, topic, publishedOn, sources, correction, tier, tiers: [{ tier, coverage }], coverage, assisted, title, tokens }`; tokens are `{ text, furigana?, reading?, meaning?, known }` (furigana only on words with an unlearned kanji); 404 `article_not_found` |

## Admin (profiles.is_admin)

| Route | Body | Returns |
|---|---|---|
| `POST /api/admin/signs/:id/suggest` | | Claude's suggestion (text, category, face/plate flag, words with reading, meaning, bbox, distractors, `character_ids`, `missing`, `box_source`, and from OCR `quad` + `char_boxes`) |
| `POST /api/admin/signs/:id/approve` | category, license, author, `contains_faces_or_plates`, `items[]`, `force?` | `{ ok, items }`, 409 for faces/plates or unknown glyphs |
| `POST /api/admin/articles/draft` | `{ sources: [{ outlet, title, url, text }] }` (1-5 reports; text used once, not stored) | 201 `{ id, slug, facts, versions, copyCheck }`; article saved `pending` |
| `POST /api/admin/articles/:id/approve` | `{ versions?, sourceTexts? (required with edits), correction? }` | `{ ok, copyCheck }`; 409 `too_close_to_source` if any version shares over 10% of its text with a source |

## Rules (in `lib/server/`)

- Score = strokes right first try / total. 100 clean, 70+ pass, else repeat (`scoring.ts`).
- FSRS ratings: write clean = Good, pass or hinted = Hard, repeat = Again; read wrong = Again, typed right in under 3 s = Easy, else Good. Pick-one answers cap at Good (`srs.ts`).
- Learned = write and read cards both in Review with `scheduled_days >= 7`; same rule as the `learned_characters` view.
- Unlocks: next module at 80% of the previous; first module of a stage also needs 80% of the previous stage; sign quiz at 80% of katakana; placement tier opens earlier stages (`progress.ts`).
- Streaks count days in `profiles.timezone`; daily bonus is `min(streak, 10) * 2` XP. A time zone moving back a day counts as the same day. Empty modules never block the next one. XP and streaks are written atomically by the `award_xp()` RPC.
- Anti-farming: lesson step XP only the first time; review XP only for due cards; sign XP once per item per 24 h (`sign_answers`); sign write items earn none.
- Sign approval runs in one `approve_sign()` transaction.
- Sign item levels (`sign_item_level()`, mirrored by `levelFromHistory`): 1 focus, 2 context, 3 find it. Two right in a row move up, a miss moves down one. Derived from `sign_answers`, so nothing extra is stored. Feed items carry `level`; at level 3 `questionType` is `find` and choices are empty.
- Traces must report one non-negative integer per stroke in `characters.stroke_count` (400 `stroke_count_mismatch`). Counts are schoolbook (KanjiVG). Combos such as きゃ count both glyphs (4 + 3 = 7), so send the mistakes for each glyph concatenated in writing order.
- Sign boxes and find-it taps are in source-image pixels. Find-it pads by the larger of 10% of the box or 4% of the photo's short side. Reading items carry 4 kana choices.

## Logs

One JSON line per event: `lesson_complete`, `review_graded`, `sign_answered`, `streak_day`, `tagging_suggested`, `tagging_failed`, `ocr_failed`, `sign_approved`, `article_drafted`, `article_approved`, `photo_uploaded`, `http_rejected`, `invalid_body`, `unhandled_error`.
