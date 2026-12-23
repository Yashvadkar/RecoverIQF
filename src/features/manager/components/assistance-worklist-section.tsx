"use client";

import * as React from "react";
import Link from "next/link";
import { HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { TextareaField } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { formatDateTimeIST, formatINR } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

interface AssistanceItem {
  id: string;
  case_id: string;
  kind: "callback" | "hardship" | "extension" | "settlement";
  status: "open" | "in_progress" | "resolved" | "declined";
  note: string | null;
  preferred_window: string | null;
  created_at: string;
  resolved_at: string | null;
  resolution_note: string | null;
  account_masked: string | null;
  masked_name: string | null;
  city: string | null;
  amount_remaining: number | null;
  dpd: number | null;
}

export function AssistanceWorklistSection() {
  const { toast } = useToast();
  const [items, setItems] = React.useState<AssistanceItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [pendingAction, setPendingAction] = React.useState<{ id: string; action: string } | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("assistance_worklist" as never)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30);
      setItems((data as unknown as AssistanceItem[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function init() {
      const supabase = createClient();
      const { data } = await supabase
        .from("assistance_worklist" as never)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30);
      if (!active) return;
      setItems((data as unknown as AssistanceItem[]) ?? []);
      setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function handleResolve(
    id: string,
    status: "in_progress" | "resolved" | "declined"
  ) {
    const note = (notes[id] ?? "").trim();
    if ((status === "resolved" || status === "declined") && note.length < 5) {
      toast({
        tone: "error",
        title: "Resolution note required (5–500 characters)",
      });
      return;
    }
    setPendingAction({ id, action: status });
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc(
        "resolve_assistance_request" as never,
        {
          p_id: id,
          p_status: status,
          p_note: note || null,
        } as never
      );
      if (error) {
        toast({ tone: "error", title: error.message });
        return;
      }
      toast({ tone: "success", title: `Request marked ${status.replaceAll("_", " ")}` });
      await load();
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="text-title text-foreground">Borrower help requests</h2>
      {loading ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Loading assistance requests…
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          icon={HelpCircle}
          message="No borrower help requests in your queue."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => {
            const isOpen = item.status === "open" || item.status === "in_progress";
            return (
              <Card key={item.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs font-medium capitalize">
                        {item.kind}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs capitalize">
                        {item.status.replaceAll("_", " ")}
                      </span>
                      <Link
                        href={`/manager/cases/${item.case_id}`}
                        className="text-caption font-medium text-primary hover:underline"
                      >
                        {item.masked_name ?? "Case"} ({item.account_masked ?? ""})
                      </Link>
                    </div>
                    <span className="text-caption text-muted-foreground tabular-nums">
                      {formatDateTimeIST(item.created_at)}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-caption text-muted-foreground">
                    {item.city ?? "—"} · {formatINR(item.amount_remaining ?? 0)} ·{" "}
                    {item.dpd ?? 0} DPD
                    {item.preferred_window ? ` · Preferred: ${item.preferred_window}` : ""}
                  </p>
                  {item.note ? (
                    <p className="text-sm text-foreground">{item.note}</p>
                  ) : null}
                  {item.resolution_note ? (
                    <p className="text-caption text-muted-foreground">
                      Resolution: {item.resolution_note}
                    </p>
                  ) : null}
                  {isOpen ? (
                    <div className="space-y-2 border-t border-border pt-3">
                      <TextareaField
                        label="Resolution note"
                        placeholder="Resolution note (5–500 chars required to resolve or decline)"
                        value={notes[item.id] ?? ""}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                          setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                      />
                      <div className="flex flex-wrap gap-2">
                        {item.status === "open" ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            aria-busy={pendingAction?.id === item.id && pendingAction.action === "in_progress"} disabled={pendingAction?.id === item.id}
                            onClick={() => handleResolve(item.id, "in_progress")}
                          >
                            Mark in progress
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          aria-busy={pendingAction?.id === item.id && pendingAction.action === "resolved"} disabled={pendingAction?.id === item.id}
                          onClick={() => handleResolve(item.id, "resolved")}
                        >
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          aria-busy={pendingAction?.id === item.id && pendingAction.action === "declined"} disabled={pendingAction?.id === item.id}
                          onClick={() => handleResolve(item.id, "declined")}
                        >
                          Decline
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
