import { describe, expect, it } from "vitest";
import { acceptedLicense, categoryQuery, plainText, toCandidate, type CommonsPage } from "../commons";

describe("Commons licences", () => {
  it("accepts CC0, public domain, CC BY and CC BY-SA only", () => {
    expect(acceptedLicense("CC0")).toBe("CC0-1.0");
    expect(acceptedLicense("Public domain")).toBe("public-domain");
    expect(acceptedLicense("CC BY 4.0")).toBe("CC-BY-4.0");
    expect(acceptedLicense("CC BY-SA 3.0")).toBe("CC-BY-SA-3.0");
    expect(acceptedLicense("CC BY-NC 2.0")).toBeNull();
    expect(acceptedLicense("CC BY-ND 4.0")).toBeNull();
    expect(acceptedLicense("CC BY-NC-SA 4.0")).toBeNull();
    expect(acceptedLicense("GFDL")).toBeNull();
    expect(acceptedLicense(undefined)).toBeNull();
  });

  it("strips Commons artist HTML", () => {
    expect(plainText('<a href="//commons.wikimedia.org/wiki/User:Foo" title="User:Foo">Foo &amp; Bar</a>')).toBe("Foo & Bar");
  });
});

describe("category query", () => {
  it("asks for files with licence metadata and a scaled copy", () => {
    const q = categoryQuery("Shop signs in Japan", { cont: { gcmcontinue: "abc", continue: "gcmcontinue||" } });
    expect(q.get("gcmtitle")).toBe("Category:Shop signs in Japan");
    expect(q.get("gcmtype")).toBe("file");
    expect(q.get("iiurlwidth")).toBe("2560");
    expect(q.get("iiextmetadatafilter")).toContain("LicenseShortName");
    expect(q.get("gcmcontinue")).toBe("abc");
  });
});

const page = (over: Partial<NonNullable<CommonsPage["imageinfo"]>[number]>, meta: Record<string, string>): CommonsPage => ({
  pageid: 123,
  title: "File:Ramen menu Kyoto.jpg",
  imageinfo: [
    {
      url: "https://upload.wikimedia.org/full.jpg",
      thumburl: "https://upload.wikimedia.org/2560px.jpg",
      thumbwidth: 2560,
      thumbheight: 1920,
      mime: "image/jpeg",
      descriptionurl: "https://commons.wikimedia.org/wiki/File:Ramen_menu_Kyoto.jpg",
      extmetadata: Object.fromEntries(Object.entries(meta).map(([k, v]) => [k, { value: v }])),
      ...over,
    },
  ],
});

describe("toCandidate", () => {
  it("builds a pending signs row with credits", () => {
    const c = toCandidate(page({}, { LicenseShortName: "CC BY-SA 4.0", LicenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", Artist: "<a>Taro</a>" }), "menu", "restaurants");
    expect(c).toMatchObject({
      storage_path: "curated/commons/123.jpg",
      width: 2560,
      height: 1920,
      license: "CC-BY-SA-4.0",
      author: "Taro",
      title: "Ramen menu Kyoto",
      kind: "menu",
      category: "restaurants",
      downloadUrl: "https://upload.wikimedia.org/2560px.jpg",
      source_url: "https://commons.wikimedia.org/wiki/File:Ramen_menu_Kyoto.jpg",
    });
  });

  it("skips NC licences, small photos, non-images and uncredited CC BY", () => {
    expect(toCandidate(page({}, { LicenseShortName: "CC BY-NC 2.0", Artist: "x" }), "sign", "streets")).toMatchObject({ skip: "license" });
    expect(toCandidate(page({ thumbwidth: 640, thumbheight: 480 }, { LicenseShortName: "CC0", Artist: "x" }), "sign", "streets")).toMatchObject({ skip: "too_small" });
    expect(toCandidate(page({ mime: "image/svg+xml" }, { LicenseShortName: "CC0" }), "sign", "streets")).toMatchObject({ skip: "not_image" });
    expect(toCandidate(page({}, { LicenseShortName: "CC BY 2.0" }), "sign", "streets")).toMatchObject({ skip: "no_author" });
    expect(toCandidate(page({}, { LicenseShortName: "Public domain" }), "sign", "streets")).toMatchObject({ author: "Unknown (public domain)" });
  });
});
