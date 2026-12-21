// Pure helpers (no secrets, no network) so the mapping can be tested without the provider.
import type { SttReason } from "./diagnostics";

export type SttKind = "rejected" | "busy" | "unavailable";

// Sarvam documents these 400 causes for POST /speech-to-text. Only the matched category is kept, never the message.
export function classify400(message: string): SttReason {
  if (/exceeds the maximum limit of 30 seconds/i.test(message)) return "audio_too_long";
  if (/failed to read the file/i.test(message)) return "audio_unreadable";
  if (/invalid file type/i.test(message)) return "audio_type";
  return "provider_request_error"; // invalid model, mode, language_code, keyterms, or anything undocumented
}

export function classifyProviderError(status: number, code: string, message: string): { kind: SttKind; reason: SttReason } {
  if (status === 413) return { kind: "rejected", reason: "audio_too_large" };
  if (status === 400 || status === 422) {
    const reason = classify400(message);
    // A bad request on our side is not the user's audio, so it must not read as "audio rejected".
    return { kind: reason === "provider_request_error" ? "unavailable" : "rejected", reason };
  }
  if (status === 402 || code === "insufficient_quota_error") return { kind: "unavailable", reason: "provider_quota" };
  if (status === 403) return { kind: "unavailable", reason: "provider_auth" };
  if (status === 429 || code === "rate_limit_exceeded_error") return { kind: "busy", reason: "rate_limited" };
  return { kind: "unavailable", reason: "provider_error" };
}

// Browsers label recordings like "audio/webm;codecs=opus". Send the bare type to the provider's file-type check.
export function cleanType(type: string): string {
  const base = type.split(";")[0].trim().toLowerCase();
  if (base === "video/webm") return "audio/webm";
  if (base === "video/mp4") return "audio/mp4";
  return base || "audio/webm";
}

export const safeCode = (c: unknown): string => (typeof c === "string" && /^[a-z0-9_]{1,64}$/i.test(c) ? c : "unknown");
export const safeId = (c: unknown): string | null => (typeof c === "string" && /^[A-Za-z0-9._:-]{1,100}$/.test(c) ? c : null);
