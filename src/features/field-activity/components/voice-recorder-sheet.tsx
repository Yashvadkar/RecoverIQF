"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoDataBadge } from "@/components/ui/demo-badge";
import { SelectField } from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { TextareaField } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { offlineDb } from "@/lib/offline/db";
import { createClient } from "@/lib/supabase/client";

const MAX_RECORD_SECONDS = 29;
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

interface VoiceRecorderSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  caseId: string;
  agentId: string;
  preferredLanguage: string;
  onSwitchToTyped?: () => void;
}

export function VoiceRecorderSheet({
  open,
  onOpenChange,
  caseId,
  agentId,
  preferredLanguage,
  onSwitchToTyped,
}: VoiceRecorderSheetProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [language, setLanguage] = React.useState<string>(
    ["en", "hi", "mr", "kn", "gu"].includes(preferredLanguage)
      ? preferredLanguage
      : "unknown"
  );
  const [recording, setRecording] = React.useState(false);
  const [elapsed, setElapsed] = React.useState(0);
  const [transcribing, setTranscribing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [transcript, setTranscript] = React.useState("");
  const [detectedLanguage, setDetectedLanguage] = React.useState("en");
  const [isMockProvider, setIsMockProvider] = React.useState(false);
  const [recordedAt, setRecordedAt] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<number | null>(null);

  const stopTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      stopTimer();
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      setRecording(false);
      setElapsed(0);
    }
    onOpenChange(nextOpen);
  };

  const handleAudioReady = async (blob: Blob, capturedAt: string) => {
    if (blob.size === 0) {
      setError("Recording was empty. Please try again.");
      return;
    }
    if (blob.size > MAX_AUDIO_BYTES) {
      setError("Audio clip exceeds 2 MB limit. Record a shorter clip.");
      return;
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await offlineDb.pendingAudio.put({
        id: crypto.randomUUID(),
        case_id: caseId,
        language,
        recorded_at: capturedAt,
        blob,
        status: "pending",
      });
      toast({
        title: "Transcription pending",
        description: "Clip saved offline and will transcribe when back online.",
        tone: "info",
      });
      onOpenChange(false);
      return;
    }

    setTranscribing(true);
    setError(null);
    try {
      const formData = new FormData();
      const ext = blob.type.includes("mp4") ? "m4a" : "webm";
      formData.append("audio", blob, `note.${ext}`);
      formData.append("language", language);

      const res = await fetch("/api/notes/transcribe", {
        method: "POST",
        body: formData,
      });

      const body = (await res.json()) as {
        text?: string;
        language?: string;
        provider?: "sarvam" | "mock" | { status?: number; code?: string; request_id?: string };
        error?: string;
        reason?: string;
      };

      if (!res.ok) {
        const refId =
          typeof body.provider === "object" && body.provider?.request_id
            ? ` (Ref: ${body.provider.request_id})`
            : "";
        let msg = "Transcription unavailable right now. You can type the note instead.";
        if (body.error === "no_speech") {
          msg = "No speech detected in the recording.";
        } else if (body.error === "busy" || body.reason === "rate_limited" || body.error === "rate_limited") {
          msg = "Transcription service is busy. Please wait a moment and retry, or type the note.";
        } else if (body.reason === "audio_too_long") {
          msg = "Clip is over 30 seconds. Please record a shorter note.";
        } else if (body.reason === "audio_unreadable") {
          msg = "Audio was empty or unreadable. Please record again.";
        } else if (body.reason === "audio_type") {
          msg = "Unsupported audio format. Please record again or type the note.";
        } else if (body.reason === "audio_too_large") {
          msg = "Audio clip is too large (max 2 MB). Please record a shorter note.";
        } else if (body.reason === "provider_request_error") {
          msg = "Transcription failed due to a request error. Please type the note instead.";
        } else if (body.reason === "provider_auth" || body.reason === "provider_quota") {
          msg = "Transcription service is temporarily unavailable. Please type the note instead.";
        }
        setError(`${msg}${refId}`);
        setTranscribing(false);
        return;
      }

      setTranscript(body.text ?? "");
      setDetectedLanguage((body.language ?? "en").split("-")[0] || "en");
      setIsMockProvider(body.provider === "mock");
      setRecordedAt(capturedAt);
    } catch {
      setError("Network error while transcribing. You can type the note instead.");
    } finally {
      setTranscribing(false);
    }
  };

  const startRecording = async () => {
    setError(null);
    setTranscript("");
    setIsMockProvider(false);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      const startedAt = new Date().toISOString();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stopTimer();
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        void handleAudioReady(blob, startedAt);
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setElapsed(0);

      timerRef.current = window.setInterval(() => {
        setElapsed((prev) => {
          if (prev + 1 >= MAX_RECORD_SECONDS) {
            if (recorder.state !== "inactive") {
              recorder.stop();
            }
            return MAX_RECORD_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setError("Microphone permission denied or unavailable.");
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleSaveTranscript = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = transcript.trim();
    if (!trimmed) {
      setError("Transcript cannot be empty.");
      return;
    }

    const noteId = crypto.randomUUID();
    const when = recordedAt ?? new Date().toISOString();

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await offlineDb.pendingActions.put({
        id: noteId,
        kind: "note",
        case_id: caseId,
        recorded_at: when,
        payload: {
          body: trimmed,
          language: detectedLanguage,
          source: "voice",
          recorded_at: when,
        },
        status: "pending",
      });
      toast({ title: "Voice note queued offline", tone: "info" });
      onOpenChange(false);
      return;
    }

    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { error: dbErr } = await supabase.from("borrower_notes").insert({
      id: noteId,
      case_id: caseId,
      agent_id: agentId,
      body: trimmed,
      language: detectedLanguage,
      source: "voice",
      recorded_at: when,
    });
    setSaving(false);

    if (dbErr) {
      setError(dbErr.message);
      return;
    }

    toast({ title: "Voice note saved", tone: "success" });
    setTranscript("");
    onOpenChange(false);
    router.refresh();
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Voice note</SheetTitle>
          <SheetDescription>
            Record up to 29 seconds. Review and edit the transcript before saving.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4">
          <SelectField
            label="Spoken language"
            value={language}
            onValueChange={setLanguage}
            disabled={recording || transcribing}
            options={[
              { value: "unknown", label: "Auto-detect" },
              { value: "en", label: "English" },
              { value: "hi", label: "Hindi" },
              { value: "mr", label: "Marathi" },
              { value: "kn", label: "Kannada" },
              { value: "gu", label: "Gujarati" },
            ]}
          />

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-3">
            <span className="text-sm font-medium tabular-nums">
              {recording
                ? `Recording: ${elapsed}s / ${MAX_RECORD_SECONDS}s`
                : transcribing
                  ? "Transcribing audio..."
                  : "Ready to record"}
            </span>
            {recording ? (
              <Button
                type="button"
                variant="destructive"
                size="field"
                onClick={stopRecording}
              >
                <Square className="size-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Stop</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="field"
                disabled={transcribing}
                onClick={startRecording}
              >
                <Mic className="size-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Record</span>
              </Button>
            )}
          </div>

          {error ? (
            <div className="space-y-2 rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger-ink">
              <p>{error}</p>
              {onSwitchToTyped ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onOpenChange(false);
                    onSwitchToTyped();
                  }}
                >
                  Type instead
                </Button>
              ) : null}
            </div>
          ) : null}

          {transcript || recordedAt ? (
            <form onSubmit={handleSaveTranscript} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption text-muted-foreground">
                  Review transcript before saving
                </span>
                {isMockProvider ? <DemoDataBadge label="Demo transcript" /> : null}
              </div>

              <TextareaField
                label="Transcript"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                maxLength={4000}
                required
              />

              <SheetFooter>
                <Button type="submit" size="field" aria-busy={saving} disabled={saving}>
                  {saving ? "Saving..." : "Save voice note"}
                </Button>
              </SheetFooter>
            </form>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
