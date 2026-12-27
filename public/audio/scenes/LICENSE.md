# Scene recordings

Each file in this folder is one of Lingua's short scenes: the recorded lines, the pauses and the sounds of the stage.

**The voices** were made with **VOICEVOX Nemo**.

- Voices: VOICEVOX Nemo, neutral adult voices, made with [VOICEVOX](https://voicevox.hiroshiba.jp).
- Terms: <https://voicevox.hiroshiba.jp/nemo/term/> (Japanese). They stay with the recordings wherever these go.
- Commercial and non-commercial use is allowed with the credit "VOICEVOX Nemo".
- Not allowed: leaving out or falsifying the credit, using the recordings to train or build machine learning models,
  breaking the law, or harming anyone's reputation with them.

**The sounds** (steps, birds, the train and so on) are Lingua's own, calculated in `scripts/scenes/sounds.mjs`.
**The scripts** are Lingua's own too, in `lib/lingua/watch/scenes/scripts.ts`.

Lingua shows the credit when a scene ends, at the foot of the Watch page and in the README.

To put the tracks together again: `node scripts/scenes/build-audio.mjs <folder with the recordings>`.
