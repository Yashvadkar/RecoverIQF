"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MotionPlot, depthBar } from "@/components/charts/motion-plot";
import {
  CHART_AXIS_TICK,
  CHART_GRID_PROPS,
  ChartGradientDefs,
  StyledChartTooltip,
} from "@/components/charts/chart-theme";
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
          <div className="space-y-0.5">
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
                "cursor-pointer rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
                paceMode === "cases"
                  ? "bg-primary text-primary-foreground shadow-xs"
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
                "cursor-pointer rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
                paceMode === "activity"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Activity
            </button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <MotionPlot>
              <BarChart data={paceData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <ChartGradientDefs idPrefix="agent-pace" />
                <CartesianGrid {...CHART_GRID_PROPS} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                  dy={6}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                  width={36}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", fillOpacity: 0.45 }}
                  content={
                    <StyledChartTooltip
                      valueFormatter={(value) => `${Math.round(value)}`}
                    />
                  }
                />
                <Bar {...depthBar}
                  dataKey="value"
                  name={paceMode === "cases" ? "Cases" : "Count"}
                  fill="url(#agent-pace-bar-1)"
                  maxBarSize={52}
                  animationDuration={420}
                  animationEasing="ease-out"
                />
              </BarChart>
            </MotionPlot>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-0.5">
          <CardTitle>Case &amp; field activity breakdown</CardTitle>
          <p className="text-caption text-muted-foreground">
            Live snapshot of assigned workload and 30-day field outreach.
          </p>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <MotionPlot>
              <BarChart
                data={breakdownData}
                layout="vertical"
                margin={{ top: 8, right: 16, left: 16, bottom: 0 }}
              >
                <ChartGradientDefs idPrefix="agent-break" />
                <CartesianGrid
                  strokeDasharray="3 4"
                  stroke="var(--border)"
                  strokeOpacity={0.7}
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={92}
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", fillOpacity: 0.45 }}
                  content={
                    <StyledChartTooltip
                      valueFormatter={(value) => `${Math.round(value)}`}
                    />
                  }
                />
                <Bar {...depthBar}
                  dataKey="value"
                  name="Count"
                  fill="url(#agent-break-bar-h-1)"
                  maxBarSize={28}
                  animationDuration={420}
                  animationEasing="ease-out"
                />
              </BarChart>
            </MotionPlot>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
