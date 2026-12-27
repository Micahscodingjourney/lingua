#!/usr/bin/env node
// Builds data/words/common.tsv: everyday Japanese words with a reading and one
// short English meaning, used to gloss subtitles when nothing better is at hand.
//
// Usage: scripts/db/fetch-sources.sh && node scripts/words/build-words.mjs
// Input:  .data/jmdict-eng-common.json  (scriptin/jmdict-simplified, CC BY-SA 4.0)
// Output: data/words/common.tsv, one "spelling <tab> reading <tab> kind <tab> meaning" per line.
//         Kinds: v verb, a い-adjective, n noun or な-adjective, d adverb, x anything else.

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const DATA = process.env.LINGUA_DATA_DIR ?? path.join(ROOT, ".data");
const jmdict = JSON.parse(fs.readFileSync(path.join(DATA, "jmdict-eng-common.json"), "utf8"));

const MAX_MEANING = 24;
/** Senses a learner should not be shown first. */
const RARE = new Set(["arch", "obs", "rare", "dated", "hist", "vulg", "derog", "X"]);

const toHiragana = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

function kindOf(pos) {
  if (pos.some((p) => /^v[0-9kstnzur]/.test(p) && !["vs", "vi", "vt"].includes(p))) return "v";
  if (pos.some((p) => p.startsWith("adj-i"))) return "a";
  if (pos.some((p) => p === "n" || p === "pn" || p === "adj-na" || p === "adj-no" || p.startsWith("n-"))) return "n";
  if (pos.some((p) => p.startsWith("adv"))) return "d";
  return "x";
}

/**
 * What a word most often means when people talk. The dictionary lists the
 * oldest or most formal sense first for some very common words. Keyed by
 * spelling, or spelling/reading where only one reading means this.
 */
const SPOKEN = {
  出る: "to come out", 着く: "to arrive", 休む: "to rest", 泊まる: "to stay", 頼む: "to ask for", あげる: "to give",
  見える: "to be visible", 頑張る: "to do one's best", 喜ぶ: "to be happy", つける: "to put on", 付ける: "to put on",
  焼く: "to grill", 煮る: "to simmer", 習う: "to learn", 降りる: "to get off", 覚える: "to remember", 続ける: "to keep going",
  楽しい: "fun", 凄い: "amazing", すごい: "amazing", 美味しい: "delicious", おいしい: "delicious", うまい: "delicious", 旨い: "delicious",
  甘い: "sweet", 早い: "early", 優しい: "kind", やばい: "crazy", 欲しい: "want", ほしい: "want", 広い: "wide",
  好き: "like", 大好き: "love", 嫌い: "dislike", 上手: "good at it", "下手/へた": "bad at it", 大丈夫: "okay", 大変: "tough", 残念: "too bad",
  本当: "really", 本当に: "really", マジ: "seriously", まじ: "seriously", 無理: "impossible", 最高: "the best", 一番: "the most", 結構: "quite", かなり: "quite",
  駅: "station", 肉: "meat", 話: "story", 色: "color", 家: "home", 皆さん: "everyone", みなさん: "everyone", 彼女: "she", 電話: "phone", 写真: "photo", ご飯: "rice",
  ずっと: "the whole time", すぐ: "right away", ちゃんと: "properly", 実は: "actually", 全然: "not at all", ただ: "just", やっぱり: "after all", やはり: "after all", 特に: "especially",
  さようなら: "goodbye", お願い: "please", 失礼: "excuse me", 感じ: "feeling", 言葉: "word", 言う: "to say",
};
/** Said all the time, but not in the dictionary's list of common words in this form. */
const EXTRA = [
  ["すごく", "すごく", "d", "really"],
  ["凄く", "すごく", "d", "really"],
  ["ごめんなさい", "ごめんなさい", "x", "I'm sorry"],
  ["お水", "おみず", "n", "water"],
  ["お酒", "おさけ", "n", "alcohol"],
  ["なので", "なので", "x", "so"],
  ["ヤバい", "やばい", "a", "crazy"],
  ["めっちゃ", "めっちゃ", "d", "super"],
  ["ほんとう", "ほんとう", "n", "really"],
  ["ほんとに", "ほんとに", "d", "really"],
  ["とりあえず", "とりあえず", "d", "for now"],
];

/** "(public) park" → "park", "to live on (e.g. a salary)" → "to live on". */
function plain(gloss) {
  let s = gloss;
  for (let before = ""; before !== s; ) {
    before = s;
    s = s.replace(/\s*\([^()]*\)\s*/g, " ");
  }
  return s.replace(/\s+/g, " ").trim();
}

/** The first meaning that fits on the tape. */
function meaningOf(entry) {
  const senses = entry.sense.filter((s) => !s.misc.some((m) => RARE.has(m)));
  for (const sense of senses.length ? senses : entry.sense) {
    const options = sense.gloss.filter((g) => g.lang === "eng").map((g) => plain(g.text)).filter(Boolean);
    const fits = options.find((o) => o.length <= MAX_MEANING);
    if (fits) return { meaning: fits, kind: kindOf(sense.partOfSpeech) };
  }
  return null;
}

const rows = new Map();
const add = (spelling, reading, kind, meaning) => {
  const key = `${spelling}\t${reading}\t${kind}`;
  if (!rows.has(key)) rows.set(key, `${key}\t${SPOKEN[`${spelling}/${reading}`] ?? SPOKEN[spelling] ?? meaning}`);
};
for (const row of EXTRA) add(...row);
/** Kana spelling → every word that sounds like it, to find the ones that can only mean one thing. */
const bySound = new Map();

for (const entry of jmdict.words) {
  const found = meaningOf(entry);
  if (!found) continue;
  const { meaning, kind } = found;
  const kana = entry.kana.filter((k) => k.common);
  const first = (kana[0] ?? entry.kana[0]).text;
  const spellings = entry.kanji.filter((k) => !k.tags.includes("sK") && !k.tags.includes("rK"));
  for (const k of spellings) {
    const readings = (kana.length ? kana : entry.kana.slice(0, 1)).filter((r) => r.appliesToKanji.includes("*") || r.appliesToKanji.includes(k.text));
    for (const r of readings) add(k.text, toHiragana(r.text), kind, meaning);
  }
  const usuallyKana = !spellings.length || entry.sense[0].misc.includes("uk");
  for (const r of kana.length ? kana : entry.kana.slice(0, 1)) {
    if (usuallyKana) add(r.text, toHiragana(r.text), kind, meaning);
    else {
      const key = `${r.text}\t${kind}`;
      bySound.set(key, [...(bySound.get(key) ?? []), { spelling: r.text, reading: toHiragana(first), kind, meaning }]);
    }
  }
}
for (const words of bySound.values()) if (words.length === 1) add(words[0].spelling, words[0].reading, words[0].kind, words[0].meaning);

const out = path.join(ROOT, "data", "words", "common.tsv");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, [...rows.values()].sort().join("\n") + "\n");
console.log(`${rows.size} rows from ${jmdict.words.length} entries (JMdict ${jmdict.dictDate}) -> ${path.relative(ROOT, out)}`);
