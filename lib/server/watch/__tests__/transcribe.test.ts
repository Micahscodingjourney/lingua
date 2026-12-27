import { describe, expect, it, vi } from "vitest";
import { ListenError, listenToStretch, placeLines, STRETCH_MS } from "../transcribe";

const ID = "dQw4w9WgXcQ";
const answer = (lines: unknown, status = 200) =>
  vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
    new Response(JSON.stringify({ status: "completed", steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: JSON.stringify({ lines }) }] }] }), { status }),
  );

describe("placing lines on the video's clock", () => {
  it("moves clip times to video times", () => {
    // The second stretch starts at 45 s and its clip 1.5 s earlier.
    const lines = placeLines(
      [
        { start: 0.2, end: 1.2, text: "前の文の終わりです。" },
        { start: 2, end: 4.5, text: "公園に行きましょう。" },
        { start: 47, end: 49, text: "次の部分の文です。" },
      ],
      1,
    );
    expect(lines).toEqual([{ start: 45_500, end: 48_000, text: "公園に行きましょう。" }]);
  });

  it("notices when times already count from the start of the video", () => {
    expect(placeLines([{ start: 92, end: 94, text: "公園に行きましょう。" }], 2)).toEqual([{ start: 92_000, end: 94_000, text: "公園に行きましょう。" }]);
    // The second stretch is the hard one: its clip starts at 43.5 s and is 53.5 s long, so 50 s could be either.
    const heard = [50, 62, 75].map((s) => ({ start: s, end: s + 2, text: "公園に行きましょう。" }));
    expect(placeLines(heard, 1).map((l) => l.start)).toEqual([50_000, 62_000, 75_000]);
  });

  it("keeps lines that are only said at the end of a clip", () => {
    const heard = [
      { start: 41, end: 43, text: "やっと着きました。" },
      { start: 45, end: 47, text: "公園に行きましょう。" },
    ];
    expect(placeLines(heard, 1).map((l) => l.start)).toEqual([84_500, 88_500]);
  });

  it("lives with times that drift, and gives up on times that make no sense", () => {
    const at = (s: number) => ({ start: s, end: s + 2, text: "公園に行きましょう。" });
    expect(placeLines([at(5), at(20), at(35), at(61)], 1).map((l) => l.start)).toEqual([48_500, 63_500, 78_500]);
    expect(() => placeLines([at(300), at(320)], 1)).toThrow(ListenError);
  });

  it("covers the video without gaps or repeats", () => {
    const at = (s: number) => [{ start: s, end: s + 2, text: "公園に行きましょう。" }];
    // A sentence that starts just before the edge belongs to the first stretch only.
    expect(placeLines(at(44.8), 0)).toHaveLength(1);
    expect(placeLines(at(1.3), 1)).toHaveLength(0);
    expect(placeLines(at(1.6), 1)).toHaveLength(1);
  });
});

describe("listenToStretch", () => {
  it("asks for one short stretch, with the key in a header", async () => {
    const fetchImpl = answer([{ start: 3, end: 5, text: "公園に行きましょう。" }]);
    const lines = await listenToStretch(ID, 2, "secret", fetchImpl as unknown as typeof fetch);
    expect(lines).toEqual([{ start: 91_500, end: 93_500, text: "公園に行きましょう。" }]);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).not.toContain("secret");
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBe("secret");
    const body = JSON.parse(init!.body as string);
    expect(body.input[0]).toMatchObject({ uri: `https://www.youtube.com/watch?v=${ID}`, processing: { start_offset: "88.5s", end_offset: `${(3 * STRETCH_MS + 7000) / 1000}s` } });
    expect(body.store).toBe(false);
  });

  it("returns nothing for a stretch without speech", async () => {
    expect(await listenToStretch(ID, 0, "k", answer([]) as unknown as typeof fetch)).toEqual([]);
  });

  it.each([
    [429, "busy"],
    [503, "busy"],
    [403, "unavailable"],
    [500, "failed"],
  ])("explains HTTP %i as %s", async (status, problem) => {
    await expect(listenToStretch(ID, 0, "k", answer([], status) as unknown as typeof fetch)).rejects.toMatchObject({ problem });
  });

  it("explains a missing key, a network error and a garbled answer", async () => {
    await expect(listenToStretch(ID, 0, "")).rejects.toMatchObject({ problem: "not-set-up" });
    await expect(listenToStretch(ID, 0, "k", (async () => Promise.reject(new Error("offline"))) as unknown as typeof fetch)).rejects.toBeInstanceOf(ListenError);
    await expect(listenToStretch(ID, 0, "k", (async () => new Response("<html>")) as unknown as typeof fetch)).rejects.toMatchObject({ problem: "failed" });
  });
});
