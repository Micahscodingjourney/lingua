import { describe, expect, it } from "vitest";
import { askFor, fitText, wayOut } from "../words";

describe("how much of a line to ask for", () => {
  it("asks for a longer word alone, and for the whole line when one short word would be hard to hear", () => {
    expect(askFor({ beats: 4, lineBeats: 11, tries: 0 })).toBe("word");
    expect(askFor({ beats: 2, lineBeats: 11, tries: 0 })).toBe("line");
    expect(askFor({ beats: 4, lineBeats: 11, tries: 1 })).toBe("line");
  });
  it("never asks for a mouthful", () => {
    expect(askFor({ beats: 2, lineBeats: 25, tries: 0 })).toBe("around");
  });
});

describe("how hard a film is, in words", () => {
  it("speaks of the learner's own words once there are enough, and of the film until then", () => {
    expect(fitText({ known: 0.63, everyday: 0.8, speed: 7 })).toBe("You know 65% of it · Natural pace");
    expect(fitText({ known: 0.05, everyday: 0.8, speed: 4.6 })).toBe("Everyday words · Slow talk");
    expect(fitText({ known: 0, everyday: 0.4, speed: 9 })).toBe("Many rare words · Fast talk");
  });
});

describe("getting going again", () => {
  it("tries again when that can help, and asks for the words when it can't", () => {
    expect(wayOut("offline")).toBe("retry");
    expect(wayOut("listen_busy")).toBe("retry");
    expect(wayOut("something_new")).toBe("retry");
    expect(wayOut("unauthorized")).toBe("sign-in");
    expect(wayOut("listen_unavailable")).toBe("paste");
    expect(wayOut("daily_limit")).toBe("paste");
  });
});
