/** Photo upload terms, shared by the share screen and POST /api/signs/upload. */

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
