"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  IndianRupee,
  MapPin,
  Mic,
  Phone,
} from "lucide-react";
import { collectPayment } from "@/app/actions/payments";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input";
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
import {
  CALL_OUTCOMES,
  VISIT_OUTCOMES,
  callLogSchema,
  collectPaymentSchema,
  disputeSchema,
  noteSchema,
  promiseSchema,
  visitSchema,
} from "@/features/cases/schemas";
import { getContactAvailability } from "@/features/cases/contact-rules";
import { useRealtimeTable } from "@/hooks/use-realtime-table";
import { checkCollectAmount } from "@/lib/collect-limit";
import { formatINR } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { VoiceRecorderSheet } from "./voice-recorder-sheet";

type ActiveSheet =
  | null
  | "visit"
  | "call"
  | "note"
  | "promise"
  | "dispute"
  | "payment";

interface CaseActionSheetsProps {
  caseId: string;
  agentId: string;
  status: string;
  amountRemaining: number;
  overdueAmount: number;
  contactsToday: number;
  contactCap: number;
  preferredLanguage: string;
}

export function CaseActionSheets({
  caseId,
  agentId,
  status,
  amountRemaining,
  overdueAmount,
  contactsToday,
  contactCap,
  preferredLanguage,
}: CaseActionSheetsProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [activeSheet, setActiveSheet] = React.useState<ActiveSheet>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  // Visit state
  const [visitOutcome, setVisitOutcome] = React.useState<string>("met_borrower");
  const [coords, setCoords] = React.useState<{
    lat: number;
    lng: number;
    accuracy_m: number;
  } | null>(null);
  const [gpsStatus, setGpsStatus] = React.useState<string>("");

  // Call state
  const [callOutcome, setCallOutcome] = React.useState<string>("connected");
  const [callDuration, setCallDuration] = React.useState<string>("60");

  // Note state
  const [noteBody, setNoteBody] = React.useState<string>("");
  const [noteLang, setNoteLang] = React.useState<string>(
    ["en", "hi", "mr", "kn", "gu"].includes(preferredLanguage)
      ? preferredLanguage
      : "en"
  );

  // Promise state
  const [promiseDate, setPromiseDate] = React.useState<string>("");
  const [promiseAmount, setPromiseAmount] = React.useState<string>(
    String(Math.max(1, Math.round(amountRemaining)))
  );

  // Dispute state
  const [disputeReason, setDisputeReason] = React.useState<string>("");

  // Payment state
  const [payAmount, setPayAmount] = React.useState<string>(
    String(amountRemaining)
  );
  const payLimitCheck = checkCollectAmount(Number(payAmount), amountRemaining);
  const [paymentLink, setPaymentLink] = React.useState<{
    shortUrl: string;
    qrDataUrl: string;
    amount: number;
  } | null>(null);
  const [paymentConfirmed, setPaymentConfirmed] = React.useState(false);
  const [voiceOpen, setVoiceOpen] = React.useState(false);

  const contactCheck = getContactAvailability({
    status,
    contactsToday,
    contactCap,
  });
  const isClosed = status === "paid" || status === "closed";

  // Realtime updates for case & payments
  useRealtimeTable<{ id: string; status: string }>({
    table: "cases",
    event: "UPDATE",
    filter: `id=eq.${caseId}`,
    onChange: (payload) => {
      if (payload.new && "status" in payload.new && payload.new.status === "paid") {
        setPaymentConfirmed(true);
        toast({
          title: "Payment confirmed",
          description: "Case status updated to Paid.",
          tone: "success",
        });
      }
      router.refresh();
    },
  });

  useRealtimeTable<{ id: string; status: string }>({
    table: "payments",
    event: "*",
    filter: `case_id=eq.${caseId}`,
    onChange: (payload) => {
      if (payload.new && "status" in payload.new && payload.new.status === "confirmed") {
        setPaymentConfirmed(true);
        toast({
          title: "Payment received",
          description: "Receipt is now available in the Payments tab.",
          tone: "success",
        });
      }
      router.refresh();
    },
  });

  const openSheet = (sheet: ActiveSheet) => {
    setFormError(null);
    setActiveSheet(sheet);
    if (sheet === "visit") {
      setGpsStatus("Acquiring GPS location...");
      if (typeof navigator !== "undefined" && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setCoords({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy_m: pos.coords.accuracy,
            });
            setGpsStatus(
              `Location captured (±${Math.round(pos.coords.accuracy)} m)`
            );
          },
          (err) => {
            setCoords(null);
            setGpsStatus(
              err.code === err.PERMISSION_DENIED
                ? "Location permission denied. Enable GPS to check in."
                : "Unable to acquire GPS location."
            );
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      } else {
        setGpsStatus("Geolocation is not supported on this device.");
      }
    }
  };

  const handleVisitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!coords) {
      setFormError("GPS coordinates are required for a field check-in.");
      return;
    }

    const parsed = visitSchema.safeParse({
      outcome: visitOutcome,
      lat: coords.lat,
      lng: coords.lng,
      accuracy_m: coords.accuracy_m,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid visit details.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.from("visits").insert({
      id: crypto.randomUUID(),
      case_id: caseId,
      agent_id: agentId,
      checked_in_at: new Date().toISOString(),
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      accuracy_m: parsed.data.accuracy_m,
      outcome: parsed.data.outcome,
    });
    setSubmitting(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    toast({ title: "Visit logged", tone: "success" });
    setActiveSheet(null);
    router.refresh();
  };

  const handleCallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = callLogSchema.safeParse({
      outcome: callOutcome,
      duration_s: Number.parseInt(callDuration, 10),
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid call details.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.from("call_logs").insert({
      id: crypto.randomUUID(),
      case_id: caseId,
      agent_id: agentId,
      called_at: new Date().toISOString(),
      duration_s: parsed.data.duration_s,
      outcome: parsed.data.outcome,
    });
    setSubmitting(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    toast({ title: "Call logged", tone: "success" });
    setActiveSheet(null);
    router.refresh();
  };

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = noteSchema.safeParse({
      body: noteBody,
      language: noteLang,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid note.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.from("borrower_notes").insert({
      id: crypto.randomUUID(),
      case_id: caseId,
      agent_id: agentId,
      body: parsed.data.body,
      language: parsed.data.language,
      source: "typed",
      recorded_at: new Date().toISOString(),
    });
    setSubmitting(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    toast({ title: "Note saved", tone: "success" });
    setNoteBody("");
    setActiveSheet(null);
    router.refresh();
  };

  const handlePromiseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = promiseSchema.safeParse({
      promised_date: promiseDate,
      promised_amount: Number(promiseAmount),
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid promise details.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.from("promises_to_pay").insert({
      id: crypto.randomUUID(),
      case_id: caseId,
      promised_date: parsed.data.promised_date,
      promised_amount: parsed.data.promised_amount,
      created_by: agentId,
    });
    setSubmitting(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    toast({ title: "Promise recorded", tone: "success" });
    setActiveSheet(null);
    router.refresh();
  };

  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = disputeSchema.safeParse({ reason: disputeReason });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid dispute reason.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.from("disputes").insert({
      id: crypto.randomUUID(),
      case_id: caseId,
      raised_by: agentId,
      reason: parsed.data.reason,
    });
    setSubmitting(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    toast({ title: "Dispute raised", tone: "success" });
    setDisputeReason("");
    setActiveSheet(null);
    router.refresh();
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = collectPaymentSchema.safeParse({ amount: Number(payAmount) });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid amount.");
      return;
    }

    setSubmitting(true);
    const res = await collectPayment(caseId, parsed.data.amount);
    if (!res.ok) {
      setSubmitting(false);
      setFormError(res.error);
      return;
    }

    try {
      const qrDataUrl = await QRCode.toDataURL(res.shortUrl, {
        width: 220,
        margin: 1,
      });
      setPaymentLink({
        shortUrl: res.shortUrl,
        qrDataUrl,
        amount: res.amount,
      });
      setPaymentConfirmed(false);
    } catch {
      setFormError("Payment link created, but QR rendering failed.");
    }
    setSubmitting(false);
  };

  return (
    <div className="flex flex-col gap-3">
      {!contactCheck.allowed && contactCheck.reason ? (
        <div
          role="status"
          className="rounded-xl border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-body-sm text-warning-ink"
        >
          {contactCheck.reason}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Button
          size="field"
          disabled={!contactCheck.allowed}
          onClick={() => openSheet("visit")}
        >
          <MapPin className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Check in</span>
        </Button>

        <Button
          size="field"
          variant="outline"
          disabled={!contactCheck.allowed}
          onClick={() => openSheet("call")}
        >
          <Phone className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Log call</span>
        </Button>

        <Button
          size="field"
          variant="outline"
          disabled={isClosed}
          onClick={() => openSheet("note")}
        >
          <FileText className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Add note</span>
        </Button>

        <Button
          size="field"
          variant="outline"
          disabled={isClosed}
          onClick={() => setVoiceOpen(true)}
        >
          <Mic className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Voice note</span>
        </Button>

        <Button
          size="field"
          variant="outline"
          disabled={isClosed}
          onClick={() => openSheet("promise")}
        >
          <CalendarCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Promise</span>
        </Button>

        <Button
          size="field"
          variant="outline"
          disabled={isClosed}
          onClick={() => openSheet("dispute")}
        >
          <AlertTriangle className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Dispute</span>
        </Button>

        <Button
          size="field"
          variant="secondary"
          disabled={isClosed || amountRemaining <= 0}
          onClick={() => {
            setPaymentLink(null);
            setPaymentConfirmed(false);
            openSheet("payment");
          }}
        >
          <IndianRupee className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Collect</span>
        </Button>
      </div>

      {/* Visit Sheet */}
      <Sheet open={activeSheet === "visit"} onOpenChange={(o) => !o && setActiveSheet(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>GPS field check-in</SheetTitle>
            <SheetDescription>
              Records your current coordinates and visit outcome.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleVisitSubmit} className="space-y-4">
            <p className="rounded-lg border border-border bg-muted/50 p-3 text-body-sm text-foreground">
              {gpsStatus}
            </p>
            <SelectField
              label="Visit outcome"
              value={visitOutcome}
              onValueChange={setVisitOutcome}
              options={VISIT_OUTCOMES.map((o) => ({
                value: o,
                label: o.replaceAll("_", " "),
              }))}
            />
            {formError ? (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            ) : null}
            <SheetFooter>
              <Button type="submit" size="field" aria-busy={submitting} disabled={submitting || !coords}>
                {submitting ? "Saving..." : "Save check-in"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Call Sheet */}
      <Sheet open={activeSheet === "call"} onOpenChange={(o) => !o && setActiveSheet(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Log call</SheetTitle>
            <SheetDescription>Record the call outcome and duration.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCallSubmit} className="space-y-4">
            <SelectField
              label="Call outcome"
              value={callOutcome}
              onValueChange={setCallOutcome}
              options={CALL_OUTCOMES.map((o) => ({
                value: o,
                label: o.replaceAll("_", " "),
              }))}
            />
            <InputField
              label="Duration (seconds)"
              type="number"
              min={0}
              value={callDuration}
              onChange={(e) => setCallDuration(e.target.value)}
              required
            />
            {formError ? (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            ) : null}
            <SheetFooter>
              <Button type="submit" size="field" aria-busy={submitting} disabled={submitting}>
                {submitting ? "Saving..." : "Save call log"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Note Sheet */}
      <Sheet open={activeSheet === "note"} onOpenChange={(o) => !o && setActiveSheet(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Add typed note</SheetTitle>
            <SheetDescription>
              Record factual borrower conversation notes.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleNoteSubmit} className="space-y-4">
            <SelectField
              label="Language"
              value={noteLang}
              onValueChange={setNoteLang}
              options={[
                { value: "en", label: "English" },
                { value: "hi", label: "Hindi" },
                { value: "mr", label: "Marathi" },
                { value: "kn", label: "Kannada" },
                { value: "gu", label: "Gujarati" },
              ]}
            />
            <TextareaField
              label="Note"
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              maxLength={4000}
              required
            />
            {formError ? (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            ) : null}
            <SheetFooter>
              <Button type="submit" size="field" aria-busy={submitting} disabled={submitting}>
                {submitting ? "Saving..." : "Save note"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Promise Sheet */}
      <Sheet open={activeSheet === "promise"} onOpenChange={(o) => !o && setActiveSheet(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Record promise to pay</SheetTitle>
            <SheetDescription>
              Maximum {formatINR(overdueAmount)}. Only one open promise per case.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handlePromiseSubmit} className="space-y-4">
            <InputField
              label="Promised date"
              type="date"
              value={promiseDate}
              onChange={(e) => setPromiseDate(e.target.value)}
              required
            />
            <InputField
              label="Promised amount (INR)"
              type="number"
              min={1}
              max={Math.ceil(overdueAmount)}
              value={promiseAmount}
              onChange={(e) => setPromiseAmount(e.target.value)}
              required
            />
            {formError ? (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            ) : null}
            <SheetFooter>
              <Button type="submit" size="field" aria-busy={submitting} disabled={submitting}>
                {submitting ? "Saving..." : "Save promise"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Dispute Sheet */}
      <Sheet open={activeSheet === "dispute"} onOpenChange={(o) => !o && setActiveSheet(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Raise dispute</SheetTitle>
            <SheetDescription>
              Routed to your branch L2 manager for review.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleDisputeSubmit} className="space-y-4">
            <TextareaField
              label="Dispute reason"
              hint="Minimum 5 characters."
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              required
            />
            {formError ? (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            ) : null}
            <SheetFooter>
              <Button type="submit" size="field" variant="destructive" aria-busy={submitting} disabled={submitting}>
                {submitting ? "Submitting..." : "Raise dispute"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Collect Payment Sheet */}
      <Sheet open={activeSheet === "payment"} onOpenChange={(o) => !o && setActiveSheet(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Collect payment</SheetTitle>
            <SheetDescription>
              Remaining balance: {formatINR(amountRemaining)}.
            </SheetDescription>
          </SheetHeader>

          {!paymentLink ? (
            <form onSubmit={handlePaymentSubmit} className="space-y-4">
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <InputField
                    label="Amount (INR)"
                    type="number"
                    min={1}
                    max={amountRemaining}
                    value={payAmount}
                    onChange={(e) => {
                      setFormError(null);
                      setPayAmount(e.target.value);
                    }}
                    required
                  />
                </div>
                <span className="pb-2 text-sm text-muted-foreground whitespace-nowrap">
                  Remaining: Rs {amountRemaining}
                </span>
              </div>
              {!payLimitCheck.ok ? (
                <p role="alert" className="text-sm text-destructive">
                  {payLimitCheck.error}
                </p>
              ) : formError ? (
                <p role="alert" className="text-sm text-destructive">
                  {formError}
                </p>
              ) : null}
              <SheetFooter>
                <Button
                  type="submit"
                  size="field"
                  disabled={submitting || !payLimitCheck.ok}
                >
                  {submitting ? "Creating link..." : "Generate payment QR"}
                </Button>
              </SheetFooter>
            </form>
          ) : (
            <div className="flex flex-col items-center gap-4 text-center">
              {paymentConfirmed ? (
                <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-success/40 bg-success-soft p-3 text-sm font-semibold text-success-ink">
                  <CheckCircle2 className="size-5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Paid — receipt recorded</span>
                </div>
              ) : (
                <div className="w-full rounded-xl border border-warning/40 bg-warning-soft p-3 text-sm font-medium text-warning-ink">
                  Waiting for payment confirmation
                </div>
              )}

              <p className="text-title tabular-nums">
                {formatINR(paymentLink.amount)}
              </p>

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={paymentLink.qrDataUrl}
                alt="Payment QR code"
                width={220}
                height={220}
                className="rounded-xl border border-border bg-white p-2"
              />

              <div className="flex w-full flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="field"
                  onClick={async () => {
                    await navigator.clipboard.writeText(paymentLink.shortUrl);
                    toast({ title: "Payment link copied", tone: "success" });
                  }}
                >
                  <Copy className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Copy payment link</span>
                </Button>

                {paymentLink.shortUrl.startsWith("https://") ? (
                  <Button asChild variant="secondary" size="field">
                    <a
                      href={paymentLink.shortUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>Open payment page</span>
                    </a>
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <VoiceRecorderSheet
        open={voiceOpen}
        onOpenChange={setVoiceOpen}
        caseId={caseId}
        agentId={agentId}
        preferredLanguage={preferredLanguage}
        onSwitchToTyped={() => openSheet("note")}
      />
    </div>
  );
}
