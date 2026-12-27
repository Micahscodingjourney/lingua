import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Moment } from "@/lib/lingua/watch/client";
import type { StoredWord } from "../progress";
import { WATCH_XP } from "../progress";
import { saveSitting } from "../save";

interface Call {
  p_video: string;
  p_patch: object;
  p_saves: string[];
  p_words: (StoredWord & { was: number | null })[];
  p_xp: number;
  p_end_xp: number | null;
  p_today: string | null;
}

/** Just enough of the database: what is there to read, and what save_watching answers. */
const db = vi.hoisted(() => ({ saves: [] as string[], words: [] as StoredWord[], calls: [] as Call[], answer: (() => ({ data: 0, error: null })) as () => { data: number | null; error: unknown } }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from(table: string) {
      let bases: string[] | null = null;
      const query = {
        select: () => query,
        eq: () => query,
        in: (_: string, list: string[]) => ((bases = list), query),
        order: () => query,
        limit: () => query,
        maybeSingle: async () => ({ data: { saves: db.saves }, error: null }),
        single: async () => ({ data: { timezone: "Pacific/Kiritimati" }, error: null }),
        then: (done: (r: unknown) => void) => done({ data: table === "video_words" ? db.words.filter((w) => bases!.includes(w.base)) : [], error: null }),
      };
      return query;
    },
    rpc: async (_: string, args: Call) => (db.calls.push(structuredClone(args)), db.answer()),
  }),
}));

const said = (base: string): Moment => ({ base, event: "said" });
const word = (base: string, patch: Partial<StoredWord> = {}): StoredWord => ({ base, rung: 2, best: 0, seen: 2, said: 0, missed: 0, reading: "", meaning: "", at_ms: null, ...patch });

beforeEach(() => {
  Object.assign(db, { saves: [], words: [], calls: [], answer: () => ({ data: 0, error: null }) });
});

describe("saving a sitting", () => {
  it("moves words up from where they stand, and says what it had read", async () => {
    db.words = [word("公園")];
    db.answer = () => ({ data: 6, error: null });
    const patch = { position_ms: 5000 };
    expect(await saveSitting("hana", "aaaaaaaaaaa", { patch, finished: false, batches: [{ id: "1", moments: [said("公園"), said("駅")] }] })).toEqual({ saved: true, xp: 6 });
    expect(db.calls).toMatchObject([
      { p_video: "aaaaaaaaaaa", p_patch: patch, p_saves: ["1"], p_xp: 2 * WATCH_XP.said, p_end_xp: null, p_words: [{ base: "公園", rung: 3, seen: 3, was: 2 }, { base: "駅", rung: 3, seen: 1, was: null }] },
    ]);
  });

  it("starts over when another device was faster", async () => {
    db.words = [word("公園")];
    db.answer = () => {
      if (db.calls.length > 1) return { data: 5, error: null };
      // They said the same word meanwhile.
      db.words = [word("公園", { rung: 3, best: 3, seen: 3 })];
      return { data: null, error: null };
    };
    expect(await saveSitting("hana", "aaaaaaaaaaa", { patch: {}, finished: false, batches: [{ id: "1", moments: [said("公園")] }] })).toEqual({ saved: true, xp: 5 });
    expect(db.calls.map((c) => [c.p_words[0].was, c.p_words[0].rung, c.p_xp])).toEqual([
      [2, 3, WATCH_XP.said],
      [3, 4, WATCH_XP.yours],
    ]);
  });

  it("counts a batch that comes again only once", async () => {
    db.saves = ["1"];
    await saveSitting("hana", "aaaaaaaaaaa", { patch: {}, finished: false, batches: [{ id: "1", moments: [said("公園")] }, { id: "2", moments: [said("駅")] }] });
    expect(db.calls[0].p_saves).toEqual(["2"]);
    expect(db.calls[0].p_words.map((w) => w.base)).toEqual(["駅"]);
  });

  it("offers XP for the end of a scene, never for the end of a YouTube video", async () => {
    await saveSitting("hana", "park", { patch: {}, finished: true, batches: [] });
    await saveSitting("hana", "aaaaaaaaaaa", { patch: {}, finished: true, batches: [] });
    expect(db.calls.map((c) => c.p_end_xp)).toEqual([WATCH_XP.scene, 0]);
    // The streak needs the learner's own date, but only when there is XP.
    expect(db.calls.map((c) => c.p_today)).toEqual([expect.stringMatching(/^\d{4}-\d\d-\d\d$/), null]);
  });

  it("says so when it can't get a turn, and leaves progress to the device when there are no tables", async () => {
    db.answer = () => ({ data: null, error: null });
    await expect(saveSitting("hana", "park", { patch: {}, finished: false, batches: [] })).rejects.toMatchObject({ status: 409 });
    db.answer = () => ({ data: null, error: { code: "PGRST202" } });
    expect(await saveSitting("hana", "park", { patch: {}, finished: false, batches: [] })).toEqual({ saved: false, xp: 0 });
  });
});
