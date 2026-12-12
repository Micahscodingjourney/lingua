import { describe, expect, it } from "vitest";
import { callbackPathFromNativeUrl } from "../auth";
import { NATIVE_AUTH_CALLBACK, isNativeUserAgent } from "../platform";
import { parseTime } from "../reminders";

describe("isNativeUserAgent", () => {
  it("spots the iOS app's user agent", () => {
    expect(
      isNativeUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LinguaiOS",
      ),
    ).toBe(true);
  });

  it("ignores Safari and missing headers", () => {
    expect(isNativeUserAgent("Mozilla/5.0 (iPhone) Version/19.0 Mobile/15E148 Safari/604.1")).toBe(false);
    expect(isNativeUserAgent(null)).toBe(false);
  });
});

describe("callbackPathFromNativeUrl", () => {
  it("forwards the code to the site's callback route", () => {
    expect(callbackPathFromNativeUrl(`${NATIVE_AUTH_CALLBACK}?code=abc-123`)).toBe("/auth/callback?code=abc-123");
  });

  it("drops anything but the code", () => {
    expect(callbackPathFromNativeUrl(`${NATIVE_AUTH_CALLBACK}?code=a%2Fb&next=https://evil.example`)).toBe(
      "/auth/callback?code=a%2Fb",
    );
  });

  it("sends errors back to the login page", () => {
    expect(callbackPathFromNativeUrl(`${NATIVE_AUTH_CALLBACK}?error=access_denied`)).toBe(
      "/login?error=auth_callback_failed",
    );
  });
});

describe("parseTime", () => {
  it("reads 24-hour times", () => {
    expect(parseTime("07:05")).toEqual({ hour: 7, minute: 5 });
    expect(parseTime("23:59")).toEqual({ hour: 23, minute: 59 });
  });

  it("rejects anything else", () => {
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("7:05")).toBeNull();
    expect(parseTime("")).toBeNull();
  });
});
