import { SttError } from "./types";

// Why a provider call failed, in terms the UI can act on. Never carries audio, text, keys or the provider's message.
export type SttReason =
  | "audio_too_long"          // provider limit: 30 seconds per request
  | "audio_unreadable"        // empty, truncated or corrupt file
  | "audio_type"              // the file type was not accepted
  | "audio_too_large"         // payload too large (HTTP 413)
  | "provider_request_error"  // our request was wrong (model, mode, language or other parameter): not the user's audio
  | "provider_auth"           // our API key was refused
  | "provider_quota"          // provider credits exhausted
  | "rate_limited"
  | "provider_error";         // provider-side 5xx

export type ProviderDiag = { status: number; code: string; request_id: string | null };

export class SttDiagnosticError extends SttError {
  constructor(
    kind: ConstructorParameters<typeof SttError>[0],
    message: string,
    public reason: SttReason,
    public provider: ProviderDiag,
  ) {
    super(kind, message);
  }
}
