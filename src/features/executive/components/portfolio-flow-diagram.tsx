import { ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardKpisRow } from "@/features/manager/queries";
import { formatPercent } from "@/lib/format";

interface StageItem {
  label: string;
  count: number;
  note: string;
  barClass: string;
}

export function PortfolioFlowDiagram({ kpis }: { kpis: DashboardKpisRow | null }) {
  const total = Math.max(kpis?.total_cases ?? 0, 0);
  const denom = Math.max(total, 1);

  const stages: StageItem[] = [
    {
      label: "Total portfolio",
      count: total,
      note: total ? "100% of cases" : "No cases",
      barClass: "bg-primary",
    },
    {
      label: "Open cases",
      count: kpis?.open_cases ?? 0,
      note: `${formatPercent(((kpis?.open_cases ?? 0) / denom) * 100)} of total`,
      barClass: "bg-primary/85",
    },
    {
      label: "With promises",
      count: kpis?.open_promises ?? 0,
      note: `${formatPercent(((kpis?.open_promises ?? 0) / denom) * 100)} active PTP`,
      barClass: "bg-[var(--chart-2)]",
    },
    {
      label: "Escalated",
      count: kpis?.escalated_cases ?? 0,
      note: `${formatPercent(((kpis?.escalated_cases ?? 0) / denom) * 100)} L1/L2 review`,
      barClass: "bg-[var(--color-warning)]",
    },
    {
      label: "Disputed",
      count: kpis?.dispute_cases ?? 0,
      note: `${formatPercent(((kpis?.dispute_cases ?? 0) / denom) * 100)} on hold`,
      barClass: "bg-destructive",
    },
    {
      label: "Closed / paid",
      count: kpis?.paid_cases ?? 0,
      note: `${formatPercent(((kpis?.paid_cases ?? 0) / denom) * 100)} recovered`,
      barClass: "bg-[var(--color-success)]",
    },
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Portfolio recovery flow diagram</CardTitle>
        <p className="text-caption text-muted-foreground">
          End-to-end case distribution across recovery stages from live portfolio KPIs.
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {stages.map((stage, idx) => {
            const pct = total > 0 ? Math.min(100, Math.round((stage.count / denom) * 100)) : 0;
            return (
              <div key={stage.label} className="relative flex flex-col">
                <div className="flex h-full flex-col gap-2 rounded-lg border border-border bg-background/60 p-3 motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:[transform:perspective(600px)_rotateX(6deg)_translateY(-3px)] hover:border-primary/40 hover:bg-card">
                  <span className="label-caps text-muted-foreground">
                    {stage.label}
                  </span>
                  <span className="text-xl font-bold tabular-nums text-foreground">
                    {stage.count.toLocaleString("en-IN")}
                  </span>
                  <span className="text-caption text-muted-foreground">
                    {stage.note}
                  </span>
                  <div className="mt-auto h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${stage.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
                {idx < stages.length - 1 ? (
                  <ChevronRight
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-2.5 top-1/2 hidden size-4 -translate-y-1/2 text-muted-foreground/50 xl:block"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
