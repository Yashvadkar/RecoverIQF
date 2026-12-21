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

interface StateSentimentItem {
  state: string | null;
  borrowers_with_notes: number | null;
  notes_count: number | null;
  label: string | null;
}

function getSentimentColor(label: string | null | undefined) {
  if (label === "positive") return "#3E6B48";
  if (label === "negative") return "#8B4A3A";
  if (label === "neutral") return "#526438";
  return "#9CA39E";
}

export function SentimentChart({ states }: { states: StateSentimentItem[] }) {
  const mounted = useMounted();

  if (states.length === 0) return null;

  const data = states.map((s) => ({
    state: s.state ?? "Unknown",
    notes: s.notes_count ?? 0,
    borrowers: s.borrowers_with_notes ?? 0,
    label: s.label ?? "insufficient_data",
  }));

  return (
    <Card className="transition-all duration-200 hover:border-primary/30 hover:shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle>State sentiment &amp; note volume</CardTitle>
        <p className="mt-0.5 text-caption text-muted-foreground">
          Bars colored by keyword-based sentiment classification (green positive, olive neutral, terracotta negative)
        </p>
      </CardHeader>
      <CardContent>
        {!mounted ? (
          <div className="h-60 w-full animate-pulse rounded-lg bg-muted/50" />
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                <XAxis dataKey="state" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={40} />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                  contentStyle={{
                    borderRadius: "0.5rem",
                    borderColor: "var(--border)",
                    backgroundColor: "var(--background)",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="notes" name="Notes logged" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {data.map((entry) => (
                    <Cell key={entry.state} fill={getSentimentColor(entry.label)} />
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
