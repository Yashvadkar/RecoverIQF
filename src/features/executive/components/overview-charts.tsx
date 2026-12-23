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
  formatINRCompact,
} from "@/components/charts/chart-theme";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import type {
  DashboardAgeingRow,
} from "@/features/executive/queries";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type AgeingMetric = "amount" | "count";

export function OverviewCharts({
  ageing,
}: {
  ageing: DashboardAgeingRow[];
}) {
  const [ageingMetric, setAgeingMetric] = React.useState<AgeingMetric>("amount");

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div className="space-y-0.5">
            <CardTitle>Ageing by DPD bucket</CardTitle>
            <p className="text-caption text-muted-foreground">
              {ageingMetric === "amount"
                ? "Remaining overdue exposure per delinquency bucket"
                : "Open case volume per delinquency bucket"}
            </p>
          </div>
          <div
            role="group"
            aria-label="Ageing chart metric"
            className="inline-flex shrink-0 rounded-lg border border-border bg-muted/50 p-0.5"
          >
            <button
              type="button"
              onClick={() => setAgeingMetric("amount")}
              aria-pressed={ageingMetric === "amount"}
              data-testid="ageing-toggle-amount"
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
                ageingMetric === "amount"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Amount
            </button>
            <button
              type="button"
              onClick={() => setAgeingMetric("count")}
              aria-pressed={ageingMetric === "count"}
              data-testid="ageing-toggle-count"
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
                ageingMetric === "count"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Count
            </button>
          </div>
        </CardHeader>
        <CardContent>
          {ageing.length === 0 ? (
            <EmptyState message="No open ageing buckets available yet." />
          ) : (
            <div className="h-64 w-full">
              <MotionPlot>
                <BarChart data={ageing} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <ChartGradientDefs idPrefix="ageing" />
                  <CartesianGrid {...CHART_GRID_PROPS} />
                  <XAxis
                    dataKey="dpd_bucket"
                    axisLine={false}
                    tickLine={false}
                    tick={CHART_AXIS_TICK}
                    dy={6}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={CHART_AXIS_TICK}
                    width={54}
                    allowDecimals={ageingMetric === "amount"}
                    tickFormatter={(v) =>
                      ageingMetric === "amount"
                        ? formatINRCompact(Number(v))
                        : String(Math.round(Number(v)))
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", fillOpacity: 0.45 }}
                    content={
                      <StyledChartTooltip
                        valueFormatter={(value) =>
                          ageingMetric === "amount"
                            ? formatINR(value)
                            : `${Math.round(value)} cases`
                        }
                      />
                    }
                  />
                  <Bar {...depthBar}
                    dataKey={ageingMetric === "amount" ? "amount_remaining" : "open_cases"}
                    name={ageingMetric === "amount" ? "Remaining" : "Open cases"}
                    fill="url(#ageing-bar-1)"
                    maxBarSize={56}
                    animationDuration={420}
                    animationEasing="ease-out"
                  />
                </BarChart>
              </MotionPlot>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
