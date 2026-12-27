<p align="center">
  <img src="docs/readme/banner.svg" alt="lingua: learn to write it, then find it in the wild" width="100%" />
</p>

<p align="center">
  <b>書いて覚えて、街で読む。</b><br />
  <sub>Write it to remember it. Read it out on the street.</sub>
</p>

<p align="center">
  <a href="https://github.com/Micahscodingjourney/lingua/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Micahscodingjourney/lingua/ci.yml?branch=main&style=flat-square&label=CI&labelColor=12301f&color=2f6b4f" /></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-1f4d3a?style=flat-square&logo=nextdotjs&logoColor=white&labelColor=12301f" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-1f4d3a?style=flat-square&logo=typescript&logoColor=white&labelColor=12301f" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-1f4d3a?style=flat-square&logo=supabase&logoColor=white&labelColor=12301f" />
  <img alt="iOS" src="https://img.shields.io/badge/iOS-Capacitor-1f4d3a?style=flat-square&logo=apple&logoColor=white&labelColor=12301f" />
  <img alt="Kana and kanji" src="https://img.shields.io/badge/kana%20%2B%20kanji-N5%E2%86%92N1-c8553d?style=flat-square&labelColor=12301f" />
</p>

<br />

## あ　What is lingua?

Most apps teach you to *recognise* Japanese. Lingua teaches you to **write** it, one stroke at a time, and then sends you out to **read** it on real menus, signs and packaging.

Every character goes on the same little journey:

<table align="center">
  <tr>
    <td align="center"><b>見る</b><br /><sub>watch</sub></td>
    <td align="center">→</td>
    <td align="center"><b>なぞる</b><br /><sub>trace</sub></td>
    <td align="center">→</td>
    <td align="center"><b>書く</b><br /><sub>write blind</sub></td>
    <td align="center">→</td>
    <td align="center"><b>読む</b><br /><sub>read</sub></td>
    <td align="center">→</td>
    <td align="center"><b>探す</b><br /><sub>find it in the wild</sub></td>
  </tr>
</table>

Hiragana first, then katakana, then 2,211 kanji from N5 to N1. Each one keeps two spaced repetition cards, one for writing and one for reading, so you can't coast on recognition alone.

<br />

## い　See it move

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/readme/trace.gif" alt="Tracing あ stroke by stroke in Lingua" width="320" /><br />
      <sub><b>Trace every stroke.</b> Order and direction are checked as you write.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/readme/nav-throw.gif" alt="あ throws い across the bottom bar and a daruma catches it" width="320" /><br />
      <sub><b>Meet あ and い.</b> Switch tabs and あ throws い over. A daruma makes the catch.</sub>
    </td>
  </tr>
</table>

<sub>Captured from the real app with Playwright.</sub>

<br />

## う　Inside the app

<p align="center">
  <img src="docs/readme/showcase.jpg" alt="Lingua's learning path, home screen and tracing screen on a phone" width="100%" />
</p>

<table>
  <tr>
    <td width="30%"><b>Stroke-checked writing</b></td>
    <td>A genkō grid with watch, trace and blind modes, brush ink, hints and haptics. Combos like きゃ and multi-character words are written square by square.</td>
  </tr>
  <tr>
    <td width="30%"><b>A path that knows what's next</b></td>
    <td>Stages, modules and checkpoints. A module unlocks once you've learned 80% of the one before it.</td>
  </tr>
  <tr>
    <td width="30%"><b>Reviews that test both ways</b></td>
    <td>FSRS scheduling with separate <i>write</i> and <i>read</i> cards per character, alternating blind writing and reading.</td>
  </tr>
  <tr>
    <td width="30%"><b>Japan in the Wild</b></td>
    <td>A sign quiz built from real photos: <i>Focus</i> zooms in on a word, <i>In context</i> pulls back, <i>Find it</i> asks you to tap the word in the whole photo. Only words you can already read show up.</td>
  </tr>
  <tr>
    <td width="30%"><b>Phrase cards</b></td>
    <td>144 phrases from すみません to proverbs, drawn like karuta cards and heard in two voices. Guess one from a scene, grab its card by ear, then say it from memory to turn it over. The rarer the phrase, the more gold in the paper.</td>
  </tr>
  <tr>
    <td width="30%"><b>Watch in Japanese</b></td>
    <td>Bring a Japanese video from YouTube to a small night cinema. New words come in English, then in Japanese, then the film waits for you to say them. No video in mind? Three short scenes of our own are played as a paper puppet theatre.</td>
  </tr>
  <tr>
    <td width="30%"><b>Easy news</b></td>
    <td>Lingua's own articles at the hardest level you can read, with furigana only on kanji you haven't learned yet.</td>
  </tr>
  <tr>
    <td width="30%"><b>On your iPhone</b></td>
    <td>A Capacitor app with Sign in with Apple and Google, Taptic feedback while you trace, and a daily reminder.</td>
  </tr>
</table>

<br />

## え　Under the hood

| Layer | What we use |
|---|---|
| **App** | [Next.js 16](https://nextjs.org) App Router, React 19, TypeScript, Server Actions |
| **Look and feel** | [Tailwind CSS v4](https://tailwindcss.com), [Framer Motion](https://motion.dev), DM Serif Display, DM Sans and Noto Serif JP on forest green, washi and asanoha |
| **Writing** | [Hanzi Writer](https://hanziwriter.org) with self-hosted youyin stroke data, plus a server-side stroke scorer |
| **Memory** | [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) v6, two cards per character and per phrase |
| **Data** | [Supabase](https://supabase.com) Postgres with row level security, Storage for sign photos, Google sign-in |
| **Videos** | YouTube's own player, subtitles heard by Gemini or pasted, words split by [kuromoji.js](https://github.com/takuyaa/kuromoji.js) and explained by Claude, answers checked by sound |
| **Signs** | Claude vision groups characters into words, with Google Vision OCR for tight outlines when available |
| **iOS** | [Capacitor 9](https://capacitorjs.com) shell with native sign-in, haptics and notifications |
| **Quality** | Vitest, Playwright on Pixel 7 and desktop, database tests, plus stroke and sign evals |

<br />

## お　Run it locally

```bash
git clone https://github.com/Micahscodingjourney/lingua.git
cd lingua
npm ci
```

Create `.env.local` with your [Supabase](https://supabase.com) project keys:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Server only, needed for XP, reviews and sign tagging
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
ANTHROPIC_API_KEY=your-anthropic-key
# Optional: tighter character outlines on sign photos
GOOGLE_VISION_API_KEY=
# Optional: write subtitles by listening to YouTube videos (or paste a transcript)
GEMINI_API_KEY=
```

Set up the database (schema, policies and the full kana and kanji seed) as described in [`supabase/README.md`](supabase/README.md), then:

```bash
npm run dev            # http://localhost:3000
npm test               # unit tests
npm run test:e2e       # Playwright, phone + desktop
npm run eval:strokes   # how fair is the stroke grader?
```

Building the iPhone app? The full guide is in [`docs/ios.md`](docs/ios.md).

<br />

## か　Where we're headed

- [x] **M1** Trace あ, stroke by stroke
- [ ] **M2** All of hiragana, with FSRS reviews
- [ ] **M3** Katakana and N5 kanji
- [ ] **M4** Japan in the Wild sign quiz
- [ ] **M5** N4 to N1 kanji tiers

The details live in [`CHANGELOG.md`](CHANGELOG.md).

<br />

## き　Contributing

Lingua is built in small, reviewed pull requests with [Conventional Commits](https://www.conventionalcommits.org/). Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before you open one: it covers branches, commit scopes, the PR template and the changelog.

<br />

## く　Credits

- Stroke data: [hanzi-writer-data-youyin](https://github.com/MadLadSquad/hanzi-writer-data-youyin) (MIT), with a few looped kana merged using [KanjiVG](https://kanjivg.tagaini.net) medians (CC BY-SA 3.0). See [`public/stroke-data/README.md`](public/stroke-data/README.md).
- Kanji readings and example words: KANJIDIC2 and JMdict from the [EDRDG](https://www.edrdg.org) (CC BY-SA 4.0). See [`supabase/SEED_LICENSE.md`](supabase/SEED_LICENSE.md).
- Word meanings while you watch: JMdict from the [EDRDG](https://www.edrdg.org) (CC BY-SA 4.0). Which words come first: [wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer (data CC BY-SA 4.0). See [`data/words/LICENSE.md`](data/words/LICENSE.md). Words are split with [kuromoji.js](https://github.com/takuyaa/kuromoji.js) (Apache 2.0) and its IPADIC dictionary ([notice](https://github.com/takuyaa/kuromoji.js/blob/master/NOTICE.md)).
- Voices in the short scenes: VOICEVOX Nemo. See [`public/audio/scenes/LICENSE.md`](public/audio/scenes/LICENSE.md).
- Voices in Phrase cards: VOICEVOX Nemo. See [`public/audio/phrases/LICENSE.md`](public/audio/phrases/LICENSE.md).
- Sign photos are credited on the in-app *Photos in Lingua* page.
- あ, い and the daruma are Lingua's own characters.

<br />

<p align="center">
  <sub>あ and い say またね!</sub><br />
  <sub>Made by <a href="https://github.com/Micahscodingjourney">@Micahscodingjourney</a></sub>
</p>
