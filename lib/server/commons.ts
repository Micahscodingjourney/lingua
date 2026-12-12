/**
 * Wikimedia Commons candidates for the real-world photo feed.
 *
 * Pure helpers for scripts/signs/import-commons.mts: build the MediaWiki API
 * query, read each file's licence metadata, and keep only licences that allow
 * commercial use and cropping (CC0, public domain, CC BY, CC BY-SA). Imported
 * photos go in as `pending`, so an admin still tags, checks for faces and
 * plates, and approves each one.
 */
import type { MediaKind } from "./signs";

export const COMMONS_API = "https://commons.wikimedia.org/w/api.php";

/** Commons LicenseShortName values we accept, mapped to signs.license. NC and ND never match. */
const LICENSES: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^CC0( 1\.0)?$/i, () => "CC0-1.0"],
  [/^Public domain$/i, () => "public-domain"],
  [/^PDM( 1\.0)?$/i, () => "public-domain"],
  [/^CC BY (\d\.\d)$/i, (m) => `CC-BY-${m[1]}`],
  [/^CC BY-SA (\d\.\d)$/i, (m) => `CC-BY-SA-${m[1]}`],
];

/** signs.license for an accepted Commons licence, or null to skip the file. */
export function acceptedLicense(shortName: string | undefined): string | null {
  const s = (shortName ?? "").trim();
  for (const [re, f] of LICENSES) {
    const m = s.match(re);
    if (m) return f(m);
  }
  return null;
}

/** Commons Artist is HTML ("<a href=...>Name</a>"); keep the text. */
export function plainText(html: string | undefined): string {
  return (html ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Query string for one page of files in a category, with licence metadata and a scaled image URL. */
export function categoryQuery(category: string, opts: { limit?: number; cont?: Record<string, string>; maxWidth?: number } = {}): URLSearchParams {
  const p = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "categorymembers",
    gcmtitle: category.startsWith("Category:") ? category : `Category:${category}`,
    gcmtype: "file",
    gcmlimit: String(Math.min(opts.limit ?? 50, 50)),
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiurlwidth: String(opts.maxWidth ?? 2560),
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|ObjectName|AttributionRequired",
  });
  for (const [k, v] of Object.entries(opts.cont ?? {})) p.set(k, v);
  return p;
}

interface Meta {
  value?: string;
}
export interface CommonsPage {
  pageid: number;
  title: string;
  imageinfo?: {
    url?: string;
    thumburl?: string;
    thumbwidth?: number;
    thumbheight?: number;
    width?: number;
    height?: number;
    mime?: string;
    descriptionurl?: string;
    extmetadata?: Record<string, Meta | undefined>;
  }[];
}

/** A row ready for `signs` (status pending), plus where to download the image. */
export interface CommonsCandidate {
  pageid: number;
  downloadUrl: string;
  storage_path: string;
  width: number;
  height: number;
  license: string;
  license_url: string | null;
  author: string;
  title: string;
  source_url: string;
  kind: MediaKind;
  category: string;
}

export type SkipReason = "license" | "not_image" | "too_small" | "no_author";

const IMAGE_MIMES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
/** Too small to zoom into words. */
export const MIN_SHORT_SIDE = 800;

export function toCandidate(page: CommonsPage, kind: MediaKind, category: string): CommonsCandidate | { skip: SkipReason; title: string } {
  const ii = page.imageinfo?.[0];
  const md = ii?.extmetadata ?? {};
  const license = acceptedLicense(md.LicenseShortName?.value);
  if (!license) return { skip: "license", title: page.title };
  const ext = ii?.mime ? IMAGE_MIMES[ii.mime] : undefined;
  if (!ii || !ext) return { skip: "not_image", title: page.title };
  // Prefer the scaled copy (smaller download, under Claude's and Vision's limits).
  const width = ii.thumbwidth ?? ii.width ?? 0;
  const height = ii.thumbheight ?? ii.height ?? 0;
  if (Math.min(width, height) < MIN_SHORT_SIDE) return { skip: "too_small", title: page.title };
  const author = plainText(md.Artist?.value) || plainText(md.Credit?.value);
  // Public domain needs no credit, but we still show where it came from.
  if (!author && license !== "public-domain" && license !== "CC0-1.0") return { skip: "no_author", title: page.title };
  return {
    pageid: page.pageid,
    downloadUrl: ii.thumburl ?? ii.url!,
    storage_path: `curated/commons/${page.pageid}.${ext}`,
    width,
    height,
    license,
    license_url: md.LicenseUrl?.value ?? null,
    author: author || "Unknown (public domain)",
    title: plainText(md.ObjectName?.value) || page.title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, ""),
    source_url: ii.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`,
    kind,
    category,
  };
}
