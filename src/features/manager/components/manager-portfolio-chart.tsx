"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MotionPlot, depthBar } from "@/components/charts/motion-plot";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMounted } from "@/hooks/use-mounted";

interface ManagerPortfolioChartProps {
  openCases: number;
  paidCases: number;
  escalatedCases: number;
}

const COLORS = ["var(--chart-1)", "var(--chart-3)", "var(--chart-2)"];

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
            <MotionPlot>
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
                <Bar {...depthBar}
                  dataKey="count"
                  name="Cases"
                  maxBarSize={64}
                >
                  {data.map((entry, idx) => (
                    <Cell key={entry.status} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </MotionPlot>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
