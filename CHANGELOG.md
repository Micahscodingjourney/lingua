# Changelog

All notable changes to Lingua are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- A film's line is always seen whole, on the smallest phone too: the line before it gives way first, then the letters get smaller. After an answer, what the line means stands beside the cheer. When the next line comes, the one before glides up instead of blinking.
- The end of a film counts a word as said only when it was said out loud. Words picked from the list have their own mark.
- Subtitles that hold up with real captions: speech without a single pause is cut where words start, two lines in the same second become one, and 食べませんでした is one word, "didn't eat". Meanings from Claude have a daily limit of their own, and a try that was turned away doesn't count.
- What you do in a film is never lost and never counted twice: without a connection it waits on the device, and two devices add up. The place, the words and their XP are saved together.
- Films hold still while you read a panel or use another app, and go on when you're back. The microphone never opens while a line plays, and closes when you'd rather pick.
- Before Google's Gemini listens to a video, Lingua asks once whether the learner is 18 or older, as Google's terms require. Pasting a transcript works at any age.
- When something stops a film, the screen says what it is and puts what helps first: another try, signing in, or bringing the transcript.
- Browser tests that play a film from link to credits, answering out loud, with stand-ins for YouTube and the microphone.
- Share a video from the YouTube app straight to Lingua on Android, once Lingua is on the home screen. Lingua's own icon in the browser tab, too.
- Keep a word from a film as a phrase card, with its line and a link back to that moment. Films, in turn, ask for the words on your cards.
- Correct a subtitle that was heard wrong, from the word panel or the script. It stays corrected.
- Films teach the most used words first, leave out the English on words your level already covers, and say on the ticket how hard a film is.
- Films answer the moment they hear the word, ask for the whole line when one short word is hard to catch, and switch to picking from four words when a phone's microphone goes quiet.
- Three short scenes for a first visit (the park, the konbini, the train to the sea), played as a paper puppet theatre with recorded voices. Voices from VOICEVOX Nemo, put together with the sounds by `scripts/scenes/build-audio.mjs`.
- Watch in Japanese, from the Immerse tab: paste a YouTube link, get a ticket, and find the films you started. A bookmark sends a video over from YouTube on a computer.
- A small night cinema for those videos. English is taped over new words and comes off as they come back, and the film stops at a blank until you say the word: ink fills one square per beat of what it hears. There is also a word panel, the script so far, slower repeats, and credits with the words you met and said.
- Subtitles for public Japanese videos on YouTube: Google's Gemini listens 45 seconds at a time, Claude says what each word means in its line, and both are kept so the next viewer doesn't wait. Films, places and words are saved per learner, with a limit on new listening per day.
- Japanese lines split into words on the server, each with its reading and a dictionary meaning, and `POST /api/speech/kana`, so an answer the microphone wrote in kanji can still be checked by sound.
- Groundwork for watching Japanese videos (`lib/lingua/watch`): reads YouTube links and transcripts (pasted from YouTube, .srt or .vtt), and decides line by line which new word is shown in English, which one comes back without it, and which one the learner says.
- Phrase cards on Immerse and Home: a shelf of twelve decks from everyday to rare, a page for each, and what's due today. The word of the day now changes daily and can be heard. Deleting an account also clears its cards from the phone.
- A short conversation for each deck: あ says a line, you say yours. The other person's English stays under tape until you lift it, and the whole talk plays back at the end.
- Karuta by ear: a daruma reads a phrase and you take its card, before it finishes if you can. Cards that start alike share the mat, the sound that decides it is marked in gold, and some phrases aren't there at all. Learning and review rounds are built around it.
- Meet a phrase in an English scene and guess what it means, then say it from memory. Kana ink in as they're heard. There are hints, tiles for when you can't talk, and when the microphone can't help you judge for yourself.
- Phrases drawn as karuta cards: the rarer the phrase, the more gold in the paper. In running text they come with furigana, the meaning of each word, the melody of the voice as a line, and romaji when you ask for it.
- Speech checking understands numbers written as digits (もう1回 and もう一回 both count), answers as soon as it has heard the whole phrase, and works around an iOS 27 bug that leaves the microphone deaf after the first try.
- Phrase progress that works offline: a listening and a speaking schedule per phrase, kept on the phone and synced across devices with `POST /api/phrases/sync`, plus saving phrases from elsewhere as cards.
- Recordings of all 144 phrases (a woman and a man each) and every conversation line, with the time of each kana and the pitch pattern. Made with VOICEVOX Nemo by `scripts/phrases/record.py`.
- Phrase decks (`lib/phrases`): 12 decks of 12 phrases that go from everyday to rare, each with a scene, a word-by-word meaning, a note on when people say it, and a short conversation that uses the deck's phrases.
- Immerse tab and page: the home for hearing, saying and reading real Japanese. It takes the Trace tab's place in the bottom bar; free writing is still on Home, and the Learn tab stays lit while you write.
- Shared speech code (`lib/speech`): plays Japanese from a recording or the device's own voice, listens through the browser's speech recognition, and checks what was heard beat by beat, by sound rather than spelling (下さい and ください both count). Microphone and speech permission texts for the iOS app, and a speaking section in the privacy policy.
- The hemp-leaf background now pulses: a soft wave of extra boldness sweeps from the bottom-left corner to the top-right every 9 seconds (off with Reduce Motion).
- Bottom bar: a highlight slides to the tapped tab while あ throws い toward it and a daruma catches it (skipped under reduced motion).
- Bouncing mascot on the dashboard: two kana friends, あ lifts い overhead, winds up, throws it into a spinning arc and catches it (still when reduced motion is on).
- News reader (Reading → Read today's news): Lingua's own articles at the hardest level you can read, furigana only on kanji you haven't learned, words you can read underlined, tap a word for its reading and meaning, plus sources (参考) and corrections.
- Admin article drafting: Claude extracts a fact sheet from pasted reports, writes beginner, intermediate and advanced versions from the facts only, and approval is blocked while a version is too close to a source.
- Articles schema for easy-Japanese news written by Lingua: tiered versions, character counts, a reading feed that picks the hardest version a learner can read at 95% coverage, and a copied-text check against sources.
- Sign quiz levels on screen: Focus (zoomed in), In context (wider view) and Find it (whole photo, tap the word).
- Sign quiz photos glide in to the highlighted word and dim the rest, with a Whole photo / Zoom in toggle; mock izakaya menu photo.
- Share a photo screen (camera or file, what it is, where, photo terms) and a public Photos in Lingua page with credits and an English/Japanese removal request link.
- Community photo uploads (`POST /api/signs/upload`): upload terms with a version, server-side EXIF and GPS stripping, size checks, 20 pending per learner.
- `npm run signs:import-commons`: queues Wikimedia Commons photos (CC0, public domain, CC BY, CC BY-SA only) for tagging and review, with licence, author, title and source.
- Photo tagging uses Google Vision OCR for tight per-character outlines when GOOGLE_VISION_API_KEY is set; Claude groups the characters into words and falls back to its own boxes.
- Per-learner sign item levels (focus, context, find it) derived from answer history; the feed and answer check use them.
- Real-world media in the sign feed: photo kinds (menu, packaging, notice, board), Shops and Notices categories, word outlines and per-character boxes, and source titles for credits.
- Background accent is a little stronger: the asanoha pattern reaches further down the screen.
- Subtle background accent across the web app: washi paper grain, a faint green wash and an asanoha (hemp leaf) pattern.
- Public privacy policy (/privacy) and support (/support) pages, needed for the App Store listing.
- Account page with sign out and permanent account deletion (App Store guideline 5.1.1(v)).
- `docs/ios.md`: step-by-step guide to deploy, build, TestFlight and submit the iOS app.
- iOS app: Taptic Engine haptics while tracing (tick, success, mistake) and an optional daily practice reminder.
- iOS app sign-in: Sign in with Apple and Google in the system sign-in sheet (native plugin in `ios/App/App/LinguaAuthPlugin.swift`).
- iOS app shell (Capacitor 9) that loads the live site, with an offline screen, app icon, splash and safe-area padding.
- Sign in with Google (Supabase OAuth) replaces email and password sign-in.
- Combo kana (きゃ, ファ) and multi-character sign words are traced one square at a time and scored as one.
- Stroke data for dakuten and handakuten kana, っ, ッ, ー and ヴ.
- Signed-in e2e via a stub Supabase API, and a touch tracing spec for あ (#33).
- Sign-tagging eval: text, box, reading and category scores for the vision pipeline (#32).
- Stroke scorer eval: seeded good and bad traces graded by Hanzi Writer and the server scorer (#31).
- Unit checks that stroke data matches the seed's stroke counts (#30).
- Japan in the Wild sign quiz with meaning, reading and find-it questions.
- Review session alternating blind writing and reading, with suggested FSRS ratings.
- Five-step lesson loop: see, watch, trace, write blind, read.
- Learning path screen with stages, modules, unlock rule and checkpoints.
- TraceCard: stroke-checked writing on a genkō grid with watch, trace and blind modes, brush ink, hints and haptics; youyin stroke data for 124 characters.
- Forest green design tokens, Noto Serif JP for characters, recolored bottom nav.
- Contributing guide, PR template, CI workflow and this changelog (#3).
- Vitest unit test harness, SM-2 tests, and a unit test step in CI (#4).
- Playwright e2e on Pixel 7 and desktop, with auth-gate and phone layout specs (#9).
- Supabase schema for modules, characters, words, profiles, FSRS review cards and attempts (#5).
- Sign photo tables, the get_sign_feed RPC, row level security and a private signs Storage bucket (#6).
- Seed for all kana (22 modules) and 2,211 N5-N1 kanji with KANJIDIC2 readings and JMdict example words (#7).
- Database tests for RLS, the sign feed and seed shape, plus supabase/README.md (#8).
- Server-side trace scoring with a geometric fallback scorer (#10).
- Spaced repetition with separate write and read FSRS cards per character (#11).
- Module and tier unlocks at 80% learned, XP table and time-zone-aware streaks (#12).
- Lesson, review and progress API routes with structured JSON logging (#13).
- Japan in the Wild sign feed and server-side answer checking (#14).
- Sign photo tagging with Claude vision and an admin approval step (#15).
- Kana choices for sign reading questions; finger-sized find-it tap padding.

### Changed
- The privacy policy covers films: when the microphone opens, what goes to Google and Anthropic, and what Lingua keeps. The API, database and App Store guides cover them too.
- Browser tests in CI run against a production build, so no page reloads in the middle of a test.
- iOS app loads the live site at https://lingua-xi-rust.vercel.app by default.
- README is redone in the app's look: an animated banner where あ writes itself and the mascots play catch, Playwright-captured GIFs of tracing and the tab throw, phone screenshots, and kana-numbered sections. Social preview image in `docs/readme/`.
- Dashboard and free-writing picker use the forest and paper look throughout (no more purple v1 cards or emoji): an Up next card with one Continue lesson button, a Reviews due row, a level bar, a word of the day with furigana, and Practice links, all easing in on load.
- Learners can no longer insert sign rows or Storage objects directly; uploads go through the upload route.
- Learning path points at what to do next: the next module is outlined with a Continue button, learned modules and finished stages get a check, locked rows sit back on solid paper, and rows ease in on load.
- Free tracing practice now checks every stroke instead of self-grading.
- App copy, metadata and README now describe a Japanese-only reading and writing app (#2).
- Lesson, review and sign quiz screens: top bar turns translucent only once you scroll, a step counter sits next to the progress bar, answer cards rise in and show a check on the right answer, and each session ends on a stamp-style finish screen with one clear next step. Full-screen flows no longer leave extra scroll space at the bottom.

### Removed
- The v1 vocabulary screens and their SM-2 schedule. `/dashboard/vocab` now leads to Phrase cards.
- Speaking and listening modules, ElevenLabs TTS route, and Pronounce buttons (#2).

### Fixed
- Builds no longer fail when Google Fonts can't be reached: DM Sans, DM Serif Display and Noto Serif JP are self-hosted from @fontsource.
- Sign-in callback only follows same-site `next` paths, so a crafted link can't send you to another site after signing in.
- Photo sharing on Vercel: photos over 4 MB are scaled to 3000 px and re-encoded in the browser before upload, so phone photos no longer hit Vercel's 4.5 MB request limit.
- The dev server can be opened from a phone on the same Wi-Fi; buttons such as Sign in no longer do nothing there.
- Trace mode is more forgiving than blind writing (leniency 1.3 vs 1.2), cutting false rejects on good traces from 3.2% to 0.8%.
- Demo data uses seed-format character and module ids.
- Looped hiragana (あ, の, ぬ and 12 more) can be written as one stroke, matching schoolbook stroke counts.
- Backend rejects traces whose stroke count doesn't match the character, reversed short strokes, and pick-one reading guesses rated Easy.
- Streaks survive a time zone moving back a day; empty modules no longer block a stage.
- XP and streaks are written atomically, sign XP is granted once per item per day, and sign approval is one transaction.
- Sign tagging ignores punctuation that NFKC turns into ASCII (～, ㈱, ①).
- Films fit low, wide windows, like most laptops: the video on the left, the words and the microphone on the right. The line and its blanks used to be cut off there. After pasting a transcript the button to go on is in view, and a video that YouTube has taken down gets a message that fits.

## [0.1.0] - 2026-12-04

### Added
- Subtle background accent across the web app: washi paper grain, a faint green wash and an asanoha (hemp leaf) pattern.
- v1: reading, listening, speaking, vocab flashcards, kana and kanji tracing, kana assessment, Supabase auth, SM-2 scheduling.
