import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PhraseAnswer, PhraseCards } from "../schedule";

/** Enough of a browser for the store: storage, a cookie and a server that answers when told to. */
function browser(cookie = "lingua-learner=aaaa1111") {
  const disk = new Map<string, string>();
  const on = new Map<string, (() => void)[]>();
  const listen = (name: string, fn: () => void) => on.set(name, [...(on.get(name) ?? []), fn]);
  const doc = { cookie, visibilityState: "visible", addEventListener: listen };
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", doc);
  vi.stubGlobal("addEventListener", listen);
  vi.stubGlobal("localStorage", { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v) });
  return { disk, doc, fire: (name: string) => on.get(name)?.forEach((f) => f()) };
}

const right = { phraseId: "sumimasen", skill: "hear" as const, correct: true, helped: false };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("phrase progress on the phone", () => {
  let store: typeof import("../progress");
  let env: ReturnType<typeof browser>;
  const server = vi.fn<(url: string, init: { body: string }) => Promise<Response>>();
  const sentAnswers = (call: number): PhraseAnswer[] => JSON.parse(server.mock.calls[call][1].body).answers;

  beforeEach(async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 27, 9) });
    vi.resetModules();
    env = browser();
    server.mockReset();
    vi.stubGlobal("fetch", server);
    store = await import("../progress");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps an answer at once, before any server hears of it", () => {
    store.recordAnswer(right);
    expect(store.knownPhrases()).toMatchObject([{ id: "sumimasen", hold: "met" }]);
    expect(JSON.parse(env.disk.get("lingua:phrases:aaaa1111")!).queue.answers).toHaveLength(1);
    expect(server).not.toHaveBeenCalled();
  });

  it("sends answers together and then takes the server's copy", async () => {
    const theirs: PhraseCards = { douzo: { say: { due: 1, stability: 1, difficulty: 1, scheduledDays: 9, learningSteps: 0, reps: 3, lapses: 0, state: 2, lastReview: 0 } } };
    server.mockResolvedValue(reply({ cards: theirs, saved: [] }));
    store.recordAnswer(right);
    store.recordAnswer({ ...right, skill: "say" });
    await vi.advanceTimersByTimeAsync(4000);
    expect(server).toHaveBeenCalledTimes(1);
    expect(sentAnswers(0).map((a) => a.skill)).toEqual(["hear", "say"]);
    expect(store.knownPhrases().map((p) => p.id)).toEqual(["douzo"]);
    expect(JSON.parse(env.disk.get("lingua:phrases:aaaa1111")!).queue.answers).toEqual([]);
  });

  it("plays answers given during a sync back on top, and sends them next", async () => {
    const finish: ((r: Response) => void)[] = [];
    server.mockImplementation(() => new Promise((r) => finish.push(r)));
    store.recordAnswer(right);
    await vi.advanceTimersByTimeAsync(3000);
    store.recordAnswer({ ...right, phraseId: "douzo" });
    finish[0](reply({ cards: {}, saved: [] }));
    await vi.advanceTimersByTimeAsync(10);
    expect(store.knownPhrases().map((p) => p.id)).toEqual(["douzo"]);
    expect(sentAnswers(1).map((a) => a.phraseId)).toEqual(["douzo"]);
  });

  it("loses nothing while the server is away, and tries again by itself", async () => {
    server.mockResolvedValueOnce(reply({ error: "internal_error" }, 500)).mockRejectedValueOnce(new TypeError("offline")).mockResolvedValue(reply({ cards: {}, saved: [] }));
    store.recordAnswer(right);
    await vi.advanceTimersByTimeAsync(4000);
    store.recordAnswer({ ...right, skill: "say" });
    await vi.advanceTimersByTimeAsync(4000);
    expect(server).toHaveBeenCalledTimes(1); // not bothering it with every answer
    await vi.advanceTimersByTimeAsync(190_000);
    expect(server).toHaveBeenCalledTimes(3);
    expect(sentAnswers(2)).toHaveLength(2);
    expect(JSON.parse(env.disk.get("lingua:phrases:aaaa1111")!).queue.answers).toEqual([]);
  });

  it("sends at once when the connection comes back", async () => {
    server.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValue(reply({ cards: {}, saved: [] }));
    store.watchPhone();
    store.recordAnswer(right);
    await vi.advanceTimersByTimeAsync(4000);
    env.fire("online");
    await vi.advanceTimersByTimeAsync(10);
    expect(server).toHaveBeenCalledTimes(2);
  });

  it("drops a batch the server says is malformed, and keeps the cards", async () => {
    server.mockResolvedValue(reply({ error: "invalid_body" }, 400));
    store.recordAnswer(right);
    await vi.advanceTimersByTimeAsync(4000);
    expect(store.knownPhrases()).toHaveLength(1);
    expect(JSON.parse(env.disk.get("lingua:phrases:aaaa1111")!).queue.answers).toEqual([]);
  });

  it("saves a phrase from a video once, and points at the deck when it's taught there", () => {
    const card = { text: "木漏れ日が好き", reading: "こもれびがすき", meaning: "I like sunlight through leaves" };
    expect(store.saveCard(card)).toEqual({ id: "mine:木漏れ日が好き", status: "saved" });
    expect(store.saveCard(card).status).toBe("already");
    expect(store.saveCard({ text: "すみません。", reading: "すみません", meaning: "sorry" })).toEqual({ id: "sumimasen", status: "in-decks" });
    store.recordAnswer({ ...right, phraseId: "mine:木漏れ日が好き" });
    expect(store.knownPhrases()[0]).toMatchObject({ text: card.text, meaning: card.meaning });
    store.forgetCard(card.text);
    expect(store.knownPhrases()).toEqual([]);
  });

  it("keeps two accounts on one phone apart", () => {
    store.recordAnswer(right);
    env.doc.cookie = "theme=x; lingua-learner=bbbb2222";
    expect(store.knownPhrases()).toEqual([]);
    env.doc.cookie = "lingua-learner=aaaa1111";
    expect(store.knownPhrases()).toHaveLength(1);
  });

  it("still works when storage is off or holds nonsense", async () => {
    env.disk.set("lingua:phrases:cccc3333", "{not json");
    env.doc.cookie = "lingua-learner=cccc3333";
    expect(store.knownPhrases()).toEqual([]);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("QuotaExceeded"); } });
    store.recordAnswer(right);
    expect(store.knownPhrases()).toHaveLength(1);
  });
});
