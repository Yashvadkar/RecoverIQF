"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  formatINRCompact,
} from "@/components/charts/chart-theme";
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
  const [compact, setCompact] = React.useState(false);
  const [metric, setMetric] = React.useState<BranchMetric>("amount");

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
        <div className="space-y-0.5">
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
              "cursor-pointer rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
              metric === "amount"
                ? "bg-primary text-primary-foreground shadow-xs"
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
              "cursor-pointer rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
              metric === "rate"
                ? "bg-primary text-primary-foreground shadow-xs"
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
            <MotionPlot onResize={(width) => setCompact(width < branches.length * 105 + 66)}>
              <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <ChartGradientDefs idPrefix="branch" />
                <CartesianGrid {...CHART_GRID_PROPS} />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                  dy={compact ? 4 : 6}
                  angle={compact ? -45 : 0}
                  height={compact ? 75 : 36}
                  textAnchor={compact ? "end" : "middle"}
                  interval={compact ? "equidistantPreserveStart" : 0}
                  tickFormatter={(v, index) => {
                    const label = compact ? branches[index]?.city ?? String(v) : String(v);
                    const limit = compact ? 12 : 16;
                    return label.length > limit ? label.slice(0, limit - 1) + "…" : label;
                  }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={CHART_AXIS_TICK}
                  width={54}
                  tickFormatter={(v) =>
                    metric === "amount" ? formatINRCompact(Number(v)) : `${Number(v)}%`
                  }
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", fillOpacity: 0.45 }}
                  content={
                    <StyledChartTooltip
                      valueFormatter={(value) =>
                        metric === "amount" ? formatINR(value) : formatPercent(value)
                      }
                    />
                  }
                />
                <Legend
                  wrapperStyle={{ fontSize: 12, paddingTop: 10 }}
                  iconType="circle"
                  iconSize={8}
                />
                {metric === "amount" ? (
                  <Bar {...depthBar}
                    key="overdue"
                    dataKey="overdue"
                    name="Overdue"
                    fill="url(#branch-bar-1)"
                    maxBarSize={42}
                    animationDuration={460}
                  />
                ) : null}
                {metric === "amount" ? (
                  <Bar {...depthBar}
                    key="recovered"
                    dataKey="recovered"
                    name="Recovered"
                    fill="url(#branch-bar-2)"
                    maxBarSize={42}
                    animationDuration={460}
                  />
                ) : null}
                {metric === "rate" ? (
                  <Bar {...depthBar}
                    key="rate"
                    dataKey="rate"
                    name="Collection Rate"
                    fill="url(#branch-bar-1)"
                    maxBarSize={52}
                    animationDuration={460}
                  />
                ) : null}
              </BarChart>
            </MotionPlot>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
