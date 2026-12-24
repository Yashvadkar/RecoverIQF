import Link from "next/link";
import { Briefcase, ChevronRight } from "lucide-react";
import { Stagger } from "@/components/motion/primitives";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { formatINR, formatMaskedValue } from "@/lib/format";
import {
  getCaseStatusMeta,
  getNextActionLabel,
  getRiskBadgeMeta,
} from "@/lib/ui/status-maps";
import type { CaseWorklistRow } from "../types";

interface WorklistListProps {
  rows: CaseWorklistRow[];
  hasFilters: boolean;
}

export function WorklistList({ rows, hasFilters }: WorklistListProps) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Briefcase}
        message={
          hasFilters
            ? "No assigned cases match the selected filters."
            : "No cases are assigned to your queue yet."
        }
      />
    );
  }

  return (
    <Stagger className="flex flex-col gap-2.5">
      {rows.map((item) => {
        const risk = getRiskBadgeMeta(item.risk_band);
        const status = getCaseStatusMeta(item.status);
        const contactsToday = item.contacts_today ?? 0;
        const contactCap = item.contact_cap ?? 3;

        return (
          <Link
            key={item.id}
            href={`/agent/cases/${item.id}`}
            className="flex min-h-16 flex-col gap-2.5 rounded-xl border border-border bg-card p-4 transition-colors duration-150 hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-foreground">
                  {formatMaskedValue(item.masked_name)}
                </p>
                <p className="mt-0.5 font-mono text-caption text-muted-foreground">
                  {formatMaskedValue(item.account_masked)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 text-right">
                <div>
                  <p className="text-base font-bold text-foreground tabular-nums">
                    {formatINR(item.amount_remaining ?? 0)}
                  </p>
                  <p className="text-caption text-muted-foreground tabular-nums">
                    {item.dpd ?? 0} DPD
                  </p>
                </div>
                <ChevronRight
                  className="size-4 text-muted-foreground"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge
                  tone={risk.tone}
                  label={`${risk.label}${item.risk_score !== null ? ` (${item.risk_score})` : ""}`}
                />
                <StatusBadge tone={status.tone} label={status.label} />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground tabular-nums">
                {item.city ? <span>{item.city}</span> : null}
                <span>·</span>
                <span>{getNextActionLabel(item.next_action)}</span>
                <span>·</span>
                <span className={contactsToday >= contactCap ? "font-semibold text-warning-ink" : undefined}>
                  {contactsToday} of {contactCap} today{contactsToday >= contactCap && " · Limit reached"}
                </span>
              </div>
            </div>
            {item.open_promise_date && (
              <p className="border-t border-border pt-2 text-sm font-medium">
                Promise due {item.open_promise_date}
                {item.open_promise_amount != null && " · " + formatINR(item.open_promise_amount)}
              </p>
            )}
          </Link>
        );
      })}
    </Stagger>
  );
}
