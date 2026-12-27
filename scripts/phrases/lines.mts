/**
 * Print everything that needs a recording, as JSON for record.py.
 *
 *   node scripts/phrases/lines.mts > lines.json
 */
import { DECKS } from "../../lib/phrases/index.ts";
import type { PhraseWord } from "../../lib/phrases/types.ts";

/** Kana as it is said: the particles は and へ are wa and e. */
const said = (words: PhraseWord[]) =>
  words
    .map((w) => ({ は: "わ", へ: "え", を: "お", こんにちは: "こんにちわ" })[w.text] ?? w.reading ?? w.text)
    .join("");

const lines = DECKS.flatMap((deck) => [
  ...deck.phrases.map((p) => ({ id: p.id, deck: deck.id, who: "phrase", text: p.text, said: said(p.words) })),
  ...deck.dialogue.lines.map((l) => ({ id: l.id, deck: deck.id, who: l.who, text: l.text, said: said(l.words) })),
]);
process.stdout.write(JSON.stringify(lines, null, 1));
