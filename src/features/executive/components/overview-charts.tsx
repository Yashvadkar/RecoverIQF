"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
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
import { useMounted } from "@/hooks/use-mounted";
import type {
  CollectionsByDayRow,
  DashboardAgeingRow,
} from "@/features/executive/queries";
import { formatDateIST, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

type AgeingMetric = "amount" | "count";

const BUCKET_COLORS = ["#163329", "#2D5A47", "#526438", "#748854", "#9A7B2C"];

function ChartShell({
  height = 280,
  children,
}: {
  height?: number;
  children: React.ReactNode;
}) {
  const mounted = useMounted();

  if (!mounted) {
    return (
      <div
        className="w-full animate-pulse rounded-lg bg-muted/50"
        style={{ height }}
      />
    );
  }

  return (
    <div className="w-full min-w-0" style={{ height }}>
      {children}
    </div>
  );
}

function InstitutionalTooltip({
  active,
  payload,
  label,
  labelFormatter,
  valueFormatter,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string | number;
  labelFormatter?: (l: string) => string;
  valueFormatter?: (v: number, name: string) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const formattedLabel = labelFormatter
    ? labelFormatter(String(label ?? ""))
    : String(label ?? "");

  return (
    <div className="rounded-lg border border-border bg-background/95 px-3 py-2 text-xs shadow-lg backdrop-blur-sm">
      {formattedLabel ? (
        <p className="mb-1 font-semibold text-foreground">{formattedLabel}</p>
      ) : null}
      <div className="flex flex-col gap-1">
        {payload.map((entry, idx) => {
          const val = Number(entry.value ?? 0);
          const name = String(entry.name ?? "Value");
          return (
            <div key={idx} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: entry.color || "#526438" }}
                />
                {name}
              </span>
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {valueFormatter ? valueFormatter(val, name) : formatINR(val)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function OverviewCharts({
  ageing,
  collections,
}: {
  ageing: DashboardAgeingRow[];
  collections: CollectionsByDayRow[];
}) {
  const [ageingMetric, setAgeingMetric] = React.useState<"amount" | "cases">(
    "amount"
  );

  const bucketValues = ageing.map(row => ({
    bucket: row.dpd_bucket ?? "Unclassified",
    value: (ageingMetric === "amount" ? row.amount_remaining : row.open_cases) ?? 0,
  }));
  const total = bucketValues.reduce((sum, item) => sum + item.value, 0);
  const hasAgeing = ageing.length > 0;
  const hasCollections = collections.length > 0;

  return (
    <div id="ageing" className="grid scroll-mt-20 gap-4 lg:grid-cols-2">
      <Card className="transition-all duration-200 hover:border-primary/30 hover:shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <div>
            <CardTitle>Ageing by DPD bucket</CardTitle>
            <p className="mt-0.5 text-caption text-muted-foreground">
              Interactive portfolio exposure distribution
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setAgeingMetric("amount")}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                ageingMetric === "amount"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Amount
            </button>
            <button
              type="button"
              onClick={() => setAgeingMetric("cases")}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                ageingMetric === "cases"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Cases
            </button>
          </div>
        </CardHeader>
        <CardContent>
          {!hasAgeing ? (
            <EmptyState message="No open ageing buckets available yet." />
          ) : (
            <ChartShell height={280}>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart
                  data={ageing}
                  margin={{ top: 12, right: 12, left: 4, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                    strokeOpacity={0.7}
                  />
                  <XAxis
                    dataKey="dpd_bucket"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  />
                  <YAxis
                    allowDecimals={ageingMetric === "amount"}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickFormatter={(v) =>
                      ageingMetric === "amount"
                        ? formatINR(Number(v))
                        : String(v)
                    }
                    width={72}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                    content={
                      <InstitutionalTooltip
                        valueFormatter={(v, name) =>
                          ageingMetric === "amount"
                            ? formatINR(v)
                            : `${v} ${name.toLowerCase()}`
                        }
                      />
                    }
                  />
                  <Bar
                    dataKey={
                      ageingMetric === "amount"
                        ? "amount_remaining"
                        : "open_cases"
                    }
                    name={ageingMetric === "amount" ? "Remaining" : "Open cases"}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={56}
                  >
                    {ageing.map((entry, idx) => (
                      <Cell
                        key={String(entry.dpd_bucket ?? idx)}
                        fill={BUCKET_COLORS[idx % BUCKET_COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartShell>
          )}
          {total > 0 && (
            <details className="mt-4 border-t border-border text-sm">
              <summary className="cursor-pointer py-3 font-medium">
                Share by days overdue · {ageingMetric === "amount" ? formatINR(total) : total + " cases"}
              </summary>
              <dl className="space-y-3">
                {bucketValues.map(({bucket, value}) => (
                  <div className="grid gap-1 sm:grid-cols-[6rem_1fr] sm:items-center" key={bucket}>
                    <dt>{bucket}</dt>
                    <dd className="flex items-center gap-3 tabular-nums">
                      <progress max={total} value={value} aria-label={bucket + " share"}
                        className="h-2 min-w-0 flex-1 accent-primary" />
                      <span>{ageingMetric === "amount" ? formatINR(value) : value}</span>
                      <span className="w-16 text-right">{(100 * value / total).toFixed(1)}%</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </CardContent>
      </Card>

      <Card className="transition-all duration-200 hover:border-primary/30 hover:shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle>Collections trend (last 30d)</CardTitle>
          <p className="mt-0.5 text-caption text-muted-foreground">
            Daily verified recoveries across field &amp; digital channels
          </p>
        </CardHeader>
        <CardContent>
          {!hasCollections ? (
            <EmptyState message="No collections recorded in this window yet." />
          ) : (
            <ChartShell height={280}>
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart
                  data={collections}
                  margin={{ top: 12, right: 12, left: 4, bottom: 4 }}
                >
                  <defs>
                    <linearGradient
                      id="riqCollectionsFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#526438" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#526438" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                    strokeOpacity={0.7}
                  />
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickFormatter={(d) => formatDateIST(String(d))}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickFormatter={(v) => formatINR(Number(v))}
                    width={72}
                  />
                  <Tooltip
                    content={
                      <InstitutionalTooltip
                        labelFormatter={(d) => formatDateIST(d)}
                        valueFormatter={(v) => formatINR(v)}
                      />
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="Collected"
                    stroke="#163329"
                    strokeWidth={2.25}
                    fillOpacity={1}
                    fill="url(#riqCollectionsFill)"
                    activeDot={{
                      r: 5,
                      fill: "#163329",
                      stroke: "#F7F6F0",
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartShell>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
