"use client";

import { CountUp } from "@/components/motion/primitives";
import { Bar, BarChart, Cell, Tooltip, XAxis } from "recharts";
import { MotionPlot, depthBar } from "@/components/charts/motion-plot";
import { StyledChartTooltip, CHART_AXIS_TICK } from "@/components/charts/chart-theme";
import { Card } from "@/components/ui/card";

const bands = ["Critical", "High", "Medium", "Low", "Unscored"];
const colors = ["var(--danger)", "var(--orange)", "var(--chart-2)", "var(--chart-1)", "var(--muted-foreground)"];

export function QueueRisk({ risks }: { risks: (string | null)[] }) {
  if (!risks.length) return null;
  const data = bands.map((label) => ({ label, cases: 0 }));
  for (const risk of risks) {
    const index = bands.findIndex((band) => band.toLowerCase() === risk);
    data[index < 0 ? bands.length - 1 : index].cases++;
  }
  if (!data[4].cases) data.pop();

  return (
    <Card className="grid items-center gap-3 sm:grid-cols-[auto_1fr]">
      <div>
        <h2 className="font-semibold tracking-tight">Risk breakdown</h2>
        <p className="text-caption text-muted-foreground"><CountUp value={risks.length} /> {risks.length === 1 ? "case" : "cases"} on this page</p>
      </div>
      <div className="h-24 min-w-0">
        <MotionPlot>
          <BarChart data={data} margin={{ top: 12, right: 6 }}>
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={CHART_AXIS_TICK} />
            <Tooltip content={<StyledChartTooltip />} cursor={{ fill: "var(--muted)" }} />
            <Bar {...depthBar} name="Cases" dataKey="cases" maxBarSize={48} animationDuration={450}>
              {data.map(({ label }, i) => <Cell key={label} fill={colors[i]} />)}
            </Bar>
          </BarChart>
        </MotionPlot>
      </div>
    </Card>
  );
}
