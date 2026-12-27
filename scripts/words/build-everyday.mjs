#!/usr/bin/env node
// Builds data/words/everyday.txt: Japanese dictionary forms from the most used
// down. It decides which words of a video are worth teaching first, and how
// hard a video is.
//
// Usage: scripts/db/fetch-sources.sh && node scripts/words/build-everyday.mjs
// Input:  .data/wordfreq/large_ja.msgpack.gz  (rspeer/wordfreq, CC BY-SA 4.0)
// Output: data/words/everyday.txt, one dictionary form per line.
//
// wordfreq counts words the way they are written: 食べ, 食べる and 食べろ are
// three entries. kuromoji finds the dictionary form of each, and their counts
// are added up. Only words that Lingua can explain (common.tsv) are kept.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import kuromoji from "kuromoji";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const DATA = process.env.LINGUA_DATA_DIR ?? path.join(ROOT, ".data");
/** A learner past this many words doesn't need our help choosing. */
const KEEP = 8000;

/** Just enough of MessagePack for this file: maps, arrays, strings and small numbers. */
function unpack(buf) {
  let at = 0;
  const text = (n) => buf.toString("utf8", at, (at += n));
  const many = (n, one) => Array.from({ length: n }, one);
  const value = () => {
    const b = buf[at++];
    if (b < 0x80) return b;
    if (b < 0x90) return Object.fromEntries(many(b & 15, () => [value(), value()]));
    if (b < 0xa0) return many(b & 15, value);
    if (b < 0xc0) return text(b & 31);
    if (b === 0xd9) return text(buf[at++]);
    if (b === 0xda) return text(buf.readUInt16BE((at += 2) - 2));
    if (b === 0xdc) return many(buf.readUInt16BE((at += 2) - 2), value);
    if (b === 0xdd) return many(buf.readUInt32BE((at += 4) - 4), value);
    throw new Error(`Unexpected byte ${b.toString(16)} at ${at - 1}`);
  };
  return value();
}

// [header, words used 1 in 1, words used 1 in 10^0.01, ...]
const [header, ...steps] = unpack(zlib.gunzipSync(fs.readFileSync(path.join(DATA, "wordfreq", "large_ja.msgpack.gz"))));
if (header.format !== "cB") throw new Error(`Unknown format: ${JSON.stringify(header)}`);

const explained = new Map();
for (const row of fs.readFileSync(path.join(ROOT, "data", "words", "common.tsv"), "utf8").split("\n")) {
  const [spelling, , kind] = row.split("\t");
  if (kind) explained.set(spelling, (explained.get(spelling) ?? "") + kind);
}
/** The kinds of word a piece can be, by kuromoji's part of speech. */
const KINDS = { 動詞: "v", 形容詞: "a", 名詞: "n", 副詞: "d", 感動詞: "x", 接続詞: "x", 連体詞: "x" };

const tokenizer = await new Promise((resolve, reject) =>
  kuromoji.builder({ dicPath: path.join(ROOT, "node_modules", "kuromoji", "dict") }).build((err, t) => (err ? reject(err) : resolve(t))),
);

const uses = new Map();
steps.forEach((words, step) => {
  for (const word of words) {
    const tokens = tokenizer.tokenize(word);
    if (tokens.length !== 1) continue;
    const [{ pos, pos_detail_1: detail, basic_form: basic }] = tokens;
    const form = basic && basic !== "*" ? basic : word;
    const kind = KINDS[pos];
    if (!kind || detail === "非自立" || detail === "接尾" || detail === "数" || !explained.get(form)?.includes(kind)) continue;
    uses.set(form, (uses.get(form) ?? 0) + 10 ** (-step / 100));
  }
});

const ranked = [...uses].sort((a, b) => b[1] - a[1]).slice(0, KEEP);
const out = path.join(ROOT, "data", "words", "everyday.txt");
fs.writeFileSync(out, ranked.map(([w]) => w).join("\n") + "\n");
console.log(`${ranked.length} of ${uses.size} dictionary forms -> ${path.relative(ROOT, out)}`);
