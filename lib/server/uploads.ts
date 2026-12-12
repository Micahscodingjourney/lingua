/**
 * Community photo uploads for the real-world reading feed.
 *
 * Every upload is re-encoded on the server: EXIF and other metadata (GPS,
 * camera serial numbers, owner names) are dropped, the photo is turned
 * upright, and it is scaled to fit 3000 px. Uploads stay `pending` until an
 * admin tags them, checks for faces and plates, and approves.
 */
import sharp from "sharp";

/** Bump when the terms below change; uploads record the version accepted. */
export const UPLOAD_TERMS_VERSION = "2026-12-12";

/** Shown next to the "I agree" checkbox. Plain language; not yet reviewed by a lawyer. */
export const UPLOAD_TERMS = [
  "I took this photo myself, or I own the rights to it.",
  "I give Lingua a worldwide, non-exclusive, royalty-free licence to store, crop, zoom, annotate and show this photo in the app, including a paid version, and to let partners host it for that purpose. I won't object to cropping or highlights on moral-rights grounds.",
  "No person is the subject of the photo, and nobody's face or a readable licence plate is clearly visible.",
  "It was taken in a public place, or I had permission to take it there.",
  "It is not a photo of a poster, artwork, magazine or newspaper page, or someone else's photo.",
  "Lingua may decline or remove any photo, for example after a removal request.",
] as const;

export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
export const UPLOAD_MAX_EDGE = 3000;
/** Too small to zoom into words. */
export const UPLOAD_MIN_SHORT_SIDE = 800;
/** Pending uploads one learner can have at a time. */
export const UPLOAD_MAX_PENDING = 20;
export const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export class PhotoRejected extends Error {
  constructor(public code: "not_an_image" | "too_small") {
    super(code);
  }
}

export interface CleanPhoto {
  jpeg: Buffer;
  width: number;
  height: number;
}

/** Re-encode as JPEG with no metadata, upright, at most UPLOAD_MAX_EDGE on the long side. */
export async function cleanPhoto(input: Buffer): Promise<CleanPhoto> {
  let meta;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new PhotoRejected("not_an_image");
  }
  if (!meta.width || !meta.height) throw new PhotoRejected("not_an_image");
  // .rotate() with no angle applies the EXIF orientation; sharp writes no metadata unless asked.
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: UPLOAD_MAX_EDGE, height: UPLOAD_MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  if (Math.min(info.width, info.height) < UPLOAD_MIN_SHORT_SIDE) throw new PhotoRejected("too_small");
  return { jpeg: data, width: info.width, height: info.height };
}
