/**
 * Fit a dictionary meaning to the way a word is used in a line: 食べました
 * should say "ate", not "to eat". Only used when no better, in-context
 * meaning is available, so it covers the common endings and stops there.
 */
import type { WordForm, WordKind } from "../japanese";

const IRREGULAR: Record<string, string> = {
  be: "was", become: "became", begin: "began", bite: "bit", blow: "blew", break: "broke", bring: "brought", build: "built", burn: "burned", buy: "bought",
  catch: "caught", choose: "chose", come: "came", cost: "cost", cut: "cut", deal: "dealt", dig: "dug", do: "did", draw: "drew", drink: "drank", drive: "drove",
  eat: "ate", fall: "fell", feed: "fed", feel: "felt", fight: "fought", find: "found", fit: "fit", fly: "flew", forget: "forgot", freeze: "froze", get: "got", give: "gave", go: "went", grow: "grew",
  hang: "hung", have: "had", hear: "heard", hide: "hid", hit: "hit", hold: "held", hurt: "hurt", keep: "kept", know: "knew", lead: "led", leave: "left", lend: "lent", let: "let", lie: "lay", light: "lit", lose: "lost",
  make: "made", mean: "meant", meet: "met", pay: "paid", put: "put", quit: "quit", read: "read", ride: "rode", ring: "rang", rise: "rose", run: "ran",
  say: "said", see: "saw", sell: "sold", send: "sent", set: "set", sew: "sewed", shake: "shook", shine: "shone", shoot: "shot", show: "showed", shut: "shut", sing: "sang", sink: "sank", sit: "sat", sleep: "slept", speak: "spoke", spend: "spent", spread: "spread", stand: "stood", steal: "stole", stick: "stuck", sweep: "swept", swim: "swam",
  take: "took", teach: "taught", tear: "tore", tell: "told", think: "thought", throw: "threw", understand: "understood", wake: "woke", wear: "wore", win: "won", write: "wrote",
};

/** One vowel then one consonant, said short: stop → stopped, but not rain or play. */
const doubles = (v: string) => /^[^aeiou]*[aeiou][bdgklmnprt]$/.test(v) && v.length <= 5;

const past = (v: string) => IRREGULAR[v] ?? (v.endsWith("e") ? `${v}d` : /[^aeiou]y$/.test(v) ? `${v.slice(0, -1)}ied` : doubles(v) ? `${v}${v.slice(-1)}ed` : `${v}ed`);
const ing = (v: string) => (v === "be" ? "being" : v.endsWith("ie") ? `${v.slice(0, -2)}ying` : /[^eo]e$/.test(v) ? `${v.slice(0, -1)}ing` : doubles(v) ? `${v}${v.slice(-1)}ing` : `${v}ing`);

/** Change the first word of a phrase: "get on" → "got on". */
const first = (phrase: string, change: (w: string) => string) => phrase.replace(/^\S+/, change);

export function inEnglish(meaning: string, kind: WordKind | undefined, form: WordForm = {}): string {
  if (kind === "a") {
    const m = form.want ? `want ${meaning}` : meaning;
    return form.negative ? (form.past ? `wasn't ${m}` : `not ${m}`) : form.past ? `was ${m}` : m;
  }
  if (!meaning.startsWith("to ")) return meaning;
  const verb = meaning.slice(3);
  if (form.please) return form.negative ? `please don't ${verb}` : `please ${verb}`;
  if (form.lets) return `let's ${verb}`;
  if (form.want) {
    if (form.negative) return `${form.past ? "didn't" : "don't"} want to ${verb}`;
    return `${form.past ? "wanted" : "want"} to ${verb}`;
  }
  if (/^be\b/.test(verb)) {
    const rest = verb.slice(3);
    return form.negative ? `${form.past ? "wasn't" : "isn't"} ${rest}` : form.past ? `was ${rest}` : form.ongoing ? `is ${rest}` : verb;
  }
  if (form.ongoing) {
    const doing = first(verb, ing);
    return form.negative ? `${form.past ? "wasn't" : "not"} ${doing}` : form.past ? `was ${doing}` : doing;
  }
  if (form.negative) return `${form.past ? "didn't" : "don't"} ${verb}`;
  return form.past ? first(verb, past) : verb;
}
