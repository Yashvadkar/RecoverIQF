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

interface StateSentimentItem {
  state: string | null;
  borrowers_with_notes: number | null;
  notes_count: number | null;
  label: string | null;
}

function getSentimentColor(label: string | null | undefined) {
  if (label === "positive") return "var(--chart-1)";
  if (label === "negative") return "#8B4A3A";
  if (label === "neutral") return "var(--chart-3)";
  return "#9CA39E";
}

export function SentimentChart({ states, cities }: {
  states: StateSentimentItem[];
  cities: (StateSentimentItem & { city: string | null })[];
}) {
  const mounted = useMounted();
  const [scope, setScope] = React.useState(states.length ? "States" : "Cities");
  const [compact, setCompact] = React.useState(false);
  if (!states.length && !cities.length) return null;

  const data = (scope === "States" ? states : cities).map(s => ({
    name: ("city" in s ? String(s.city ?? "Unknown") : s.state) ?? "Unknown",
    notes: s.notes_count ?? 0,
    label: s.label ?? "insufficient_data",
  }));
  const angled = compact && data.length > 3;

  return (
    <Card className="transition-all duration-200 hover:border-primary/30 hover:shadow-sm">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Sentiment &amp; note volume</CardTitle>
          <div role="group" aria-label="Sentiment geography" className="flex bg-muted p-1 text-xs">
            {["States", "Cities"].map(option => (
              <button type="button" key={option} aria-pressed={scope === option}
                disabled={!(option === "States" ? states : cities).length}
                onClick={() => setScope(option)}
                className="cursor-pointer px-4 py-2 font-medium transition-colors aria-pressed:bg-primary aria-pressed:text-primary-foreground disabled:opacity-50">
                {option}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 py-2 text-caption text-muted-foreground">
          {Array.from(new Set(data.map(d => d.label))).map(label => (
            <span key={label} className="inline-flex items-center gap-1.5 capitalize">
              <i className="size-2.5 rounded-full" style={{ background: getSentimentColor(label) }} />
              {label.replaceAll("_", " ")}
            </span>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {!mounted ? (
          <div className="h-60 w-full animate-pulse rounded-lg bg-muted/50" />
        ) : (
          <div className="h-60 w-full">
            <MotionPlot onResize={width => setCompact(width < 590)}>
              <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                <XAxis dataKey="name" angle={angled ? -45 : 0} height={angled ? 76 : 36}
                  textAnchor={angled ? "end" : "middle"} interval={angled ? "equidistantPreserveStart" : "preserveEnd"} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={40} />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                  labelFormatter={(name, payload) => {
                    const row = payload[0]?.payload;
                    return row ? name + " · " + row.label.replaceAll("_", " ") : name;
                  }}
                  contentStyle={{
                    borderRadius: "0.5rem",
                    borderColor: "var(--border)",
                    backgroundColor: "var(--background)",
                    fontSize: "12px",
                  }}
                />
                <Bar {...depthBar} dataKey="notes" name="Notes logged" maxBarSize={56}>
                  {data.map((entry) => (
                    <Cell key={entry.name} fill={getSentimentColor(entry.label)} />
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
