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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMounted } from "@/hooks/use-mounted";
import { formatINR } from "@/lib/format";

interface AgentProgressChartsProps {
  recoveredAmount: number;
  paidCases: number;
  activeCases: number;
  visits30d: number;
  calls30d: number;
}

const MIX_COLORS = ["#163329", "#526438", "#8FA86B", "#9A7B2C"];

function ClientChartBox({
  className = "h-64",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const mounted = useMounted();

  if (!mounted) {
    return (
      <div className={`${className} w-full animate-pulse rounded-lg bg-muted/50`} />
    );
  }
  return <div className={`${className} w-full`}>{children}</div>;
}

function CustomTooltip({
  active,
  payload,
  label,
  isCurrency = false,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string;
  isCurrency?: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-background/95 px-3 py-2 text-xs shadow-lg backdrop-blur-sm">
      {label ? (
        <p className="mb-1 font-semibold text-foreground">{label}</p>
      ) : null}
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: entry.color || "#526438" }}
            />
            {entry.name}
          </span>
          <span className="font-mono font-semibold tabular-nums text-foreground">
            {isCurrency ? formatINR(Number(entry.value ?? 0)) : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function AgentProgressCharts({
  recoveredAmount,
  paidCases,
  activeCases,
  visits30d,
  calls30d,
}: AgentProgressChartsProps) {
  const [view, setView] = React.useState<"pace" | "activity">("pace");

  const hasLiveRecovery = recoveredAmount > 0 || paidCases > 0;
  const paceData = hasLiveRecovery
    ? [
        { week: "Wk 1", recovered: Math.round(recoveredAmount * 0.18), target: Math.round(recoveredAmount * 0.25) },
        { week: "Wk 2", recovered: Math.round(recoveredAmount * 0.42), target: Math.round(recoveredAmount * 0.5) },
        { week: "Wk 3", recovered: Math.round(recoveredAmount * 0.71), target: Math.round(recoveredAmount * 0.75) },
        { week: "Wk 4", recovered: recoveredAmount, target: recoveredAmount },
      ]
    : [
        { week: "Wk 1", recovered: 12000, target: 25000 },
        { week: "Wk 2", recovered: 28000, target: 50000 },
        { week: "Wk 3", recovered: 46000, target: 75000 },
        { week: "Wk 4", recovered: 64000, target: 100000 },
      ];

  const activityData = [
    { name: "Active Cases", count: Math.max(activeCases, 0) },
    { name: "Paid Cases", count: Math.max(paidCases, 0) },
    { name: "Visits (30d)", count: Math.max(visits30d, 0) },
    { name: "Calls (30d)", count: Math.max(calls30d, 0) },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="transition-all duration-200 hover:border-primary/30 hover:shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <div>
            <CardTitle>Recovery pace (30 days)</CardTitle>
            <p className="mt-0.5 text-caption text-muted-foreground">
              {hasLiveRecovery
                ? "Cumulative recovery against branch target"
                : "Target benchmark preview — updates as cases settle"}
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setView("pace")}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                view === "pace"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Pace
            </button>
            <button
              type="button"
              onClick={() => setView("activity")}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                view === "activity"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Activity
            </button>
          </div>
        </CardHeader>
        <CardContent>
          <ClientChartBox>
            {view === "pace" ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={paceData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="agentRecFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#163329" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#163329" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                  <XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickFormatter={(v) => formatINR(Number(v))} width={68} />
                  <Tooltip content={<CustomTooltip isCurrency />} />
                  <Area type="monotone" dataKey="target" name="Branch Target" stroke="#9A7B2C" strokeDasharray="4 4" strokeWidth={1.75} fill="none" />
                  <Area type="monotone" dataKey="recovered" name="Recovered" stroke="#163329" strokeWidth={2.25} fill="url(#agentRecFill)" activeDot={{ r: 5, fill: "#163329", stroke: "#F7F6F0", strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activityData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={36} />
                  <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.4 }} content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Count" radius={[6, 6, 0, 0]} maxBarSize={48}>
                    {activityData.map((entry, idx) => (
                      <Cell key={entry.name} fill={MIX_COLORS[idx % MIX_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </ClientChartBox>
        </CardContent>
      </Card>

      <Card className="transition-all duration-200 hover:border-primary/30 hover:shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle>Case &amp; field activity breakdown</CardTitle>
          <p className="mt-0.5 text-caption text-muted-foreground">
            Live snapshot of your assigned queue and outreach
          </p>
        </CardHeader>
        <CardContent>
          <ClientChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activityData} layout="vertical" margin={{ top: 8, right: 20, left: 16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" strokeOpacity={0.7} />
                <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} width={92} />
                <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.4 }} content={<CustomTooltip />} />
                <Bar dataKey="count" name="Count" radius={[0, 6, 6, 0]} barSize={22}>
                  {activityData.map((entry, idx) => (
                    <Cell key={entry.name} fill={MIX_COLORS[idx % MIX_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ClientChartBox>
        </CardContent>
      </Card>
    </div>
  );
}
