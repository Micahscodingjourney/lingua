/**
 * Shrinks a large photo in the browser before upload.
 *
 * Vercel rejects function request bodies over 4.5 MB before our route runs,
 * so a 6 MB phone photo would fail with a platform error instead of uploading.
 * The server scales every photo to fit 3000 px anyway (lib/server/uploads.ts),
 * so we do the same here first and re-encode as JPEG until it fits.
 */

/** Stay safely under Vercel's 4.5 MB body limit, leaving room for the form fields. */
export const UPLOAD_TARGET_BYTES = 4 * 1024 * 1024;
/** Matches UPLOAD_MAX_EDGE on the server. */
const MAX_EDGE = 3000;
const QUALITIES = [0.9, 0.82, 0.74, 0.66];

/** Long-edge scale factor so the photo fits MAX_EDGE (never upscales). */
export function fitScale(width: number, height: number, maxEdge = MAX_EDGE): number {
  const long = Math.max(width, height);
  return long > maxEdge ? maxEdge / long : 1;
}

export async function shrinkPhoto(file: File, target = UPLOAD_TARGET_BYTES): Promise<File> {
  if (file.size <= target || typeof createImageBitmap !== "function") return file;
  let bitmap: ImageBitmap;
  try {
    // Applies the EXIF orientation, so the result is upright.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file; // Let the server explain what's wrong with it.
  }
  const scale = fitScale(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let best: Blob | null = null;
  for (const q of QUALITIES) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (!blob) break;
    best = blob;
    if (blob.size <= target) break;
  }
  if (!best) return file;
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return new File([best], name, { type: "image/jpeg" });
}
