import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Moment, SaveBody } from "../client";
import { Saver } from "../saver";

const said = (base: string): Moment => ({ base, event: "said" });
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setup(answers: (() => Promise<{ saved: boolean; xp: number }>)[] = []) {
  const sent: [SaveBody, boolean][] = [];
  const xp: number[] = [];
  const saver = new Saver({
    delayMs: 1000,
    onXp: (n) => xp.push(n),
    send: (body, leaving) => {
      sent.push([body, leaving]);
      return (answers.shift() ?? (async () => ({ saved: true, xp: 0 })))();
    },
  });
  return { saver, sent, xp };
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
    expect(sent).toEqual([[{ positionMs: 2000, moments: [said("公園"), said("犬")] }, false]]);
    expect(xp).toEqual([6]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent).toHaveLength(1);
  });

  it("keeps everything while offline and sends it later", async () => {
    const { saver, sent } = setup([() => Promise.reject(new Error("offline"))]);
    saver.note(said("公園"));
    saver.mark({ positionMs: 1000, title: "Walk" });
    await saver.flush();
    saver.note(said("犬"));
    saver.mark({ positionMs: 3000 });
    await saver.flush();
    expect(sent[1][0]).toEqual({ positionMs: 3000, title: "Walk", moments: [said("公園"), said("犬")] });
  });

  it("goes out straight away when the learner leaves, even if something is on its way", async () => {
    let arrive!: (r: { saved: boolean; xp: number }) => void;
    const { saver, sent } = setup([() => new Promise((r) => (arrive = r))]);
    saver.note(said("公園"));
    void saver.flush();
    saver.note(said("犬"));
    void saver.flush(true);
    expect(sent.map(([b, leaving]) => [b.moments?.[0].base, leaving])).toEqual([["公園", false], ["犬", true]]);
    arrive({ saved: true, xp: 0 });
  });

  it("has nothing to send when nothing happened", async () => {
    const { saver, sent } = setup();
    await saver.flush(true);
    expect(sent).toEqual([]);
  });
});
