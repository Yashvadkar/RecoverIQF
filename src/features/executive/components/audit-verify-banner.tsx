"use client";

import * as React from "react";
import { AlertOctagon, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";

interface VerifyChainResult {
  ok: boolean;
  rows_total: number;
  legacy_rows: number;
  chain_rows: number;
  content_mismatches: number;
  broken_links: number;
  forks: number;
  genesis_rows: number;
  head: string | null;
  tail_matches_head: boolean;
}

export function AuditVerifyBanner() {
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<VerifyChainResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const handleVerify = async () => {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { data, error: rpcErr } = await supabase.rpc("verify_audit_chain");
    setLoading(false);

    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }

    setResult(data as unknown as VerifyChainResult);
  };

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-foreground">
            Hash-chain integrity
          </p>
          <p className="text-caption text-muted-foreground">
            Verify that no audit log entries have been altered or unlinked.
          </p>
        </div>
        <Button onClick={handleVerify} aria-busy={loading} disabled={loading}>
          <ShieldCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{loading ? "Verifying..." : "Verify audit trail"}</span>
        </Button>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {result ? (
        <div
          role="status"
          className={`rounded-xl border p-3.5 text-sm ${
            result.ok
              ? "border-success/40 bg-success-soft text-success-ink"
              : "border-danger/40 bg-danger-soft text-danger-ink"
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {result.ok ? (
              <ShieldCheck className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <AlertOctagon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>
              {result.ok
                ? "Audit trail intact"
                : "Audit trail verification failed"}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-caption tabular-nums sm:grid-cols-4">
            <span>Rows: {result.rows_total}</span>
            <span>Chain rows: {result.chain_rows}</span>
            <span>Mismatches: {result.content_mismatches}</span>
            <span>Broken links: {result.broken_links}</span>
            <span>Forks: {result.forks}</span>
            <span className="font-mono sm:col-span-3">
              Head: {result.head ? result.head.slice(0, 12) : "—"}
            </span>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
