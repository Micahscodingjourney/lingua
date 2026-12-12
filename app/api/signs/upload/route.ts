/**
 * POST /api/signs/upload (multipart form)
 *   photo: image file (JPEG, PNG or WebP, up to 10 MB)
 *   category: sign_categories id     kind: sign | menu | packaging | notice | board
 *   location?: free text ("Dotonbori, Osaka")   accept_terms: UPLOAD_TERMS_VERSION
 *
 * A learner shares a real-world photo for the feed. The photo is re-encoded
 * without metadata (GPS and camera data removed), stored under
 * uploads/<user id>/, and queued as `pending` for an admin to tag and
 * approve. Learners cannot write signs rows or Storage objects directly.
 */
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { createAdminClient } from "@/lib/supabase/admin";
import { errorResponse, HttpError, requireUser } from "@/lib/server/db";
import { log } from "@/lib/server/log";
import { MEDIA_KINDS, SIGN_CATEGORIES } from "@/lib/server/tagging";
import { cleanPhoto, PhotoRejected, UPLOAD_MAX_BYTES, UPLOAD_MAX_PENDING, UPLOAD_TERMS_VERSION, UPLOAD_TYPES } from "@/lib/server/uploads";

export const maxDuration = 60;

const Fields = z.object({
  category: z.enum(SIGN_CATEGORIES),
  kind: z.enum(MEDIA_KINDS).default("sign"),
  location: z.string().trim().max(200).optional(),
  accept_terms: z.literal(UPLOAD_TERMS_VERSION, { message: "terms_not_accepted" }),
});

export async function POST(req: Request) {
  try {
    const { user } = await requireUser();
    const form = await req.formData();
    const photo = form.get("photo");
    if (!(photo instanceof File)) throw new HttpError(400, "photo_required");
    if (photo.size > UPLOAD_MAX_BYTES) throw new HttpError(413, "photo_too_large");
    if (!(UPLOAD_TYPES as readonly string[]).includes(photo.type)) throw new HttpError(415, "unsupported_image_type");
    const parsed = Fields.safeParse({
      category: form.get("category"),
      kind: form.get("kind") ?? undefined,
      location: form.get("location") || undefined,
      accept_terms: form.get("accept_terms"),
    });
    if (!parsed.success) {
      const terms = parsed.error.issues.some((i) => i.path[0] === "accept_terms");
      throw new HttpError(400, terms ? "terms_not_accepted" : "invalid_fields");
    }
    const f = parsed.data;

    const admin = createAdminClient();
    const { count, error: cErr } = await admin
      .from("signs")
      .select("id", { count: "exact", head: true })
      .eq("uploaded_by", user.id)
      .eq("status", "pending");
    if (cErr) throw cErr;
    if ((count ?? 0) >= UPLOAD_MAX_PENDING) throw new HttpError(429, "too_many_pending_uploads");

    let clean;
    try {
      clean = await cleanPhoto(Buffer.from(await photo.arrayBuffer()));
    } catch (e) {
      if (e instanceof PhotoRejected) throw new HttpError(422, e.code === "too_small" ? "photo_too_small" : "not_an_image");
      throw e;
    }

    const path = `uploads/${user.id}/${randomUUID()}.jpg`;
    const up = await admin.storage.from("signs").upload(path, clean.jpeg, { contentType: "image/jpeg" });
    if (up.error) throw up.error;
    const { data, error } = await admin
      .from("signs")
      .insert({
        storage_path: path,
        width: clean.width,
        height: clean.height,
        category: f.category,
        kind: f.kind,
        location: f.location ?? null,
        license: "contributor-licence",
        author: "Lingua learner",
        uploaded_by: user.id,
        terms_version: UPLOAD_TERMS_VERSION,
        status: "pending",
      })
      .select("id")
      .single();
    if (error) {
      await admin.storage.from("signs").remove([path]);
      throw error;
    }
    log.info("photo_uploaded", { user: user.id, sign: data.id, kind: f.kind, w: clean.width, h: clean.height });
    return NextResponse.json({ id: data.id, status: "pending" }, { status: 201 });
  } catch (e) {
    return errorResponse(e, "/api/signs/upload");
  }
}
