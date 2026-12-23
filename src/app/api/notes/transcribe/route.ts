import { z } from "zod";
import { getProfile, type Role } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSpeechProvider } from "@/lib/speech";
import { SttDiagnosticError } from "@/lib/speech/diagnostics";
import { SttError, type SttLanguage } from "@/lib/speech/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 2 * 1024 * 1024;
const WINDOW_MINUTES = 10;
const MAX_PER_WINDOW = 30;

// Accepts our short codes (borrowers.preferred_language) and full BCP-47 codes.
const LANGS: Record<string, SttLanguage> = {
  en: "en-IN", "en-IN": "en-IN",
  hi: "hi-IN", "hi-IN": "hi-IN",
  mr: "mr-IN", "mr-IN": "mr-IN",
  kn: "kn-IN", "kn-IN": "kn-IN",
  gu: "gu-IN", "gu-IN": "gu-IN",
  unknown: "unknown",
};

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function authenticate(request: Request): Promise<{ id: string; role: Role } | null> {
  const bearer = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (bearer) {
    const admin = createAdminClient();
    const { data: { user } } = await admin.auth.getUser(bearer);
    if (!user) return null;
    const { data: p } = await admin.from("profiles").select("id, role, is_active").eq("id", user.id).maybeSingle();
    return p && p.is_active ? { id: p.id, role: p.role } : null;
  }
  const p = await getProfile();
  return p ? { id: p.id, role: p.role } : null;
}

export async function POST(request: Request) {
  const user = await authenticate(request);
  if (!user) return json({ error: "unauthorized" }, 401);
  if (user.role !== "agent") return json({ error: "forbidden" }, 403);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "invalid_form" }, 400);
  }

  const file = form.get("audio");
  if (!(file instanceof File)) return json({ error: "audio_required" }, 400);
  if (file.size === 0) return json({ error: "audio_empty" }, 400);
  if (file.size > MAX_BYTES) return json({ error: "audio_too_large" }, 413);
  if (!/^(audio\/|video\/(webm|mp4))/.test(file.type)) return json({ error: "unsupported_type" }, 415);

  const parsed = z.object({ language: z.string().default("unknown") })
    .safeParse({ language: form.get("language") ?? undefined });
  const lang = parsed.success ? LANGS[parsed.data.language] : undefined;
  if (!lang) return json({ error: "unsupported_language" }, 400);

  const admin = createAdminClient();
  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString();
  const { count, error: countErr } = await admin
    .from("transcriptions").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).gte("created_at", since);
  if (countErr) return json({ error: "unavailable" }, 503);
  if ((count ?? 0) >= MAX_PER_WINDOW) return json({ error: "rate_limited" }, 429);

  let provider;
  try {
    provider = getSpeechProvider();
  } catch {
    return json({ error: "unavailable" }, 503);
  }

  const ext = file.type.includes("webm") ? "webm" : file.type.includes("mp4") ? "m4a"
    : file.type.includes("ogg") ? "ogg" : file.type.includes("wav") ? "wav" : "audio";

  const log = async (status: "ok" | "error", extra: { language_detected?: string | null; chars?: number; error_code?: string }) => {
    const { error } = await admin.from("transcriptions").insert({
      user_id: user.id, provider: provider.name, language_requested: lang,
      audio_bytes: file.size, status, ...extra,
    });
    if (error) console.error("transcription log failed", error.message);
  };

  try {
    const result = await provider.transcribe({ audio: file, filename: `note.${ext}`, language: lang });
    await log("ok", { language_detected: result.language, chars: result.text.length });
    return json({
      text: result.text,
      language: result.language ?? (lang === "unknown" ? "und" : lang),
      provider: provider.name,
    });
  } catch (e) {
    const kind = e instanceof SttError ? e.kind : "unavailable";
    await log("error", { error_code: kind });
    const map = {
      rejected: [400, "audio_rejected"],
      busy: [503, "busy"],
      no_speech: [422, "no_speech"],
      unavailable: [502, "unavailable"],
    } as const;
    const [status, code] = map[kind];
    // Sanitized provider diagnostics only: a reason, HTTP status, error code and request id. Never audio, text or keys.
    const diag = e instanceof SttDiagnosticError ? { reason: e.reason, provider: e.provider } : {};
    return json({ error: code, ...diag }, status);
  }
}
