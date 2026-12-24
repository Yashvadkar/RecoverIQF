"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft } from "lucide-react";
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
import type { AgentWorkloadRow } from "@/features/manager/queries";
import { reassignSchema } from "@/features/manager/schemas";
import { createClient } from "@/lib/supabase/client";

interface ReassignDialogProps {
  caseId: string;
  branchId: string | null;
  currentAgentId: string | null;
  agents: AgentWorkloadRow[];
  triggerLabel?: string;
}

export function ReassignDialog({
  caseId,
  branchId,
  currentAgentId,
  agents,
  triggerLabel = "Reassign",
}: ReassignDialogProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [agentId, setAgentId] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const eligibleAgents = React.useMemo(
    () =>
      agents.filter((a) => {
        if (!a.agent_id || a.agent_id === currentAgentId) return false;
        if (branchId && a.branch_id !== branchId) return false;
        const active = a.active_cases ?? 0;
        const max = a.max_active_cases ?? 0;
        return active < max;
      }),
    [agents, branchId, currentAgentId]
  );

  const target = eligibleAgents.find((agent) => agent.agent_id === agentId);
  const current = target?.active_cases ?? 0;
  const capacity = target?.max_active_cases ?? 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !target) return;
    setError(null);
    const parsed = reassignSchema.safeParse({ agentId, reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid reassignment.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { error: rpcErr } = await supabase.rpc("reassign_case", {
      p_case_id: caseId,
      p_agent_id: parsed.data.agentId,
      p_reason: parsed.data.reason,
    });
    setSubmitting(false);

    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }

    toast({ title: "Case reassigned", tone: "success" });
    setOpen(false);
    setAgentId("");
    setReason("");
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <ArrowRightLeft className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{triggerLabel}</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reassign case</DialogTitle>
          <DialogDescription>
            Select an available agent in the same branch under capacity.
          </DialogDescription>
        </DialogHeader>

        {eligibleAgents.length === 0 ? (
          <p className="text-body-sm text-muted-foreground">
            No agents in this branch are currently under capacity.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <SelectField
              label="Target agent"
              value={agentId}
              onValueChange={setAgentId}
              options={eligibleAgents.map((a) => ({
                value: a.agent_id ?? "",
                label: `${a.full_name ?? "Agent"} (${a.active_cases ?? 0}/${a.max_active_cases ?? 0})`,
              }))}
              required
            />
            {target && (
              <div role="status" className="space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-sm">
                <p className="font-medium">Projected workload for {target.full_name ?? "target agent"}</p>
                <progress aria-label="Projected workload" max={capacity} value={current + 1} className="block h-2 w-full accent-primary" />
                <p className="tabular-nums">{current} → {current + 1} of {capacity} active cases · {capacity - current - 1} slots left</p>
              </div>
            )}
            <TextareaField
              minLength={3}
              maxLength={500}
              label="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this case is being reassigned..."
              required
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="submit" aria-busy={submitting} disabled={submitting || !target}>
                {submitting ? "Reassigning..." : "Confirm reassignment"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
