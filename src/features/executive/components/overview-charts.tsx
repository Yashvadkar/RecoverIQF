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
import { EmptyState } from "@/components/ui/states";
import type {
  CollectionsByDayRow,
  DashboardAgeingRow,
} from "@/features/executive/queries";
import { formatDateIST, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type AgeingMetric = "amount" | "count";

export function OverviewCharts({
  ageing,
  collections,
}: {
  ageing: DashboardAgeingRow[];
  collections: CollectionsByDayRow[];
}) {
  const [ageingMetric, setAgeingMetric] = React.useState<AgeingMetric>("amount");

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle>Ageing by DPD bucket</CardTitle>
          <div
            role="group"
            aria-label="Ageing chart metric"
            className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5"
          >
            <button
              type="button"
              onClick={() => setAgeingMetric("amount")}
              aria-pressed={ageingMetric === "amount"}
              data-testid="ageing-toggle-amount"
              className={cn(
                "rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
                ageingMetric === "amount"
                  ? "bg-primary text-primary-foreground"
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
                "rounded-md px-2.5 py-1 text-caption font-medium transition-colors duration-150",
                ageingMetric === "count"
                  ? "bg-primary text-primary-foreground"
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
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ageing}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="dpd_bucket" tick={{ fontSize: 12 }} />
                  <YAxis
                    tick={{ fontSize: 12 }}
                    tickFormatter={(v) =>
                      ageingMetric === "amount"
                        ? formatINR(Number(v))
                        : String(Math.round(Number(v)))
                    }
                  />
                  <Tooltip
                    formatter={(value) =>
                      ageingMetric === "amount"
                        ? formatINR(Number(value ?? 0))
                        : `${Number(value ?? 0)} cases`
                    }
                  />
                  <Bar
                    dataKey={ageingMetric === "amount" ? "amount_remaining" : "open_cases"}
                    name={ageingMetric === "amount" ? "Remaining" : "Open cases"}
                    fill="var(--chart-1)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Collections by day (last 30d)</CardTitle>
        </CardHeader>
        <CardContent>
          {collections.length === 0 ? (
            <EmptyState message="No collections recorded in this window yet." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={collections}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 12 }}
                    tickFormatter={(d) => formatDateIST(String(d))}
                  />
                  <YAxis
                    tick={{ fontSize: 12 }}
                    tickFormatter={(v) => formatINR(Number(v))}
                  />
                  <Tooltip
                    labelFormatter={(d) => formatDateIST(String(d))}
                    formatter={(value) => formatINR(Number(value ?? 0))}
                  />
                  <Bar
                    dataKey="amount"
                    name="Collected"
                    fill="var(--chart-2)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
