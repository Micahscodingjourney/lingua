#!/usr/bin/env python3
"""Record the phrase decks with VOICEVOX Nemo.

    node scripts/phrases/lines.mts > lines.json
    python scripts/phrases/record.py lines.json --core <dir> [--only sumimasen] [--check]

Writes public/audio/phrases/v1/*.mp3 and lib/phrases/recordings.json, which
holds when each kana is spoken and where the pitch drops. --check stops after
comparing readings, without recording.

Other scripts of lines work too: [{id, who, text, said}], one voice per `who`:

    python scripts/phrases/record.py scenes.json --core <dir> --out <dir> --voices a=10003 b=10004

<dir> holds the files the VOICEVOX downloader fetches: onnxruntime/lib/*.so,
dict/open_jtalk_dic_utf_8-1.11 and n0.vvm. Needs voicevox_core 0.17, numpy
and ffmpeg. See scripts/phrases/README.md.

If the text of a phrase changes, its recording must be made again. If a file
that has shipped changes, raise VERSION: phones keep these files for a year.
"""
import argparse
import json
import re
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VERSION = "v1"
OUT = ROOT / "public/audio/phrases" / VERSION
INDEX = ROOT / "lib/phrases/recordings.json"
RATE = 24000

# Nemo's neutral adult voices. Hearing many people say a phrase teaches the
# ear more than hearing one person say it often, so the decks rotate them.
FEMALE = [10005, 10007, 10004, 10003, 10008, 10006]
MALE = [10001, 10000, 10002]

# Left alone, some voices talk half again as fast as others. These bring them
# all to about 150 ms a beat: unhurried, but still how people really talk.
SPEED = {10005: 0.93, 10007: 1.15, 10003: 1.04, 10008: 0.94, 10001: 0.8, 10000: 0.9, 10002: 0.9}

# Who you talk to in each deck's conversation: a woman (f) or a man (m).
# You get a voice of the other kind, so it's always clear who is speaking.
OTHER = {
    "first-words": "f", "at-the-counter": "m", "finding-your-way": "f", "making-friends": "f",
    "keeping-it-going": "m", "daily-rhythm": "f", "among-friends": "m", "sound-words": "f",
    "no-word-for-it": "f", "idioms": "m", "four-characters": "m", "old-wisdom": "f",
}  # fmt: skip

# Corrections to what the engine guesses, in its own notation: ' marks where
# the pitch drops, / splits accent phrases, _ whispers the vowel. Checked
# against the kanjium accent data and, for polite and joined-up forms, the
# usual rules (flat noun + です drops on で, 〜ている keeps the verb's accent).
FIXES = [
    # Readings
    ("ナ'ニデ_スカ", "ナ'ンデ_スカ"),
    ("ニッポ'ンワ", "ニホ'ンワ"),
    ("_フクロ'/ハイリマ'_スカ", "_フクロ'ワ/イリマ'_スカ"),
    ("シラヌ'ガ/フ'ツ", "シラヌ'ガ/ホトケ'"),
    ("キュウガ'/バ'/マワレ'", "イソガ'バ/マワレ'"),
    ("カエルダッタ'ネ", "カワズダ'ッタネ"),
    ("カエル'", "カワズ'"),
    ("チ'/カタマル'", "ジ'/カタマル'"),
    ("ワラウ'/モ'ンニワ/_フク'/ク'ル", "ワラウ'/カ'ドニワ/_フク'/キタ'ル"),
    # Pitch
    ("オヤスミナサイ'", "オヤスミナサ'イ"),
    ("オカエリナサイ'", "オカエリナサ'イ"),
    ("ソオデ_ス'", "ソ'オデ_ス"),
    ("オ'ミズオ", "オミズオ'"),
    ("オカイケエオ'ネガイ/", "オカイケエ'/オネガイ'/"),
    ("ナン'メエサマデ_スカ", "ナ'ンメエサマデ_スカ"),
    ("モ'オ/イッ'カイ", "モオイッカ'イ"),
    ("モ'オ/イチ'マイ", "モオイチ'マイ"),
    ("マガ'ッテ", "マガッテ'"),
    ("オナ'マエワ", "オナマエワ'"),
    ("マ'ダ/マ'ダデ_ス", "マ'ダマダデ_ス"),
    ("ライン'/ヤッテ'ル", "ラ'イン/ヤッテル'"),
    ("ユキ'デ_ス", "ユ'キデ_ス"),
    ("ソオナ'/ン'ダ", "ソ'オナンダ"),
    ("ヤ'ッタ", "ヤッタ'"),
    ("ホントオダヨ'", "ホントオダ'ヨ"),
    ("イッテ'/キマ'_ス", "イッテキマ'_ス"),
    ("イッテ'/ラッシャ'イ", "イッテラッシャ'イ"),
    ("オ_ツカレサマデ_ス'", "オ_ツカレサマデ'_ス"),
    ("_シツ'レエ/シマ'_ス", "_シツ'レエシマ_ス"),
    ("オ'ジャマ/シマ'_ス", "オジャマシマ'_ス"),
    ("オダ'イジニ", "オダイジニ'"),
    ("オ'/カワリワ'", "オカ'ワリワ"),
    ("ナ'ニ/_シテ'ル", "ナ'ニシテル"),
    ("ナイショダヨ'", "ナイショダ'ヨ"),
    ("マ'ア、イッ'カ", "マ'ア、イ'ッカ"),
    ("ナ'ニモ、", "ナニモ'、"),
    ("タベニ'/", "タ'ベニ/"),
    ("オゴルヨ'", "オゴル'ヨ"),
    ("フッテ'ル", "フ'ッテル"),
    ("モ'フモフダネ", "モフモフダ'ネ"),
    ("サ'_クサクダネ", "サ_クサクダ'ネ"),
    ("ペラペラダネ'", "ペラペラダ'ネ"),
    ("イライラ'", "イ'ライラ"),
    ("グッス'リ/ネ'タ", "グッス'リ/ネタ'"),
    ("シ'イント/_シテ'ル", "シイント'/_シテル'"),
    ("ネテ'ル", "ネテル'"),
    ("ショオガナイ'", "ショオガナ'イ"),
    ("ショオガナイネ'", "ショオガナ'イネ"),
    ("クチ'/サビシ'イ", "クチサビシ'イ"),
    ("ステルネ'", "ステル'ネ"),
    ("ツンドクダヨ'", "ツンドクダ'ヨ"),
    ("イッ'カイモ/ヨンデ'ナイ", "イッカ'イモ/ヨ'ンデナイ"),
    ("ネコジタナ'/ン'デ_ス", "ネコジタナ'ンデ_ス"),
    ("ナガ'ソオ", "ナガソ'オ"),
    ("バイト'ダイ", "バイトダイ'"),
    ("ナ'イ/ン'ダ", "ナ'インダ"),
    ("ジュウニント'イロ", "ジュ'ウニン/ト'イロ"),
    ("イチゴイチ'エ", "イチ'ゴ/イチ'エ"),
    ("シンチョオナ'/ン'ダヨ", "シンチョオナ'ンダヨ"),
    ("ユウジュウフダンダネ'", "ユウジュウフダンダ'ネ"),
    ("ナナコロビヤ'オキ", "ナナコ'ロビ/ヤ'オキ"),
    ("オベント'オ/タベ'ヨオ", "オベントオ'/タベヨ'オ"),
    ("ダンゴダネ'", "ダンゴダ'ネ"),
    # From the video starter scenes
    ("ヤ'ッテ", "ヤッテ'"),
    ("タカ'クナゲテ", "タカ'ク/ナ'ゲテ"),
    ("オチ'テ", "オ'チテ"),
    ("オキ'テ", "オ'キテ"),
    ("ウエダヨ'", "ウエダ'ヨ"),
    ("ワラッテ'ルヨ", "ワラッテル'ヨ"),
    ("コ'ヨオネ", "コヨ'オネ"),
    ("イッチャ'/ン'", "イ'ッチャン"),
    ("ア'ッチャ/ン'ノ", "ア'ッチャンノ"),
    ("ツギ'ノ/", "ツギノ'/"),
]

VOWELS = {
    "ア": "アカサタナハマヤラワガザダバパャァヮ", "イ": "イキシチニヒミリギジヂビピィ",
    "ウ": "ウクスツヌフムユルグズヅブプュゥヴ", "エ": "エケセテネヘメレゲゼデベペェ",
    "オ": "オコソトノホモヨロヲゴゾドボポョォ",
}  # fmt: skip
SMALL = "ャュョァィゥェォヮ"


def katakana(s):
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in s)


def morae(kana):
    """Split into beats: キョウ -> キョ, ウ. The same rule as splitMora in lib/speech/kana.ts."""
    out = []
    for c in re.sub(r"[、。？！\s]", "", katakana(kana)):
        if out and c in SMALL:
            out[-1] += c
        else:
            out.append(c)
    return out


def sounds(beats):
    """Fold long vowels and same-sounding kana, so オウ, オオ and オー compare equal."""
    out = []
    for b in beats:
        prev = next((v for v, row in VOWELS.items() if out and out[-1][-1] in row), None)
        if b == "ー":
            b = prev or b
        elif (b, prev) == ("ウ", "オ"):
            b = "オ"
        elif (b, prev) == ("イ", "エ"):
            b = "エ"
        out.append({"ヲ": "オ", "ヂ": "ジ", "ヅ": "ズ"}.get(b, b))
    return out


def fix(kana):
    for wrong, right in FIXES:
        kana = kana.replace(wrong, right)
    return kana


def synthesizer(core, threads):
    from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

    core = Path(core)
    lib = next((core / "onnxruntime/lib").glob("libvoicevox_onnxruntime*"))
    ort = Onnxruntime.load_once(filename=str(lib))
    s = Synthesizer(ort, OpenJtalk(str(core / "dict/open_jtalk_dic_utf_8-1.11")), acceleration_mode="CPU", cpu_num_threads=threads)
    with VoiceModelFile.open(str(core / "n0.vvm")) as m:
        s.load_voice_model(m)
    return s


def voices(lines):
    """Which voices say each line: phrases get a woman and a man, a conversation line gets one."""
    cast, phrase, deck_no = {}, 0, {}
    for line in lines:
        n = deck_no.setdefault(line["deck"], len(deck_no))
        if line["who"] == "phrase":
            cast[line["id"]] = {"f": FEMALE[phrase % len(FEMALE)], "m": MALE[phrase % len(MALE)]}
            phrase += 1
        else:
            woman = (line["who"] == "them") == (OTHER[line["deck"]] == "f")
            cast[line["id"]] = {"f": FEMALE[n % len(FEMALE)]} if woman else {"m": MALE[n % len(MALE)]}
    return cast


def level(wav):
    """Bring every clip to the same loudness, without clipping."""
    import numpy as np

    x = np.frombuffer(wav[44:], dtype=np.int16).astype(np.float32) / 32768
    loud = np.abs(x) > 0.02
    rms = float(np.sqrt(np.mean(x[loud] ** 2))) if loud.any() else 1.0
    x *= min(0.13 / rms, 0.89 / float(np.abs(x).max() or 1))
    return (x * 32767).astype(np.int16).tobytes()


def record(job):
    core, lines, cast, out_dir, (lead, tail) = job
    s = synthesizer(core, 1)
    out = {}
    for line in lines:
        kana = fix(s.create_audio_query(line["text"], 10005).kana)
        entry = {}
        for key, voice in cast[line["id"]].items():
            q = s.create_audio_query_from_kana(kana, voice)
            speed = q.speed_scale = SPEED.get(voice, 1)
            q.pre_phoneme_length, q.post_phoneme_length = lead * speed, tail * speed
            pcm = level(s.synthesis(q, voice))
            t, starts = q.pre_phoneme_length, []
            for p in q.accent_phrases:
                for m in p.moras:
                    starts.append(round(t / speed * 1000))
                    t += (m.consonant_length or 0) + m.vowel_length
                if rest := p.pause_mora:
                    # voicevox_core 0.17.2 hands this one back as a plain dict.
                    t += rest["vowel_length"] if isinstance(rest, dict) else rest.vowel_length
            name = f"{line['id']}.{key}.mp3" if key else f"{line['id']}.mp3"
            subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "56k", "-map_metadata", "-1", str(out_dir / name)],
                input=pcm, check=True,
            )  # fmt: skip
            entry[key or "take"] = {"voice": voice, "ms": round(len(pcm) / 2 / RATE * 1000), "at": starts}
        # Pitch: beats in each accent phrase and the beat it drops after. Equal means it never drops.
        out[line["id"]] = {"pitch": [[len(p.moras), p.accent] for p in q.accent_phrases], **entry}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("lines")
    ap.add_argument("--core", required=True)
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--jobs", type=int, default=4)
    ap.add_argument("--out", type=Path, help="with --voices: folder for the mp3s and recordings.json")
    ap.add_argument("--voices", nargs="*", metavar="who=id")
    ap.add_argument("--quiet", nargs=2, type=float, default=(0.06, 0.14), metavar=("BEFORE", "AFTER"), help="seconds of silence around each clip")
    a = ap.parse_args()

    lines = json.loads(Path(a.lines).read_text(encoding="utf-8"))
    out_dir, index = OUT, INDEX
    if a.voices:
        by_who = dict(v.split("=") for v in a.voices)
        cast = {x["id"]: {"": int(by_who[x["who"]])} for x in lines}
        out_dir, index = a.out, a.out / "recordings.json"
    else:
        cast = voices(lines)
    if a.only:
        lines = [x for x in lines if x["id"] in a.only or x.get("deck") in a.only]

    s = synthesizer(a.core, a.jobs)
    wrong = []
    for line in lines:
        guess = s.create_audio_query(line["text"], 10005).kana
        kana = fix(guess)
        if a.check:
            print(("* " if kana != guess else "  ") + f"{line['id']}\t{line['text']}\t{kana}")
        if sounds(morae(re.sub(r"['/_]", "", kana))) != sounds(morae(line["said"])):
            wrong.append(f"{line['id']}: the deck says {line['said']}, the voice says {kana}")
    if wrong:
        sys.exit("Fix these readings first:\n" + "\n".join(wrong))
    print(f"{len(lines)} readings agree with the decks")
    if a.check:
        return

    out_dir.mkdir(parents=True, exist_ok=True)
    done = json.loads(index.read_text(encoding="utf-8")) if index.exists() else {}
    shards = [(a.core, lines[i :: a.jobs], cast, out_dir, a.quiet) for i in range(a.jobs) if lines[i :: a.jobs]]
    with ProcessPoolExecutor(a.jobs) as pool:
        for part in pool.map(record, shards):
            done.update(part)
    done = {i: done[i] for i in cast if i in done}
    body = ",\n".join(f"{json.dumps(k)}: {json.dumps(v, separators=(',', ':'))}" for k, v in done.items())
    index.write_text("{\n" + body + "\n}\n", encoding="utf-8")
    keep = {f"{i}.{k}.mp3" if k != "take" else f"{i}.mp3" for i, v in done.items() for k in v if k != "pitch"}
    if not a.voices:  # Phrases that were dropped or renamed leave no files behind.
        for old in out_dir.glob("*.mp3"):
            if old.name not in keep:
                old.unlink()
    print(f"{len(keep)} recordings in {out_dir}")


if __name__ == "__main__":
    main()
