// Pins the v1 SM-2 scheduler. Delete this file together with lib/sm2.ts once
// every page schedules through ts-fsrs (lib/server/srs.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSRS, isDue, sm2, type CardSRSData } from "@/lib/sm2";

const NOW = new Date("2026-12-12T09:00:00Z");
const DAY = 86_400_000;

function card(over: Partial<CardSRSData> = {}): CardSRSData {
  return { ...defaultSRS(), ...over };
}

describe("sm2", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it("schedules a new card for tomorrow on the first pass", () => {
    const next = sm2(4, card());
    expect(next.repetitions).toBe(1);
    expect(next.interval).toBe(1);
    expect(new Date(next.dueDate).getTime() - NOW.getTime()).toBe(DAY);
  });

  it("uses 6 days on the second pass, then multiplies by ease", () => {
    const second = sm2(4, card({ repetitions: 1, interval: 1 }));
    expect(second.interval).toBe(6);
    const third = sm2(4, { ...second });
    expect(third.interval).toBe(Math.round(6 * second.easeFactor));
  });

  it("resets the streak and interval on a miss", () => {
    const next = sm2(0, card({ repetitions: 5, interval: 40, easeFactor: 2.5 }));
    expect(next.repetitions).toBe(0);
    expect(next.interval).toBe(1);
  });

  it("never lets ease fall below 1.3", () => {
    let c = card();
    for (let i = 0; i < 20; i++) c = sm2(0, c);
    expect(c.easeFactor).toBeCloseTo(1.3);
  });

  it("grade 4 keeps ease the same (SM-2 q=4 delta is 0)", () => {
    expect(sm2(4, card()).easeFactor).toBeCloseTo(2.5);
  });

  it("isDue is true at or after the due date only", () => {
    expect(isDue(card({ dueDate: NOW.toISOString() }))).toBe(true);
    expect(isDue(card({ dueDate: new Date(NOW.getTime() + 1).toISOString() }))).toBe(false);
  });
});
