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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMounted } from "@/hooks/use-mounted";

interface WorkloadItem {
  agent_id: string | null;
  full_name: string | null;
  active_cases: number | null;
  max_active_cases: number | null;
}

export function TeamWorkloadChart({ workload }: { workload: WorkloadItem[] }) {
  const mounted = useMounted();

  if (workload.length === 0) return null;

  const data = workload.map((w) => ({
    name: (w.full_name ?? "Agent").split(" ")[0],
    active: w.active_cases ?? 0,
    capacity: w.max_active_cases ?? 0,
  }));

  return (
    <Card className="transition-all duration-200 hover:border-primary/30 hover:shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle>Team workload vs capacity</CardTitle>
        <p className="mt-0.5 text-caption text-muted-foreground">
          Active assigned cases compared against each field agent&apos;s maximum capacity
        </p>
      </CardHeader>
      <CardContent>
        {!mounted ? (
          <div className="h-60 w-full animate-pulse rounded-lg bg-muted/50" />
        ) : (
          <div className="h-60 w-full">
            <MotionPlot>
              <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={36} />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                  contentStyle={{
                    borderRadius: "0.5rem",
                    borderColor: "var(--border)",
                    backgroundColor: "var(--background)",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar {...depthBar} dataKey="active" name="Active cases" fill="var(--chart-1)" maxBarSize={36} />
                <Bar {...depthBar} dataKey="capacity" name="Capacity" fill="var(--chart-2)" maxBarSize={36} />
              </BarChart>
            </MotionPlot>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
