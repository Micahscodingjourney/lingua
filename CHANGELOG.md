# Changelog

All notable changes to Lingua are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Combo kana (きゃ, ファ) and multi-character sign words are traced one square at a time and scored as one.
- Stroke data for dakuten and handakuten kana, っ, ッ, ー and ヴ.
- Japan in the Wild sign quiz with meaning, reading and find-it questions.
- Review session alternating blind writing and reading, with suggested FSRS ratings.
- Five-step lesson loop: see, watch, trace, write blind, read.
- Learning path screen with stages, modules, unlock rule and checkpoints.
- TraceCard: stroke-checked writing on a genkō grid with watch, trace and blind modes, brush ink, hints and haptics; youyin stroke data for 124 characters.
- Forest green design tokens, Noto Serif JP for characters, recolored bottom nav.
- Contributing guide, PR template, CI workflow and this changelog (#3).
- Vitest unit test harness, SM-2 tests, and a unit test step in CI (#4).
- Playwright e2e on Pixel 7 and desktop, with auth-gate and phone layout specs (#9).

### Changed
- Free tracing practice now checks every stroke instead of self-grading.
- App copy, metadata and README now describe a Japanese-only reading and writing app (#2).

### Removed
- Speaking and listening modules, ElevenLabs TTS route, and Pronounce buttons (#2).

### Fixed
- Trace mode is more forgiving than blind writing (leniency 1.3 vs 1.2), cutting false rejects on good traces from 3.2% to 0.8%.
- Demo data uses seed-format character and module ids.
- Looped hiragana (あ, の, ぬ and 12 more) can be written as one stroke, matching schoolbook stroke counts.

## [0.1.0] - 2026-12-04

### Added
- v1: reading, listening, speaking, vocab flashcards, kana and kanji tracing, kana assessment, Supabase auth, SM-2 scheduling.
