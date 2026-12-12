/**
 * Demo data for the UI screens until the backend/API threads land.
 * Every page reads through these helpers, so swapping in Supabase queries
 * means replacing the function bodies, not the components.
 */
import type { CharacterItem, ModuleSummary, ReviewItem, SignPhoto, SignQuestion, Stage } from "./types";

const kana = (id: string, char: string, romaji: string, script: "hiragana" | "katakana", mnemonic?: string, strokeCount?: number): CharacterItem => ({
  id,
  char,
  romaji,
  script,
  mnemonic,
  strokeCount,
});

export const CHARACTERS: Record<string, CharacterItem> = Object.fromEntries(
  ([
    kana("h-a", "あ", "a", "hiragana", "An apple with a stem and a curling leaf. Say “ah”.", 3),
    kana("h-i", "い", "i", "hiragana", "Two eels side by side: “ii”.", 2),
    kana("h-u", "う", "u", "hiragana", "Someone hunched over with a sore stomach: “ooh”.", 2),
    kana("h-e", "え", "e", "hiragana", "An exotic bird with a crest: “eh”.", 2),
    kana("h-o", "お", "o", "hiragana", "A golfer with a ball beside them: “oh!”", 3),
    kana("h-ka", "か", "ka", "hiragana", "A blade cutting, plus a little spark: “ka”.", 3),
    kana("h-ki", "き", "ki", "hiragana", "A key with two teeth.", 4),
    kana("h-ku", "く", "ku", "hiragana", "A cuckoo's open beak.", 1),
    kana("h-ke", "け", "ke", "hiragana", "A keg on a stand.", 3),
    kana("h-ko", "こ", "ko", "hiragana", "Two coins lying flat.", 2),
    kana("h-sa", "さ", "sa", "hiragana", "A face looking sideways, like a sad sigh.", 3),
    kana("h-shi", "し", "shi", "hiragana", "A fishing hook: “she” caught a fish.", 1),
    kana("h-su", "す", "su", "hiragana", "A swing with a loop.", 2),
    kana("h-se", "せ", "se", "hiragana", "A mouth saying “say”.", 3),
    kana("h-so", "そ", "so", "hiragana", "A zigzag thread being sewn.", 1),
    kana("h-kya", "きゃ", "kya", "hiragana", "き plus a small ゃ, written in the lower left of its square.", 7),
    kana("h-kyu", "きゅ", "kyu", "hiragana", undefined, 6),
    kana("h-kyo", "きょ", "kyo", "hiragana", undefined, 6),
    kana("k-fa", "ファ", "fa", "katakana", "フ plus a small ァ: the “f” sound in loanwords.", 3),
    kana("k-a", "ア", "a", "katakana", "An axe swung down.", 2),
    kana("k-i", "イ", "i", "katakana", "An easel leaning.", 2),
    kana("k-u", "ウ", "u", "katakana", "う with a hat.", 3),
    kana("k-e", "エ", "e", "katakana", "An elevator between two floors.", 3),
    kana("k-o", "オ", "o", "katakana", "An opera singer with arms out.", 3),
    kana("k-ka", "カ", "ka", "katakana", "Same shape as か, without the spark.", 2),
    kana("k-ki", "キ", "ki", "katakana", "A key, sharper.", 3),
    kana("k-ku", "ク", "ku", "katakana", "A cook's hat brim.", 2),
    kana("k-ke", "ケ", "ke", "katakana", "A broken keg.", 3),
    kana("k-ko", "コ", "ko", "katakana", "The corner of a box.", 2),
    {
      id: "kj-ichi", char: "一", script: "kanji", meaning: "one", onyomi: ["イチ"], kunyomi: ["ひと"], strokeCount: 1,
      mnemonic: "One line, one thing.",
      examples: [{ word: "一つ", reading: "ひとつ", meaning: "one (thing)" }, { word: "一月", reading: "いちがつ", meaning: "January" }],
    },
    {
      id: "kj-ni", char: "二", script: "kanji", meaning: "two", onyomi: ["ニ"], kunyomi: ["ふた"], strokeCount: 2,
      examples: [{ word: "二つ", reading: "ふたつ", meaning: "two (things)" }],
    },
    {
      id: "kj-san", char: "三", script: "kanji", meaning: "three", onyomi: ["サン"], kunyomi: ["み"], strokeCount: 3,
      examples: [{ word: "三つ", reading: "みっつ", meaning: "three (things)" }],
    },
    {
      id: "kj-hi", char: "日", script: "kanji", meaning: "sun, day", onyomi: ["ニチ"], kunyomi: ["ひ"], strokeCount: 4,
      mnemonic: "A window with the sun in it.",
      examples: [{ word: "日本", reading: "にほん", meaning: "Japan" }, { word: "毎日", reading: "まいにち", meaning: "every day" }],
    },
    {
      id: "kj-tsuki", char: "月", script: "kanji", meaning: "moon, month", onyomi: ["ゲツ", "ガツ"], kunyomi: ["つき"], strokeCount: 4,
      examples: [{ word: "月曜日", reading: "げつようび", meaning: "Monday" }],
    },
    {
      id: "kj-de", char: "出", script: "kanji", meaning: "exit, go out", onyomi: ["シュツ"], kunyomi: ["で", "だ"], strokeCount: 5,
      mnemonic: "Two mountains stacked: climbing out.",
      examples: [{ word: "出口", reading: "でぐち", meaning: "exit" }],
    },
    {
      id: "kj-kuchi", char: "口", script: "kanji", meaning: "mouth, opening", onyomi: ["コウ"], kunyomi: ["くち"], strokeCount: 3,
      mnemonic: "An open mouth, seen from the front.",
      examples: [{ word: "入口", reading: "いりぐち", meaning: "entrance" }],
    },
    {
      id: "kj-iri", char: "入", script: "kanji", meaning: "enter", onyomi: ["ニュウ"], kunyomi: ["い", "はい"], strokeCount: 2,
      examples: [{ word: "入る", reading: "はいる", meaning: "to enter" }],
    },
    {
      id: "kj-kita", char: "北", script: "kanji", meaning: "north", onyomi: ["ホク"], kunyomi: ["きた"], strokeCount: 5,
      mnemonic: "Two people sitting back to back against the cold.",
      examples: [{ word: "北口", reading: "きたぐち", meaning: "north exit" }],
    },
  ] satisfies CharacterItem[]).map((c) => [c.id, c]),
);

const pick = (...ids: string[]) => ids.map((id) => CHARACTERS[id]);

const mod = (m: Omit<ModuleSummary, "characters"> & { ids: string[] }): ModuleSummary => {
  const { ids, ...rest } = m;
  return { ...rest, characters: pick(...ids) };
};

export const STAGES: Stage[] = [
  {
    id: "hiragana", label: "Hiragana", labelJp: "ひらがな", learnedRatio: 0.27, locked: false,
    modules: [
      mod({ id: "hira-a", title: "あ row", subtitle: "a · i · u · e · o", script: "hiragana", learnedRatio: 1, locked: false, ids: ["h-a", "h-i", "h-u", "h-e", "h-o"] }),
      mod({ id: "hira-ka", title: "か row", subtitle: "ka · ki · ku · ke · ko", script: "hiragana", learnedRatio: 0.6, locked: false, ids: ["h-ka", "h-ki", "h-ku", "h-ke", "h-ko"] }),
      mod({ id: "hira-combo", title: "Combos", subtitle: "kya · kyu · kyo", script: "hiragana", learnedRatio: 0, locked: false, ids: ["h-kya", "h-kyu", "h-kyo"] }),
      mod({ id: "hira-sa", title: "さ row", subtitle: "sa · shi · su · se · so", script: "hiragana", learnedRatio: 0, locked: true, hasCheckpoint: true, ids: ["h-sa", "h-shi", "h-su", "h-se", "h-so"] }),
    ],
  },
  {
    id: "katakana", label: "Katakana", labelJp: "カタカナ", learnedRatio: 0, locked: true,
    modules: [
      mod({ id: "kata-a", title: "ア row", subtitle: "a · i · u · e · o", script: "katakana", learnedRatio: 0, locked: true, ids: ["k-a", "k-i", "k-u", "k-e", "k-o"] }),
      mod({ id: "kata-ka", title: "カ row", subtitle: "ka · ki · ku · ke · ko", script: "katakana", learnedRatio: 0, locked: true, ids: ["k-ka", "k-ki", "k-ku", "k-ke", "k-ko"] }),
    ],
  },
  {
    id: "N5", label: "Kanji N5", labelJp: "漢字 N5", learnedRatio: 0, locked: true,
    modules: [
      mod({ id: "n5-numbers", title: "Numbers", subtitle: "一 二 三", script: "kanji", tier: "N5", learnedRatio: 0, locked: true, ids: ["kj-ichi", "kj-ni", "kj-san"] }),
      mod({ id: "n5-days", title: "Sun and moon", subtitle: "日 月", script: "kanji", tier: "N5", learnedRatio: 0, locked: true, ids: ["kj-hi", "kj-tsuki"] }),
      mod({ id: "n5-station", title: "At the station", subtitle: "出 口 入 北", script: "kanji", tier: "N5", learnedRatio: 0, locked: true, hasCheckpoint: true, ids: ["kj-de", "kj-kuchi", "kj-iri", "kj-kita"] }),
    ],
  },
  ...(["N4", "N3", "N2", "N1"] as const).map((t) => ({
    id: t, label: `Kanji ${t}`, labelJp: `漢字 ${t}`, learnedRatio: 0, locked: true, modules: [],
  })),
];

export function getModule(id: string): ModuleSummary | undefined {
  for (const s of STAGES) for (const m of s.modules) if (m.id === id) return m;
  return undefined;
}

/** Distractor readings/meanings for the "Read it" step. */
export function readChoices(c: CharacterItem, pool: CharacterItem[]): { prompt: "reading" | "meaning"; answer: string; choices: string[] } {
  const isKanji = c.script === "kanji";
  const value = (x: CharacterItem) => (isKanji ? x.meaning ?? "" : x.romaji ?? "");
  const answer = value(c);
  const others = pool.filter((x) => x.id !== c.id && x.script === c.script).map(value).filter((v) => v && v !== answer);
  const fallback = isKanji ? ["water", "tree", "person", "big"] : ["ma", "ni", "ru", "yo", "te"];
  const distractors = Array.from(new Set([...others, ...fallback])).filter((v) => v !== answer).slice(0, 3);
  return { prompt: isKanji ? "meaning" : "reading", answer, choices: shuffle([answer, ...distractors]) };
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function getReviewQueue(): ReviewItem[] {
  const due = pick("h-a", "h-i", "h-u", "h-e", "h-o", "h-ka");
  return due.map((c, i) => ({ cardId: `rv-${c.id}`, character: c, kind: i % 2 === 0 ? "write" : "read" }));
}

/* ---------- Japan in the Wild (mock signs, no photos yet) ---------- */

export const SIGNS: SignPhoto[] = [
  {
    id: "sign-station-1",
    category: "station",
    alt: "Station exit sign reading 出口 and 北口, with an arrow",
    words: [
      { id: "w-deguchi", text: "出口", reading: "でぐち", meaning: "exit", x: 0.08, y: 0.22, w: 0.38, h: 0.42, characterIds: ["kj-de", "kj-kuchi"] },
      { id: "w-kitaguchi", text: "北口", reading: "きたぐち", meaning: "north exit", x: 0.54, y: 0.22, w: 0.38, h: 0.42, characterIds: ["kj-kita", "kj-kuchi"] },
    ],
  },
  {
    id: "sign-station-2",
    category: "station",
    alt: "Doorway sign reading 入口",
    words: [{ id: "w-iriguchi", text: "入口", reading: "いりぐち", meaning: "entrance", x: 0.24, y: 0.2, w: 0.52, h: 0.48, characterIds: ["kj-iri", "kj-kuchi"] }],
  },
];

export function getSignQuestions(): SignQuestion[] {
  const [s1, s2] = SIGNS;
  return [
    { type: "meaning", photo: s1, targetId: "w-deguchi", choices: shuffle(["exit", "entrance", "transfer", "north"]) },
    { type: "reading", photo: s2, targetId: "w-iriguchi", choices: shuffle(["いりぐち", "でぐち", "いりくち", "にゅうこう"]) },
    { type: "find", photo: s1, targetId: "w-kitaguchi", prompt: "Tap the word for north exit" },
  ];
}
