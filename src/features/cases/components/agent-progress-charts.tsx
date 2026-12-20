"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AgentPerformanceRow } from "@/features/cases/types";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type PaceMode = "cases" | "activity";

export function AgentProgressCharts({
  performance,
}: {
  performance: AgentPerformanceRow | null;
}) {
  const [paceMode, setPaceMode] = React.useState<PaceMode>("activity");

  const activeCases = performance?.active_cases ?? 0;
  const paidCases = performance?.paid_cases ?? 0;
  const visits30d = performance?.visits_30d ?? 0;
  const calls30d = performance?.calls_30d ?? 0;
  const kept30d = performance?.promises_kept_30d ?? 0;
  const broken30d = performance?.promises_broken_30d ?? 0;
  const recovered = performance?.recovered_amount ?? 0;
  const assignedOverdue = performance?.assigned_overdue ?? 0;

  const paceData =
    paceMode === "cases"
      ? [
          { label: "Active Cases", value: activeCases },
          { label: "Paid Cases", value: paidCases },
          { label: "Kept PTP", value: kept30d },
          { label: "Broken PTP", value: broken30d },
        ]
      : [
          { label: "Active Cases", value: activeCases },
          { label: "Paid Cases", value: paidCases },
          { label: "Visits (30d)", value: visits30d },
          { label: "Calls (30d)", value: calls30d },
        ];

  const breakdownData = [
    { label: "Active Cases", value: activeCases },
    { label: "Paid Cases", value: paidCases },
    { label: "Visits (30d)", value: visits30d },
    { label: "Calls (30d)", value: calls30d },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1">
            <CardTitle>Recovery pace (30 days)</CardTitle>
            <p className="text-caption text-muted-foreground tabular-nums">
              Recovered {formatINR(recovered)} of {formatINR(assignedOverdue)} assigned
            </p>
          </div>
          <div
            role="group"
            aria-label="Recovery pace view"
            className="inline-flex shrink-0 rounded-lg border border-border bg-muted/50 p-0.5"
          >
            <button
              type="button"
              onClick={() => setPaceMode("cases")}
              aria-pressed={paceMode === "cases"}
              data-testid="agent-pace-cases"
              className={cn(
                "rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
                paceMode === "cases"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Cases
            </button>
            <button
              type="button"
              onClick={() => setPaceMode("activity")}
              aria-pressed={paceMode === "activity"}
              data-testid="agent-pace-activity"
              className={cn(
                "rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
                paceMode === "activity"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Activity
            </button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={paceData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar
                  dataKey="value"
                  name={paceMode === "cases" ? "Cases" : "Count"}
                  fill="var(--chart-1)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-1">
          <CardTitle>Case &amp; field activity breakdown</CardTitle>
          <p className="text-caption text-muted-foreground">
            Live snapshot of assigned workload and 30-day field outreach.
          </p>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={breakdownData} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={90}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Bar
                  dataKey="value"
                  name="Count"
                  fill="var(--chart-1)"
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
