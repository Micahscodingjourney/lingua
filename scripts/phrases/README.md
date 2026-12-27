# Recording the phrase decks

Every phrase in `lib/phrases/decks` has two recordings (a woman and a man), and every line of a conversation has one.
They live in `public/audio/phrases/v1`, and `lib/phrases/recordings.json` says when each kana is spoken and where the
pitch drops. The app uses that to light the kana in time with the voice and to draw the pitch line.

You only need this after changing a phrase, a reading or a conversation. `npm test` fails when a line has no recording
or its timings no longer fit its reading.

## Set up once

You need Python 3.10+ and `ffmpeg`. Put these in one folder, here called `~/voices`:

| What | From |
| --- | --- |
| `voicevox_core` 0.17 wheel (`pip install` it, with `numpy`) | [VOICEVOX/voicevox_core](https://github.com/VOICEVOX/voicevox_core/releases) |
| `onnxruntime/lib/libvoicevox_onnxruntime.so.*` | [VOICEVOX/onnxruntime-builder](https://github.com/VOICEVOX/onnxruntime-builder/releases) |
| `n0.vvm` (the Nemo voices) | [VOICEVOX/voicevox_vvm](https://github.com/VOICEVOX/voicevox_vvm/releases) |
| `dict/open_jtalk_dic_utf_8-1.11` | [Open JTalk](https://open-jtalk.sourceforge.net) |

## Record

```sh
node scripts/phrases/lines.mts > lines.json
python scripts/phrases/record.py lines.json --core ~/voices --check                  # compare readings only
python scripts/phrases/record.py lines.json --core ~/voices --only sumimasen onegai  # just these
python scripts/phrases/record.py lines.json --core ~/voices                          # everything, about 3 minutes
```

The engine sometimes picks the wrong reading (何ですか as *nani desu ka*) or puts the pitch drop in the wrong place.
The script stops when what it's about to say differs from the kana in the deck. Fix a line by adding it to `FIXES` at
the top of `record.py`, in the engine's own notation, and check the pitch in an accent dictionary first.

Phones keep these files for a year. If a recording that has already shipped changes, raise `VERSION` in `record.py`
and the folder name in `lib/phrases/recordings.ts`.

The recordings are credited to VOICEVOX Nemo. Terms: [`public/audio/phrases/LICENSE.md`](../../public/audio/phrases/LICENSE.md).
