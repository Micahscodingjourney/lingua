import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../../db";
import { GlossError } from "../annotate";
import { forThePlayer, hearStretch } from "../prepare";
import { DAILY_STRETCHES, spendStretch } from "../store";
import { ListenError } from "../transcribe";

// No service key here, so the cache and the limit run on their stand-ins in memory.

const ID = "dQw4w9WgXcQ";
const LINE = { start: 3, end: 5, text: "公園に行きましょう。" };
const says = (text: string, status = 200) => async () => new Response(JSON.stringify({ steps: [{ type: "model_output", content: [{ type: "text", text }] }] }), { status });
const gemini = vi.fn(says(JSON.stringify({ lines: [LINE] })));

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "k");
  vi.stubGlobal("fetch", gemini);
  gemini.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** Leave a learner with this many stretches for today. */
const leave = async (user: string, left: number) => {
  for (let i = left; i < DAILY_STRETCHES; i++) await spendStretch(user, "heard");
};

describe("the learner's day", () => {
  it("gets a stretch back when Gemini turned it away", async () => {
    await leave("busy", 1);
    gemini.mockImplementationOnce(says("", 503)).mockImplementationOnce(says("", 429));
    await expect(hearStretch("busy", ID, 1)).rejects.toMatchObject({ problem: "busy" });
    await expect(hearStretch("busy", ID, 1)).rejects.toMatchObject({ problem: "busy" });
    expect(await hearStretch("busy", ID, 1)).toHaveLength(1);
    await expect(hearStretch("busy", ID, 2)).rejects.toMatchObject({ status: 429 });
  });

  it("counts an answer nobody can read, because it was paid for", async () => {
    await leave("garbled", 1);
    gemini.mockImplementationOnce(says("I'm sorry, I can't"));
    await expect(hearStretch("garbled", ID, 3)).rejects.toMatchObject({ problem: "failed" });
    await expect(hearStretch("garbled", ID, 3)).rejects.toMatchObject({ status: 429 });
  });

  it("isn't touched by a stretch somebody else has already heard", async () => {
    await hearStretch("early", ID, 4);
    await leave("late", 0);
    expect(await hearStretch("late", ID, 4)).toHaveLength(1);
    expect(gemini).toHaveBeenCalledTimes(1);
  });

  it("doesn't stop another learner who asks for the same stretch at the same moment", async () => {
    await leave("full", 0);
    const [full, fresh] = await Promise.allSettled([hearStretch("full", ID, 5), hearStretch("fresh", ID, 5)]);
    expect(full).toMatchObject({ status: "rejected", reason: { status: 429 } });
    expect(fresh).toMatchObject({ status: "fulfilled" });
  });
});

describe("what the player is told", () => {
  it.each([
    [new ListenError("not-set-up"), 501, "listen_not_set_up"],
    [new ListenError("busy"), 503, "listen_busy"],
    [new ListenError("unavailable"), 422, "listen_unavailable"],
    [new GlossError("not-set-up"), 501, "meanings_not_set_up"],
    [new GlossError("failed"), 502, "meanings_failed"],
  ])("%s", (error, status, message) => {
    expect(forThePlayer(error)).toMatchObject({ status, message });
  });

  it("leaves other errors as they are", () => {
    const limit = new HttpError(429, "daily_limit");
    expect(forThePlayer(limit)).toBe(limit);
  });
});
