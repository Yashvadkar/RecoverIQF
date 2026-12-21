"use client";

import * as React from "react";
import {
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

interface ManagerPortfolioChartProps {
  openCases: number;
  paidCases: number;
  escalatedCases: number;
}

const COLORS = ["#163329", "#526438", "#9A7B2C"];

export function ManagerPortfolioChart({
  openCases,
  paidCases,
  escalatedCases,
}: ManagerPortfolioChartProps) {
  const mounted = useMounted();

  const data = [
    { status: "Open", count: openCases },
    { status: "Paid", count: paidCases },
    { status: "Escalated", count: escalatedCases },
  ];

  return (
    <Card className="transition-all duration-200 hover:border-primary/30 hover:shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle>Portfolio status pulse</CardTitle>
        <p className="mt-0.5 text-caption text-muted-foreground">
          Live breakdown across open, settled, and escalated cases
        </p>
      </CardHeader>
      <CardContent>
        {!mounted ? (
          <div className="h-52 w-full animate-pulse rounded-lg bg-muted/50" />
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border)"
                  strokeOpacity={0.7}
                />
                <XAxis
                  dataKey="status"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  width={36}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                  contentStyle={{
                    borderRadius: "0.5rem",
                    borderColor: "var(--border)",
                    backgroundColor: "var(--background)",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="count"
                  name="Cases"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={64}
                >
                  {data.map((entry, idx) => (
                    <Cell key={entry.status} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
