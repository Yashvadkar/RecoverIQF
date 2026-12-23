"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { SelectField } from "@/components/ui/select";
import { TextareaField } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { resolveDisputeSchema } from "@/features/manager/schemas";
import { createClient } from "@/lib/supabase/client";

export function ResolveDisputeDialog({ disputeId }: { disputeId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [outcome, setOutcome] = React.useState<"resolved" | "rejected">("resolved");
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = resolveDisputeSchema.safeParse({ outcome, note });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid resolution.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { error: rpcErr } = await supabase.rpc("resolve_dispute", {
      p_dispute_id: disputeId,
      p_outcome: parsed.data.outcome,
      p_note: parsed.data.note,
    });
    setSubmitting(false);

    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }

    toast({ title: `Dispute ${parsed.data.outcome}`, tone: "success" });
    setOpen(false);
    setNote("");
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <CheckSquare className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Resolve</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resolve dispute</DialogTitle>
          <DialogDescription>
            Record your decision and a required resolution note.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <SelectField
            label="Outcome"
            value={outcome}
            onValueChange={(v) => setOutcome(v as "resolved" | "rejected")}
            options={[
              { value: "resolved", label: "Resolved" },
              { value: "rejected", label: "Rejected" },
            ]}
          />
          <TextareaField
            label="Resolution note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            required
          />
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" aria-busy={submitting} disabled={submitting}>
              {submitting ? "Saving..." : "Submit decision"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
