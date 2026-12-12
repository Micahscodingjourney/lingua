/**
 * Community photo uploads for the real-world reading feed.
 *
 * Every upload is re-encoded on the server: EXIF and other metadata (GPS,
 * camera serial numbers, owner names) are dropped, the photo is turned
 * upright, and it is scaled to fit 3000 px. Uploads stay `pending` until an
 * admin tags them, checks for faces and plates, and approves.
 */
import sharp from "sharp";

export { UPLOAD_TERMS, UPLOAD_TERMS_VERSION } from "@/lib/lingua/upload-terms";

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
