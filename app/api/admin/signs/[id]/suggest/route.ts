/**
 * POST /api/admin/signs/:id/suggest
 * Runs Google Vision OCR (when GOOGLE_VISION_API_KEY is set) for tight
 * per-character outlines, then Claude's vision API to group them into words
 * with readings and meanings. Stores the suggestion on signs.ai_suggestion
 * for the admin tagging page. Needs ANTHROPIC_API_KEY. If OCR is not set up
 * or fails, Claude's own boxes are used (box_source "claude").
 */
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/server/log";
import { errorResponse, HttpError, requireAdmin } from "@/lib/server/db";
import { detectText, type OcrSymbol } from "@/lib/server/ocr";
import { linkCharacters, suggestTags, TaggingRefusedError } from "@/lib/server/tagging";

export const maxDuration = 120;

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await ctx.params;
    const admin = createAdminClient();
    const { data: sign, error } = await admin.from("signs").select("id, storage_path, width, height").eq("id", id).single();
    if (error || !sign) throw new HttpError(404, "sign_not_found");
    if (!sign.width || !sign.height) throw new HttpError(400, "sign_missing_dimensions");

    const { data: file, error: dlErr } = await admin.storage.from("signs").download(sign.storage_path);
    if (dlErr || !file) throw new HttpError(404, "image_not_found");
    const mediaType = (file.type || "image/jpeg") as "image/jpeg" | "image/png" | "image/webp";
    if (!["image/jpeg", "image/png", "image/webp"].includes(mediaType)) throw new HttpError(415, "unsupported_image_type");
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");

    const started = Date.now();
    let ocr: OcrSymbol[] | undefined;
    if (process.env.GOOGLE_VISION_API_KEY) {
      try {
        ocr = await detectText(base64);
      } catch (e) {
        log.warn("ocr_failed", { sign: sign.id, error: e instanceof Error ? e.message : String(e) });
      }
    }
    let suggestion;
    try {
      suggestion = await suggestTags({ base64, mediaType, width: sign.width, height: sign.height }, undefined, ocr);
    } catch (e) {
      log.warn("tagging_failed", { sign: sign.id, ms: Date.now() - started, refused: e instanceof TaggingRefusedError });
      if (e instanceof TaggingRefusedError) throw new HttpError(422, "tagging_refused");
      throw e;
    }

    const { data: chars } = await admin.from("characters").select("id, glyph");
    const glyphToId = new Map((chars ?? []).map((c: { id: string; glyph: string }) => [c.glyph, c.id]));
    const words = suggestion.words.map((w) => ({ ...w, ...linkCharacters(w.text, glyphToId) }));
    const stored = { ...suggestion, words };
    log.info("tagging_suggested", {
      sign: sign.id,
      ms: Date.now() - started,
      words: words.length,
      ocrSymbols: ocr?.length ?? 0,
      ocrWords: words.filter((w) => w.box_source === "ocr").length,
      missingChars: words.reduce((n, w) => n + w.missing.length, 0),
    });
    await admin.from("signs").update({ ai_suggestion: stored }).eq("id", sign.id);
    return NextResponse.json(stored);
  } catch (e) {
    return errorResponse(e, "/api/admin/signs/[id]/suggest");
  }
}
