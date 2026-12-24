"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { TextareaField } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import type { WeightProposalRow } from "@/features/manager/queries";
import { reviewWeightProposalSchema } from "@/features/manager/schemas";
import { formatDateTimeIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

export function LearningLoopClient({
  proposals,
}: {
  proposals: WeightProposalRow[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [changedOnly, setChangedOnly] = React.useState(false);
  const [proposing, setProposing] = React.useState(false);
  const [pendingAction, setPendingAction] = React.useState<{ id: string; action: string } | null>(null);
  const [notes, setNotes] = React.useState<Record<string, string>>({});

  const handlePropose = async () => {
    setProposing(true);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("propose_risk_weights");
    setProposing(false);

    if (error) {
      toast({ title: "Proposal failed", description: error.message, tone: "error" });
      return;
    }

    const res = data as { result?: string } | null;
    if (res?.result === "insufficient_data") {
      toast({
        title: "Not enough outcomes yet",
        description: "At least 10 recovered and 10 unrecovered cases are required.",
        tone: "info",
      });
    } else if (res?.result === "pending_exists") {
      toast({ title: "A pending proposal already exists", tone: "info" });
    } else if (res?.result === "no_change") {
      toast({ title: "No weight changes recommended", tone: "info" });
    } else {
      toast({ title: "Weight proposal created", tone: "success" });
    }
    router.refresh();
  };

  const handleReview = async (
    id: string,
    decision: "approved" | "rejected"
  ) => {
    const parsed = reviewWeightProposalSchema.safeParse({
      decision,
      note: notes[id] ?? "",
    });
    if (!parsed.success) {
      toast({
        title: "Review note required",
        description: parsed.error.issues[0]?.message,
        tone: "error",
      });
      return;
    }

    setPendingAction({ id, action: decision });
    const supabase = createClient();
    const { error } = await supabase.rpc("review_weight_proposal", {
      p_id: id,
      p_decision: parsed.data.decision,
      p_note: parsed.data.note,
    });
    setPendingAction(null);

    if (error) {
      toast({ title: "Review failed", description: error.message, tone: "error" });
      return;
    }

    toast({ title: `Proposal ${decision}`, tone: "success" });
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input className="size-4 accent-primary" type="checkbox" checked={changedOnly}
            onChange={e => setChangedOnly(e.target.checked)} />
          Only show changed factors
        </label>
        <Button onClick={handlePropose} aria-busy={proposing} disabled={proposing}>
          <SlidersHorizontal className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{proposing ? "Checking outcomes..." : "Propose weight update"}</span>
        </Button>
      </div>

      {proposals.length === 0 ? (
        <EmptyState
          icon={SlidersHorizontal}
          message="Not enough outcomes yet or no weight proposals generated."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {proposals.map((p) => {
            const currentW = (p.current_weights ?? {}) as Record<string, number>;
            const proposedW = (p.proposed_weights ?? {}) as Record<string, number>;
            const factors = Object.keys({ ...currentW, ...proposedW });
            const outcomes = p.metrics as { recovered_cases?: number; unrecovered_cases?: number };
            const changed = factors.filter(f => currentW[f] !== proposedW[f]);
            const isPending = p.status === "pending";

            return (
              <Card key={p.id}>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle>Weight proposal</CardTitle>
                    <p className="text-caption text-muted-foreground">
                      Created {formatDateTimeIST(p.created_at)}
                    </p>
                  </div>
                  <StatusBadge
                    tone={
                      p.status === "approved"
                        ? "paid"
                        : p.status === "rejected"
                          ? "risk-critical"
                          : "risk-medium"
                    }
                    label={p.status}
                  />
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    <strong className="text-foreground">{changed.length} of {factors.length} weights changed</strong>
                    {typeof outcomes.recovered_cases === "number" && typeof outcomes.unrecovered_cases === "number" &&
                      ` · Based on ${outcomes.recovered_cases} recovered and ${outcomes.unrecovered_cases} unrecovered cases`}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {(changedOnly ? changed : factors).map((f) => (
                      <div
                        key={f}
                        className="rounded-lg border border-border bg-muted/30 p-3 text-sm"
                      >
                        <p className="font-medium capitalize">
                          {f.replaceAll("_", " ")}
                        </p>
                        <p className="mt-1 text-caption text-muted-foreground tabular-nums">
                          {currentW[f] ?? 0} →{" "}
                          <span className="font-semibold text-foreground">
                            {proposedW[f] ?? 0}
                          </span>
                          {changed.includes(f) && (
                            <span className="ml-2 rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                              {proposedW[f] > currentW[f] && "+"}{(proposedW[f] ?? 0) - (currentW[f] ?? 0)}
                            </span>
                          )}
                        </p>
                      </div>
                    ))}
                  </div>

                  {isPending ? (
                    <div className="space-y-3 border-t border-border pt-3">
                      <TextareaField
                        label="Review note"
                        minLength={3}
                        maxLength={1000}
                        value={notes[p.id] ?? ""}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        placeholder="Required reason for approving or rejecting..."
                        required
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          aria-busy={pendingAction?.id === p.id && pendingAction.action === "approved"} disabled={pendingAction?.id === p.id}
                          onClick={() => handleReview(p.id, "approved")}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="destructive"
                          aria-busy={pendingAction?.id === p.id && pendingAction.action === "rejected"} disabled={pendingAction?.id === p.id}
                          onClick={() => handleReview(p.id, "rejected")}
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ) : p.review_note ? (
                    <p className="break-words text-sm text-muted-foreground">
                      {p.reviewed_at && <span className="block">Reviewed {formatDateTimeIST(p.reviewed_at)}</span>}
                      Review note: {p.review_note}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
