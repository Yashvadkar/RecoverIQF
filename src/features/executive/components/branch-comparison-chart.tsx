"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import type { DashboardByBranchRow } from "@/features/executive/queries";
import { formatINR, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

type BranchMetric = "amount" | "rate";

export function BranchComparisonChart({
  branches,
}: {
  branches: DashboardByBranchRow[];
}) {
  const [metric, setMetric] = React.useState<BranchMetric>("rate");

  const data = React.useMemo(
    () =>
      branches.map((b) => ({
        name: b.branch_name ?? b.city ?? "Branch",
        overdue: Number(b.overdue_total ?? 0),
        recovered: Number(b.recovered_total ?? 0),
        rate: Number(b.collection_rate_pct ?? 0),
      })),
    [branches]
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div className="space-y-1">
          <CardTitle>Branch recovery comparison</CardTitle>
          <p className="text-caption text-muted-foreground">
            Compare overdue exposure vs. recovered totals or collection rates across branches.
          </p>
        </div>
        <div
          role="group"
          aria-label="Branch comparison metric"
          className="inline-flex shrink-0 rounded-lg border border-border bg-muted/50 p-0.5"
        >
          <button
            type="button"
            onClick={() => setMetric("amount")}
            aria-pressed={metric === "amount"}
            data-testid="branch-toggle-amount"
            className={cn(
              "rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
              metric === "amount"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Amount
          </button>
          <button
            type="button"
            onClick={() => setMetric("rate")}
            aria-pressed={metric === "rate"}
            data-testid="branch-toggle-rate"
            className={cn(
              "rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
              metric === "rate"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Rate %
          </button>
        </div>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyState message="No branch comparison data available yet." />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11 }}
                  interval={0}
                  tickFormatter={(v) =>
                    String(v).length > 18 ? `${String(v).slice(0, 17)}…` : String(v)
                  }
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(v) =>
                    metric === "amount" ? formatINR(Number(v)) : `${Number(v)}%`
                  }
                />
                <Tooltip
                  formatter={(value) =>
                    metric === "amount"
                      ? formatINR(Number(value ?? 0))
                      : formatPercent(Number(value ?? 0))
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {metric === "amount" ? (
                  <>
                    <Bar
                      dataKey="overdue"
                      name="Overdue"
                      fill="var(--chart-1)"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="recovered"
                      name="Recovered"
                      fill="var(--chart-2)"
                      radius={[6, 6, 0, 0]}
                    />
                  </>
                ) : (
                  <Bar
                    dataKey="rate"
                    name="Collection Rate"
                    fill="var(--chart-1)"
                    radius={[6, 6, 0, 0]}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
