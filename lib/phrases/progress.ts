"use client";

/**
 * What a learner has done with phrases.
 *
 * The copy on the phone is the one every screen reads, so an answer shows up
 * at once and a lost connection never costs one. Answers wait in a queue until
 * the server has them; its reply replaces the phone's copy, with anything
 * answered since played back on top.
 */
import { useSyncExternalStore } from "react";
import { allPhrases, getPhrase } from "./index";
import { inDecks, savedId, toPhrase, type SavedPhrase } from "./mine";
import { applyAnswers, holdOf, type Hold, type PhraseAnswer, type PhraseCards } from "./schedule";
import type { Phrase } from "./types";

export interface PhrasePrefs {
  /** Build phrases from tiles instead of saying them. */
  quiet: boolean;
  romaji: boolean;
}

interface Stored {
  cards: PhraseCards;
  saved: SavedPhrase[];
  prefs: PhrasePrefs;
  /** Not on the server yet. */
  queue: { answers: PhraseAnswer[]; saves: string[]; removes: string[] };
}

export interface PhraseProgress extends Stored {
  /** False on the server and until the phone's copy is read. */
  ready: boolean;
}

const blank = (): Stored => ({ cards: {}, saved: [], prefs: { quiet: false, romaji: false }, queue: { answers: [], saves: [], removes: [] } });
const LOADING: PhraseProgress = { ...blank(), ready: false };

/** Without a server to take them, keep the newest answers and let the oldest go. */
const MAX_QUEUE = 2000;
const BATCH = 200;
const SYNC_DELAY_MS = 3000;
const RETRY_MS = 60_000;
const MAX_RETRY_MS = 30 * 60_000;

let state: PhraseProgress = LOADING;
let key: string | null = null;
const listeners = new Set<() => void>();

/** Set by middleware.ts: an opaque tag per account, so two people on one phone never share cards. */
function storageKey(): string {
  const tag = typeof document === "undefined" ? undefined : /(?:^|; )lingua-learner=([\w-]+)/.exec(document.cookie)?.[1];
  return `lingua:phrases:${tag ?? "guest"}`;
}

function read(k: string): Stored {
  try {
    const raw = localStorage.getItem(k);
    if (!raw) return blank();
    const s = JSON.parse(raw) as Partial<Stored>;
    const b = blank();
    return { cards: s.cards ?? b.cards, saved: s.saved ?? b.saved, prefs: { ...b.prefs, ...s.prefs }, queue: { ...b.queue, ...s.queue } };
  } catch {
    return blank(); // Unreadable, or storage is off: start fresh rather than fail.
  }
}

function commit({ cards, saved, prefs, queue }: Stored, persist = true) {
  const stored: Stored = { cards, saved, prefs, queue };
  state = { ...stored, ready: true };
  if (persist && key) {
    try {
      localStorage.setItem(key, JSON.stringify(stored));
    } catch {
      // Private mode or a full disk. The session still works, and the server gets the answers.
    }
  }
  listeners.forEach((l) => l());
}

/** Load this account's copy if it isn't the one in memory. */
function open(): PhraseProgress {
  if (typeof window === "undefined") return LOADING;
  const k = storageKey();
  if (k !== key) {
    key = k;
    state = { ...read(k), ready: true };
  }
  return state;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;
let retryAt = 0;
let wait = RETRY_MS;

function syncSoon(ms = SYNC_DELAY_MS) {
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), Math.max(ms, retryAt - Date.now()));
}

/** Send what's queued and take in the server's copy. Safe to call at any time; never throws. */
export function sync(): Promise<void> {
  running ??= exchange().finally(() => (running = null));
  return running;
}

async function exchange() {
  if (Date.now() < retryAt || !key) return;
  const mine = key;
  const { queue, saved } = state;
  const answers = queue.answers.slice(0, BATCH);
  const saves = saved.filter((s) => queue.saves.includes(s.text)).slice(0, 50);
  const removes = queue.removes.slice(0, 50);
  let reply: { cards: PhraseCards; saved: SavedPhrase[] } | null = null;
  try {
    const body = JSON.stringify({ answers, saves, removes });
    const res = await fetch("/api/phrases/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: body.length < 60_000, // Browsers refuse longer ones.
    });
    if (res.ok) reply = await res.json();
    // It will never take this batch, so don't let it hold up the next one.
    else if (res.status === 400) reply = { cards: state.cards, saved: state.saved };
  } catch {
    // Offline. Everything stays queued.
  }
  if (!reply) {
    retryAt = Date.now() + wait;
    syncSoon(wait);
    wait = Math.min(wait * 2, MAX_RETRY_MS);
    return;
  }
  wait = RETRY_MS;
  if (key !== mine) return; // Someone else signed in while this was out.

  const sent = new Set(answers.map((a) => a.id));
  const now = state;
  const left = {
    answers: now.queue.answers.filter((a) => !sent.has(a.id)),
    saves: now.queue.saves.filter((t) => !saves.some((s) => s.text === t)),
    removes: now.queue.removes.filter((t) => !removes.includes(t)),
  };
  const theirs = reply.saved.filter((s) => !left.removes.includes(s.text));
  commit({
    cards: reply.cards === state.cards ? now.cards : applyAnswers(reply.cards, left.answers),
    saved: [...now.saved.filter((s) => left.saves.includes(s.text) && !theirs.some((t) => t.text === s.text)), ...theirs],
    prefs: now.prefs,
    queue: left,
  });
  if (left.answers.length || left.saves.length || left.removes.length) syncSoon(0);
}

let watching = false;
/** Take in changes from other tabs, and send what's queued when the connection returns or the app is put away. */
export function watchPhone() {
  if (watching) return;
  watching = true;
  addEventListener("storage", (e) => {
    if (key && e.key === key) commit(read(key), false);
  });
  addEventListener("online", () => {
    retryAt = 0;
    wait = RETRY_MS;
    syncSoon(0);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && state.queue.answers.length) void sync();
  });
}

function subscribe(listener: () => void) {
  open();
  watchPhone();
  if (!listeners.size) syncSoon(0);
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useProgress(): PhraseProgress {
  return useSyncExternalStore(subscribe, open, () => LOADING);
}

export function setPrefs(prefs: Partial<PhrasePrefs>) {
  const s = open();
  commit({ ...s, prefs: { ...s.prefs, ...prefs } });
}

/** Record an answer. The card's next date is worked out on the spot. */
export function recordAnswer(a: Omit<PhraseAnswer, "id" | "at">): void {
  const s = open();
  const answer: PhraseAnswer = { ...a, id: crypto.randomUUID(), at: Date.now() };
  commit({ ...s, cards: applyAnswers(s.cards, [answer]), queue: { ...s.queue, answers: [...s.queue.answers, answer].slice(-MAX_QUEUE) } });
  syncSoon();
}

export type NewCard = Omit<SavedPhrase, "addedAt">;

/**
 * Keep a phrase met elsewhere, such as in a video, as a card. `status` says
 * whether it was new: phrases the decks already teach aren't added twice.
 */
export function saveCard(card: NewCard): { id: string; status: "saved" | "already" | "in-decks" | "too-long" } {
  const s = open();
  const text = card.text.trim();
  if (text.length > 120 || card.reading.length > 240) return { id: savedId(text), status: "too-long" };
  const taught = inDecks(text);
  if (taught) return { id: taught.id, status: "in-decks" };
  if (s.saved.some((x) => x.text === text)) return { id: savedId(text), status: "already" };
  const queue = { ...s.queue, saves: [...s.queue.saves, text], removes: s.queue.removes.filter((t) => t !== text) };
  commit({ ...s, saved: [{ ...card, text, meaning: card.meaning.slice(0, 300), addedAt: Date.now() }, ...s.saved], queue });
  syncSoon();
  return { id: savedId(text), status: "saved" };
}

/** Let go of a saved phrase and its schedule. */
export function forgetCard(text: string): void {
  const s = open();
  const cards = { ...s.cards };
  delete cards[savedId(text)];
  commit({
    ...s,
    cards,
    saved: s.saved.filter((x) => x.text !== text),
    queue: {
      answers: s.queue.answers.filter((a) => a.phraseId !== savedId(text)),
      saves: s.queue.saves.filter((t) => t !== text),
      removes: [...s.queue.removes, text],
    },
  });
  syncSoon();
}

/** Any phrase by id, from the decks or the learner's own. */
export function findPhrase(id: string, saved: SavedPhrase[]): Phrase | undefined {
  const own = saved.find((s) => savedId(s.text) === id);
  return own ? toPhrase(own) : getPhrase(id);
}

export interface KnownPhrase {
  id: string;
  text: string;
  reading: string;
  meaning: string;
  hold: Hold;
}

function listKnown(s: PhraseProgress): KnownPhrase[] {
  return [...s.saved.map(toPhrase), ...allPhrases()].flatMap(({ id, text, reading, meaning }) => {
    const hold = holdOf(s.cards[id]);
    return hold === "new" ? [] : [{ id, text, reading, meaning, hold }];
  });
}

/** Phrases the learner has practiced, for other modes to build on. */
export const knownPhrases = (): KnownPhrase[] => listKnown(open());
