/**
 * Japanese text into words, with readings.
 *
 * kuromoji splits text into dictionary pieces (食べ・て・い・ます). Learners need
 * whole words (食べています), so the pieces that belong to one word are put back
 * together here, and each word worth learning gets its dictionary form.
 *
 * The dictionary takes about 0.4 s to load, once per server instance.
 */
import path from "node:path";
import kuromoji, { type IpadicFeatures, type Tokenizer } from "kuromoji";
import { toHiragana } from "@/lib/speech/kana";

/** v verb, a い-adjective, n noun or な-adjective, d adverb, x anything else worth learning (greetings, "but"). */
export type WordKind = "v" | "a" | "n" | "d" | "x";

/** What the endings of a verb or adjective add to its meaning. */
export interface WordForm {
  past?: boolean;
  negative?: boolean;
  /** たい */
  want?: boolean;
  /** ている */
  ongoing?: boolean;
  /** ましょう, 食べよう */
  lets?: boolean;
  /** ください, なさい */
  please?: boolean;
}

export interface JapaneseWord {
  text: string;
  /** Hiragana, only when the word is written with kanji. */
  reading?: string;
  /** Dictionary form. Only on words worth learning: not particles, names, numbers or fillers. */
  base?: string;
  /** How the dictionary form sounds, when it isn't the word as written and has kanji. */
  baseReading?: string;
  kind?: WordKind;
  form?: WordForm;
}

const DICTIONARY = path.join(process.cwd(), "node_modules", "kuromoji", "dict");

let loading: Promise<Tokenizer<IpadicFeatures>> | undefined;
function tokenizer(): Promise<Tokenizer<IpadicFeatures>> {
  loading ??= new Promise((resolve, reject) => {
    kuromoji.builder({ dicPath: DICTIONARY }).build((err, t) => {
      if (err) {
        loading = undefined;
        reject(err);
      } else resolve(t);
    });
  });
  return loading;
}

const KANJI = /[\p{Script=Han}々〆ヶ]/u;
const KATAKANA_WORD = /^[ァ-ヺー]{2,}$/;

/** Readings the dictionary gets wrong, or can't know from the pieces alone. */
const READINGS: Record<string, string> = {
  日本: "にほん", 日本人: "にほんじん", 日本語: "にほんご", 明日: "あした", 私: "わたし", 私たち: "わたしたち", 私達: "わたしたち", 一日: "いちにち",
  一人: "ひとり", 二人: "ふたり", 三人: "さんにん", 四人: "よにん", 七人: "しちにん", 何人: "なんにん", 一人一人: "ひとりひとり",
  一本: "いっぽん", 三本: "さんぼん", 六本: "ろっぽん", 八本: "はっぽん", 十本: "じゅっぽん", 何本: "なんぼん",
  一杯: "いっぱい", 三杯: "さんばい", 何杯: "なんばい", 一匹: "いっぴき", 三匹: "さんびき", 何匹: "なんびき",
  一回: "いっかい", 六回: "ろっかい", 十回: "じゅっかい", 一個: "いっこ", 六個: "ろっこ", 八個: "はっこ", 十個: "じゅっこ", 一階: "いっかい", 三階: "さんがい",
  一歳: "いっさい", 八歳: "はっさい", 十歳: "じゅっさい", 二十歳: "はたち", 一週間: "いっしゅうかん", 一分: "いっぷん", 三分: "さんぷん", 十分: "じゅうぶん", 何分: "なんぷん",
  四時: "よじ", 七時: "しちじ", 九時: "くじ", 何時: "なんじ", 四月: "しがつ", 七月: "しちがつ", 九月: "くがつ", 何月: "なんがつ", 四年: "よねん", 何年: "なんねん",
  一月: "いちがつ", 二日: "ふつか", 三日: "みっか", 四日: "よっか", 五日: "いつか", 六日: "むいか", 七日: "なのか", 八日: "ようか", 九日: "ここのか", 十日: "とおか", 二十日: "はつか", 何日: "なんにち",
  木の下: "きのした", 三百: "さんびゃく", 六百: "ろっぴゃく", 八百: "はっぴゃく", 三千: "さんぜん", 八千: "はっせん", 何回: "なんかい", 何個: "なんこ", 何度: "なんど", 何歳: "なんさい", 何名: "なんめい",
};

/** Counters whose sound changes with the number before them, by its last digit. */
const COUNTERS: Record<string, { usual: string; b?: string; p?: string; pAfter?: string }> = {
  本: { usual: "ほん", b: "ぼん", p: "ぽん", pAfter: "1680" },
  杯: { usual: "はい", b: "ばい", p: "ぱい", pAfter: "1680" },
  匹: { usual: "ひき", b: "びき", p: "ぴき", pAfter: "1680" },
  分: { usual: "ふん", b: "ぷん", p: "ぷん", pAfter: "14680" },
  階: { usual: "かい", b: "がい" },
  軒: { usual: "けん", b: "げん" },
  月: { usual: "がつ" }, 日: { usual: "にち" }, 年: { usual: "ねん" }, 時: { usual: "じ" }, 秒: { usual: "びょう" }, 円: { usual: "えん" }, 人: { usual: "にん" },
  名: { usual: "めい" }, 枚: { usual: "まい" }, 個: { usual: "こ" }, 回: { usual: "かい" }, 歳: { usual: "さい" }, 才: { usual: "さい" }, 度: { usual: "ど" }, 番: { usual: "ばん" },
  台: { usual: "だい" }, 冊: { usual: "さつ" }, 週間: { usual: "しゅうかん" }, 時間: { usual: "じかん" }, 年間: { usual: "ねんかん" }, 日間: { usual: "にちかん" }, 種類: { usual: "しゅるい" },
};
/** Days and people that have a word of their own, whatever the digit. */
const WHOLE: Record<string, string> = {
  "1人": "ひとり", "2人": "ふたり", "2日": "ふつか", "3日": "みっか", "4日": "よっか", "5日": "いつか", "6日": "むいか", "7日": "なのか", "8日": "ようか", "9日": "ここのか", "10日": "とおか",
  "14日": "じゅうよっか", "20日": "はつか", "24日": "にじゅうよっか",
};

/** "3本" → "3ぼん". Digits stay digits: they need no furigana. */
function countedReading(text: string): string | undefined {
  const m = /^([0-9０-９.,．，]+)(\D+)$/.exec(text);
  if (!m) return undefined;
  const digits = m[1].normalize("NFKC");
  const whole = WHOLE[digits + m[2]];
  if (whole) return whole;
  const c = COUNTERS[m[2]];
  if (!c) return undefined;
  const last = digits.slice(-1);
  return m[1] + (last === "3" && c.b ? c.b : c.p && c.pAfter!.includes(last) ? c.p : c.usual);
}

/** Grammar words that look like content words. They carry no meaning of their own on screen. */
const LIGHT = new Set(["する", "ある", "いる", "なる", "居る", "有る", "成る", "おる", "ござる", "ございます", "ない", "無い", "くださる", "下さる", "なさる", "いう", "もの", "こと", "よう", "そう", "ところ", "とこ", "ため", "わけ", "はず", "つもり", "ほう", "まま", "うち", "とき", "時", "方", "事", "物", "的", "さん", "ちゃん", "くん", "これら", "それら", "いけない"]);
/** Little sounds people make while thinking. */
const FILLERS = new Set(["えっと", "えっ", "えーと", "ええと", "えと", "あの", "あのー", "その", "そのー", "えー", "え", "ええ", "うん", "うーん", "ん", "んー", "あ", "あっ", "ああ", "あー", "お", "おお", "おー", "おっ", "わあ", "わー", "わぁ", "へえ", "へー", "ま", "まあ", "まぁ", "ほら", "さあ", "ねえ", "ね", "なあ", "おい", "はあ", "ふーん", "よし", "いや", "やあ", "よいしょ"]);
/** この, その and friends stay plain; these few are adjectives in all but name. */
const ADJECTIVAL = new Set(["大きな", "小さな", "同じ", "いろんな", "色んな", "おかしな", "変な"]);

interface Group {
  tokens: IpadicFeatures[];
  base?: string;
  kind?: WordKind;
  form?: WordForm;
  /** Punctuation, spaces and Latin text keep no reading. */
  silent?: boolean;
}

const isNumber = (t?: IpadicFeatures) => t?.pos === "名詞" && t.pos_detail_1 === "数";
const isSuffix = (t?: IpadicFeatures) => t?.pos === "名詞" && t.pos_detail_1 === "接尾";
const baseOf = (t: IpadicFeatures) => (t.basic_form && t.basic_form !== "*" ? t.basic_form : t.surface_form);

/** て, で, ば, たり, ながら: endings that are written as separate words in the dictionary. */
const TAILS = new Set(["て", "で", "ちゃ", "じゃ", "ば", "たり", "だり", "ながら"]);

/** Take the endings that belong to the verb or adjective just before position `i`. Returns the new position. */
function takeEndings(tokens: IpadicFeatures[], i: number, group: Group): number {
  const form: WordForm = {};
  for (; i < tokens.length; i++) {
    const t = tokens[i];
    const prev = group.tokens[group.tokens.length - 1];
    const afterTe = prev.pos === "助詞" && /^[てで]$/.test(prev.surface_form);
    const isAuxiliary = t.pos === "助動詞" && !["特殊・ダ", "特殊・デス", "形容詞・イ段"].includes(t.conjugated_type) && !/らしい|みたい|べし/.test(t.basic_form);
    const isHelper =
      (t.pos === "動詞" && (t.pos_detail_1 === "接尾" || t.pos_detail_1 === "非自立")) ||
      (t.pos === "形容詞" && t.pos_detail_1 === "非自立") ||
      // 食べそう, 楽しそう
      (isSuffix(t) && t.pos_detail_2 === "助動詞語幹");
    const isTail = t.pos === "助詞" && TAILS.has(t.surface_form) && t.pos_detail_1 !== "格助詞" && t.pos_detail_1 !== "係助詞";
    // 食べませんでした is one word: the past of 食べません.
    const isPolitePast = t.surface_form === "でし" && tokens[i + 1]?.surface_form === "た" && prev.surface_form === "ん" && group.tokens.at(-2)?.surface_form === "ませ";
    if (!isAuxiliary && !isHelper && !isTail && !isPolitePast) break;
    // 食べるんでした: after a whole verb, ん explains. It says "not" only after 食べませ or 知ら.
    if (t.surface_form === "ん" && prev.conjugated_form === "基本形") break;
    // てほしい, ていい belong; a plain adjective after a noun doesn't.
    if (t.pos === "形容詞" && !afterTe && prev.pos !== "動詞") break;

    if (t.basic_form === "た" || (t.conjugated_type === "特殊・タ" && t.surface_form !== "たら" && t.surface_form !== "だら")) form.past = !/^[ただ]ら$/.test(t.surface_form);
    if (t.basic_form === "ない" || t.basic_form === "ぬ" || t.basic_form === "ん") form.negative = true;
    if (t.basic_form === "たい") form.want = true;
    if (afterTe ? /^(いる|る|おる)$/.test(t.basic_form) : t.basic_form === "てる" || t.basic_form === "でる") form.ongoing = true;
    if (t.basic_form === "う" || t.basic_form === "よう") form.lets = true;
    if (t.basic_form === "くださる" || t.basic_form === "なさる") form.please = true;
    group.tokens.push(t);
    // 楽しそうな, 楽しそうに
    const after = tokens[i + 1];
    if (t.pos_detail_2 === "助動詞語幹" && after && ((after.surface_form === "な" && after.pos === "助動詞") || (after.surface_form === "に" && after.pos === "助詞"))) {
      group.tokens.push(after);
      i++;
    }
  }
  if (Object.values(form).some(Boolean)) group.form = Object.fromEntries(Object.entries(form).filter(([, v]) => v));
  return i;
}

/** Put the dictionary's pieces back together into the words a learner would look up. */
function group(tokens: IpadicFeatures[]): Group[] {
  const out: Group[] = [];
  for (let i = 0; i < tokens.length; ) {
    const t = tokens[i];
    const next = tokens[i + 1];
    const g: Group = { tokens: [t] };
    out.push(g);
    i++;

    // お水, ご飯, 第一
    if (t.pos === "接頭詞" && next && (next.pos === "名詞" || next.pos === "動詞" || next.pos === "形容詞")) {
      g.tokens.push(next);
      i++;
      if (isNumber(next)) {
        while (isNumber(tokens[i]) || isSuffix(tokens[i])) g.tokens.push(tokens[i++]);
        continue;
      }
      g.base = t.surface_form + baseOf(next);
      g.kind = next.pos === "動詞" ? "v" : next.pos === "形容詞" ? "a" : "n";
      if (g.kind !== "n") i = takeEndings(tokens, i, g);
      else if (tokens[i]?.pos === "動詞" && baseOf(tokens[i]) === "する") i = takeEndings(tokens, i + 1, (g.tokens.push(tokens[i]), g));
      continue;
    }

    if (isNumber(t)) {
      while (isNumber(tokens[i]) || (/^[.,．，]$/.test(tokens[i]?.surface_form ?? "") && isNumber(tokens[i + 1]))) g.tokens.push(tokens[i++]);
      while (isSuffix(tokens[i]) || (tokens[i]?.pos === "名詞" && tokens[i].surface_form in COUNTERS)) g.tokens.push(tokens[i++]);
      continue;
    }

    if (t.pos === "動詞") {
      g.base = baseOf(t);
      g.kind = "v";
      i = takeEndings(tokens, i, g);
      continue;
    }

    if (t.pos === "形容詞") {
      g.base = baseOf(t);
      g.kind = "a";
      i = takeEndings(tokens, i, g);
      continue;
    }

    if (t.pos === "名詞") {
      const detail = t.pos_detail_1;
      const isName = detail === "固有名詞" && t.word_type === "KNOWN";
      const isUnknown = t.word_type !== "KNOWN" && !KATAKANA_WORD.test(t.surface_form);
      if (detail !== "非自立" && detail !== "接尾" && !isName && !isUnknown) {
        g.base = baseOf(t);
        g.kind = "n";
      }
      // 散歩する is the word 散歩 in use.
      if (detail === "サ変接続" && next?.pos === "動詞" && baseOf(next) === "する") {
        g.tokens.push(next);
        g.kind = "v";
        i = takeEndings(tokens, i + 1, g);
        continue;
      }
      while (isSuffix(tokens[i])) {
        const suffix = tokens[i++];
        g.tokens.push(suffix);
        // 日本人, 日本語: a country makes ordinary words, unlike a person's name.
        if (isName && t.pos_detail_3 === "国") {
          g.base = g.tokens.map((x) => x.surface_form).join("");
          g.kind = "n";
        }
      }
      // きれいな, 特別な
      if (tokens[i]?.pos === "助動詞" && tokens[i].surface_form === "な" && tokens[i].conjugated_type === "特殊・ダ" && (detail === "形容動詞語幹" || g.tokens.length > 1 || t.word_type !== "KNOWN")) g.tokens.push(tokens[i++]);
      else if (detail === "形容動詞語幹" && tokens[i]?.surface_form === "に" && tokens[i].pos_detail_1 === "副詞化") g.tokens.push(tokens[i++]);
      continue;
    }

    if (t.pos === "副詞") {
      g.base = baseOf(t);
      g.kind = "d";
      continue;
    }
    if (t.pos === "連体詞") {
      if (ADJECTIVAL.has(t.surface_form)) Object.assign(g, { base: t.surface_form, kind: "x" });
      continue;
    }
    if (t.pos === "接続詞" || t.pos === "感動詞") {
      g.base = baseOf(t);
      g.kind = "x";
      // ありがとう + ございます
      while (tokens[i]?.pos === "助動詞" && /^(ござい|ます|まし|た)$/.test(tokens[i].surface_form)) g.tokens.push(tokens[i++]);
      continue;
    }
    // でした, だろう, じゃない read as one.
    if (t.pos === "助動詞") {
      while (tokens[i]?.pos === "助動詞") g.tokens.push(tokens[i++]);
      continue;
    }
    if (t.pos === "記号") g.silent = true;
  }
  return out;
}

function readingOf(g: Group, text: string): string | undefined {
  if (g.silent) return undefined;
  const known = READINGS[text] ?? countedReading(text);
  if (known) return known;
  let out = "";
  for (let i = 0; i < g.tokens.length; ) {
    // The longest run of pieces with a reading of its own: 三百 in 三百円.
    let end = g.tokens.length;
    const run = () => READINGS[g.tokens.slice(i, end).map((t) => t.surface_form).join("")];
    while (end > i && !run()) end--;
    if (end > i) {
      out += run();
      i = end;
      continue;
    }
    const t = g.tokens[i++];
    if (t.reading && t.reading !== "*") out += toHiragana(t.reading);
    else if (!KANJI.test(t.surface_form)) out += toHiragana(t.surface_form);
    else return undefined;
  }
  return out;
}

/** 食べ (たべ) and its dictionary form 食べる share all but the ending, so the start sounds the same: たべる. */
function baseReadingOf({ tokens, base }: Group): string | undefined {
  if (!base || !KANJI.test(base)) return undefined;
  if (base === "来る") return "くる"; // 来ました is きました.
  for (let k = 1; k <= tokens.length; k++) {
    const stem = tokens.slice(0, k);
    const written = stem.map((t) => t.surface_form).join("");
    let n = 0;
    while (n < base.length && written[n] === base[n]) n++;
    const ending = toHiragana(base.slice(n));
    if (KANJI.test(ending)) continue; // お水: the kanji is in the next piece.
    const cut = toHiragana(written.slice(n));
    const reading = readingOf({ tokens: stem }, written) ?? toHiragana(written);
    return reading.endsWith(cut) ? reading.slice(0, reading.length - cut.length) + ending : undefined;
  }
  return undefined;
}

const worthLearning = (g: Group, text: string) => !!g.base && !LIGHT.has(g.base) && !LIGHT.has(text) && !FILLERS.has(text) && !FILLERS.has(g.base) && !/^[\x00-\x7Fａ-ｚＡ-Ｚ０-９]+$/.test(text);

/** Split text into words. Joining every `text` gives back the input. */
export async function toWords(text: string): Promise<JapaneseWord[]> {
  const t = await tokenizer();
  return group(t.tokenize(text)).map((g) => {
    const surface = g.tokens.map((x) => x.surface_form).join("");
    const word: JapaneseWord = { text: surface };
    const reading = KANJI.test(surface) ? readingOf(g, surface) : undefined;
    if (reading) word.reading = reading;
    if (worthLearning(g, surface)) {
      word.base = g.base;
      const baseReading = g.base === surface ? undefined : baseReadingOf(g);
      if (baseReading) word.baseReading = baseReading;
      word.kind = g.kind;
      if (g.form) word.form = g.form;
    }
    return word;
  });
}

/** How a text sounds, in hiragana. Punctuation is kept. */
export async function toKana(text: string): Promise<string> {
  return (await toWords(text)).map((w) => w.reading ?? toHiragana(w.text)).join("");
}
