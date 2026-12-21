import "server-only";
import { SttError, type SpeechProvider } from "./types";
import { SttDiagnosticError, type ProviderDiag } from "./diagnostics";
import { classifyProviderError, cleanType, safeCode, safeId } from "./sarvam-errors";

const ENDPOINT = "https://api.sarvam.ai/speech-to-text";

export const sarvamProvider: SpeechProvider = {
  name: "sarvam",
  async transcribe({ audio, filename, language }) {
    const key = process.env.SARVAM_API_KEY;
    if (!key) throw new SttError("unavailable", "SARVAM_API_KEY is not set");

    const form = new FormData();
    // Same bytes, but with the bare content type ("audio/webm", not "audio/webm;codecs=opus").
    form.append("file", new Blob([audio], { type: cleanType(audio.type) }), filename);
    form.append("language_code", language);
    // No model or mode sent: the API defaults give a plain transcript in the speaker's own language and script.

    let res: Response;
    try {
      res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "api-subscription-key": key },
        body: form,
        cache: "no-store",
        signal: AbortSignal.timeout(25_000),
      });
    } catch {
      throw new SttError("unavailable", "Speech service did not respond");
    }

    const body = (await res.json().catch(() => null)) as {
      transcript?: string;
      language_code?: string | null;
      error?: { code?: string; message?: string; request_id?: string };
      detail?: unknown;
    } | null;

    if (!res.ok) {
      const provider: ProviderDiag = {
        status: res.status,
        code: safeCode(body?.error?.code),
        request_id: safeId(body?.error?.request_id) ?? safeId(res.headers.get("x-request-id")),
      };
      // The message is read only to pick a category and is never logged or returned.
      const message = body?.error?.message ?? (typeof body?.detail === "string" ? body.detail : "");
      const { kind, reason } = classifyProviderError(res.status, provider.code, message);
      console.error("sarvam stt error", JSON.stringify({ ...provider, reason })); // status, code, request id, category
      throw new SttDiagnosticError(
        kind,
        kind === "rejected" ? "Audio could not be processed" : kind === "busy" ? "Speech service is busy" : "Speech service error",
        reason,
        provider,
      );
    }

    const text = (body?.transcript ?? "").trim();
    if (!text) throw new SttError("no_speech", "No speech detected");
    return { text, language: body?.language_code ?? null };
  },
};
