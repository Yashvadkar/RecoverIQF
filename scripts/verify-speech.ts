// Checks how provider errors are classified and that diagnostics stay sanitized. No network, no database.
import { classifyProviderError, cleanType, safeCode, safeId } from "../src/lib/speech/sarvam-errors";

let failed = false;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
};
const is = (status: number, code: string, message: string, kind: string, reason: string) => {
  const r = classifyProviderError(status, code, message);
  return r.kind === kind && r.reason === reason;
};

// the four documented 400 causes for POST /speech-to-text
check("30-second limit is audio_too_long (rejected)", is(400, "invalid_request_error", "Audio duration exceeds the maximum limit of 30 seconds", "rejected", "audio_too_long"));
check("a corrupt or empty file is audio_unreadable (rejected)", is(400, "invalid_request_error", "Failed to read the file, please check the audio format", "rejected", "audio_unreadable"));
check("a bad content type is audio_type (rejected)", is(400, "invalid_request_error", "Invalid file type: audio/webm;codecs=opus", "rejected", "audio_type"));
check("a bad language_code is our request error, not the user's audio", is(400, "invalid_request_error", "language_code 'xx-YY' is not supported", "unavailable", "provider_request_error"));
check("a bad model or mode is our request error", is(400, "invalid_request_error", "Invalid mode 'x'", "unavailable", "provider_request_error"));
check("an undocumented 400 is NOT blamed on the audio", is(400, "invalid_request_error", "something new", "unavailable", "provider_request_error"));
check("a 422 with an unknown message is not blamed on the audio", is(422, "unprocessable_entity_error", "business rule failed", "unavailable", "provider_request_error"));
check("an empty message is handled", is(400, "unknown", "", "unavailable", "provider_request_error"));
check("413 is audio_too_large (rejected)", is(413, "invalid_request_error", "", "rejected", "audio_too_large"));
check("403 is a provider_auth problem, not the user's", is(403, "invalid_api_key_error", "", "unavailable", "provider_auth"));
check("402 is provider_quota", is(402, "insufficient_quota_error", "", "unavailable", "provider_quota"));
check("the quota code wins over the status", is(429, "insufficient_quota_error", "", "unavailable", "provider_quota"));
check("429 is busy", is(429, "rate_limit_exceeded_error", "", "busy", "rate_limited"));
check("500 and 503 are provider_error (unavailable)", is(500, "", "", "unavailable", "provider_error") && is(503, "", "", "unavailable", "provider_error"));

// content type clean-up
check("webm with a codec parameter is cleaned", cleanType("audio/webm;codecs=opus") === "audio/webm");
check("spaces and case are normalised", cleanType(" Audio/OGG ; codecs=opus ") === "audio/ogg");
check("video/webm and video/mp4 are sent as audio", cleanType("video/webm") === "audio/webm" && cleanType("video/mp4;codecs=avc1") === "audio/mp4");
check("an empty type falls back to audio/webm", cleanType("") === "audio/webm");
check("other audio types are unchanged", cleanType("audio/wav") === "audio/wav" && cleanType("audio/mpeg") === "audio/mpeg");

// diagnostics stay sanitized
check("a normal error code passes through", safeCode("invalid_request_error") === "invalid_request_error");
check("a hostile or odd error code becomes 'unknown'", safeCode("<script>x</script>") === "unknown" && safeCode({ a: 1 }) === "unknown" && safeCode("x".repeat(80)) === "unknown");
check("a normal request id passes through", safeId("20261109_2de03176-6afa-4fee-bcd9-972b5") === "20261109_2de03176-6afa-4fee-bcd9-972b5");
check("a request id with spaces, quotes or newlines is dropped", safeId("a b") === null && safeId('a"b') === null && safeId("a\nb") === null && safeId("x".repeat(101)) === null);
const out = JSON.stringify(classifyProviderError(400, "invalid_request_error", "Invalid file type: SECRET-PATIENT-NAME.webm"));
check("the provider message never appears in the result", !out.includes("SECRET"));

console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
process.exit(failed ? 1 : 0);
