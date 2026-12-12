import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { cleanPhoto, PhotoRejected, UPLOAD_MAX_EDGE } from "../uploads";

/** A JPEG with GPS EXIF and a "rotate 90°" orientation flag, like a phone photo. */
async function phonePhoto(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 180, b: 120 } } })
    .withExif({ IFD0: { Make: "PhoneCo", Model: "X1", Copyright: "Someone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "35/1 41/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "139/1 41/1 0/1" } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
}

describe("cleanPhoto", () => {
  it("drops EXIF and GPS, applies the orientation, and caps the size", async () => {
    const src = await phonePhoto(4000, 1200);
    const before = await sharp(src).metadata();
    expect(before.exif).toBeDefined();

    const out = await cleanPhoto(src);
    const after = await sharp(out.jpeg).metadata();
    expect(after.exif).toBeUndefined();
    expect(after.icc).toBeUndefined();
    expect(after.orientation).toBeUndefined();
    expect(out.jpeg.includes(Buffer.from("PhoneCo"))).toBe(false);
    // orientation 6 = rotate 90°: the 4000x1200 landscape becomes portrait, scaled to fit 3000
    expect(out.height).toBe(UPLOAD_MAX_EDGE);
    expect(out.width).toBe(900);
    expect(after.format).toBe("jpeg");
  });

  it("rejects photos too small to zoom into", async () => {
    const small = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#fff" } }).png().toBuffer();
    await expect(cleanPhoto(small)).rejects.toEqual(new PhotoRejected("too_small"));
  });

  it("rejects files that are not images", async () => {
    await expect(cleanPhoto(Buffer.from("not an image"))).rejects.toEqual(new PhotoRejected("not_an_image"));
  });
});
