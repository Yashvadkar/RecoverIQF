"use client";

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

export function OverviewCharts({
  ageing,
  collections,
}: {
  ageing: DashboardAgeingRow[];
  collections: CollectionsByDayRow[];
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Ageing by DPD bucket</CardTitle>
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
                    tickFormatter={(v) => formatINR(Number(v))}
                  />
                  <Tooltip
                    formatter={(value) => formatINR(Number(value ?? 0))}
                  />
                  <Bar
                    dataKey="amount_remaining"
                    name="Remaining"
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
