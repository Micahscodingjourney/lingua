import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WatchError, type Batch, type Moment, type SaveBody } from "../client";
import * as memory from "../memory";
import { MAX_BATCHES, MAX_MOMENTS, Saver, sendLeftovers, type Unsent } from "../saver";
import { fakeStorage } from "./fakes";

const said = (base: string): Moment => ({ base, event: "said" });
const bases = (body: SaveBody) => body.batches?.map((b) => b.moments.map((m) => m.base).join("")) ?? [];
type Answer = () => Promise<{ saved: boolean; xp: number }>;
const saved: Answer = async () => ({ saved: true, xp: 0 });
const offline: Answer = () => Promise.reject(new WatchError("offline"));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setup(answers: Answer[] = [], kept?: Unsent) {
  const sent: [SaveBody, boolean][] = [];
  const xp: number[] = [];
  let unsent: Unsent | null = kept ?? null;
  const saver = new Saver({
    delayMs: 1000,
    onXp: (n) => xp.push(n),
    kept,
    keep: (u) => (unsent = structuredClone(u)),
    send: (body, leaving) => {
      sent.push([structuredClone(body), leaving]);
      return (answers.shift() ?? saved)();
    },
  });
  return { saver, sent, xp, unsent: () => unsent };
}

describe("saving", () => {
  it("sends several things together after a while", async () => {
    const { saver, sent, xp } = setup([async () => ({ saved: true, xp: 6 })]);
    saver.note(said("公園"));
    saver.mark({ positionMs: 1000 });
    saver.note(said("犬"));
    saver.mark({ positionMs: 2000 });
    expect(sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent).toEqual([[{ positionMs: 2000, batches: [{ id: expect.stringMatching(/^[0-9a-f-]{36}$/), moments: [said("公園"), said("犬")] }] }, false]]);
    expect(xp).toEqual([6]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent).toHaveLength(1);
  });

  it("tries again by itself after a lost connection, with the newest values", async () => {
    const { saver, sent } = setup([offline]);
    saver.note(said("公園"));
    saver.mark({ positionMs: 1000, title: "Walk" });
    await saver.flush();
    saver.mark({ positionMs: 3000 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent[1][0]).toMatchObject({ positionMs: 3000, title: "Walk" });
    expect(bases(sent[1][0])).toEqual(["公園"]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent).toHaveLength(2);
  });

  it("sends a batch again under its own id, and never adds to it", async () => {
    const { saver, sent } = setup([offline]);
    saver.note(said("公園"));
    await saver.flush();
    saver.note(said("犬"));
    await saver.flush();
    expect(bases(sent[1][0])).toEqual(["公園", "犬"]);
    // The first may have arrived without us hearing back. The server knows it by its id.
    expect(sent[1][0].batches![0]).toEqual(sent[0][0].batches![0]);
    expect(sent[1][0].batches![1].id).not.toBe(sent[0][0].batches![0].id);
  });

  it("goes out straight away when the learner leaves, with what was already on its way", async () => {
    const { saver, sent, unsent } = setup([() => new Promise(() => {})]);
    saver.note(said("公園"));
    void saver.flush();
    saver.note(said("犬"));
    void saver.flush(true);
    expect(sent.map(([b, leaving]) => [bases(b), leaving])).toEqual([[["公園"], false], [["公園", "犬"], true]]);
    await vi.advanceTimersByTimeAsync(0);
    expect(unsent()).toBeNull();
  });

  it("leaves a transcript out of the last request, which may only be small", async () => {
    const { saver, sent, unsent } = setup();
    const script = [{ start: 0, end: 1000, text: "公園です" }];
    saver.mark({ script, positionMs: 1000 });
    await saver.flush(true);
    expect(sent[0][0]).toEqual({ positionMs: 1000 });
    expect(unsent()).toEqual({ patch: { script }, batches: [] });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent[1]).toEqual([{ script }, false]);
    expect(unsent()).toBeNull();
  });

  it("keeps what couldn't be sent for the next visit", async () => {
    const first = setup([offline, offline]);
    first.saver.note(said("公園"));
    first.saver.mark({ positionMs: 1000 });
    await first.saver.flush(true);
    first.saver.dispose();
    const kept = first.unsent()!;

    const next = setup([], kept);
    expect(next.saver.waiting("positionMs")).toBe(true);
    await next.saver.flush();
    expect(next.sent[0][0]).toEqual(first.sent[0][0]);
    expect(next.unsent()).toBeNull();
    expect(next.saver.waiting("positionMs")).toBe(false);
  });

  it("notices when something changed while it was being sent", async () => {
    let arrive!: () => void;
    const { saver, sent, unsent } = setup([() => new Promise((r) => (arrive = () => r({ saved: true, xp: 0 })))]);
    saver.mark({ positionMs: 1000, title: "Walk" });
    const flushed = saver.flush();
    saver.mark({ positionMs: 2000 });
    arrive();
    await flushed;
    expect(unsent()?.patch).toEqual({ positionMs: 2000 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent[1][0]).toEqual({ positionMs: 2000 });
  });

  it("lets go of what the server can't read, so it doesn't hold up the rest", async () => {
    const { saver, sent } = setup([() => Promise.reject(new WatchError("invalid_body", 400))]);
    saver.note(said("公園"));
    await saver.flush();
    saver.note(said("犬"));
    await saver.flush();
    expect(bases(sent[1][0])).toEqual(["犬"]);
  });

  it("sends a long evening in pieces the server accepts", async () => {
    const { saver, sent } = setup();
    for (let i = 0; i < MAX_MOMENTS * (MAX_BATCHES + 1); i++) saver.note(said("犬"));
    await saver.flush();
    expect(sent[0][0].batches).toHaveLength(MAX_BATCHES);
    expect(sent[0][0].batches!.every((b) => b.moments.length === MAX_MOMENTS)).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent[1][0].batches).toHaveLength(1);
  });

  it("has nothing to send when nothing happened", async () => {
    const { saver, sent } = setup();
    await saver.flush(true);
    expect(sent).toEqual([]);
  });
});

describe("leftovers", () => {
  const batch = (n: number): Batch => ({ id: `${n}`, moments: [said("犬")] });

  it("are sent from the library, film by film, and forgotten once they have arrived", async () => {
    vi.stubGlobal("localStorage", fakeStorage());
    const script = [{ start: 0, end: 1000, text: "公園です" }];
    memory.putScript("a", script);
    memory.putUnsent("a", { patch: { script, positionMs: 5 }, batches: Array.from({ length: MAX_BATCHES + 1 }, (_, i) => batch(i)) });
    memory.putUnsent("b", { patch: { positionMs: 9 }, batches: [] });
    const sent: [string, SaveBody][] = [];
    await sendLeftovers(async (id, body) => {
      if (id === "b") throw new WatchError("offline");
      sent.push([id, body]);
      return { saved: true, xp: 0 };
    });
    expect(sent.map(([id, b]) => [id, b.positionMs, b.batches?.length])).toEqual([["a", 5, MAX_BATCHES], ["a", undefined, 1]]);
    expect(sent[0][1].script).toEqual(script);
    expect(memory.unsentIds()).toEqual(["b"]);
    vi.unstubAllGlobals();
  });
});
