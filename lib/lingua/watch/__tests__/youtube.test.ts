import { describe, expect, it } from "vitest";
import { parseStart, parseYouTubeLink, videoUrl } from "../youtube";

const ID = "dQw4w9WgXcQ";

describe("parseYouTubeLink", () => {
  it.each([
    ID,
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?app=desktop&v=${ID}&list=PL123`,
    `m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}?si=AbCdEf`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `https://www.youtube.com/embed/${ID}`,
    `https://music.youtube.com/watch?v=${ID}&si=x`,
    `  朝ごはんの動画 https://youtu.be/${ID}?si=x 見て  `,
  ])("reads the id from %s", (link) => {
    expect(parseYouTubeLink(link)?.id).toBe(ID);
  });

  it("keeps the start time", () => {
    expect(parseYouTubeLink(`https://youtu.be/${ID}?t=95`)?.startMs).toBe(95_000);
    expect(parseYouTubeLink(`https://www.youtube.com/watch?v=${ID}&t=1m30s`)?.startMs).toBe(90_000);
  });

  it.each(["", "hello", "https://vimeo.com/123", "https://www.youtube.com/@channel", "https://notyoutube.com/watch?v=" + ID, `https://youtube.com.evil.test/watch?v=${ID}`, "https://www.youtube.com/watch?v=short"])(
    "returns null for %s",
    (link) => {
      expect(parseYouTubeLink(link)).toBeNull();
    },
  );
});

describe("times in links", () => {
  it("reads every form YouTube uses", () => {
    expect(parseStart("90")).toBe(90_000);
    expect(parseStart("90s")).toBe(90_000);
    expect(parseStart("1h2m3s")).toBe(3_723_000);
    expect(parseStart("soon")).toBe(0);
    expect(parseStart(null)).toBe(0);
  });

  it("links back to a moment", () => {
    expect(videoUrl(ID, 95_400)).toBe(`https://www.youtube.com/watch?v=${ID}&t=95s`);
    expect(videoUrl(ID)).toBe(`https://www.youtube.com/watch?v=${ID}`);
  });
});
