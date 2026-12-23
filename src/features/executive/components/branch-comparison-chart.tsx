"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMounted } from "@/hooks/use-mounted";
import { formatINR, formatPercent } from "@/lib/format";

interface BranchItem {
  branch_id: string | null;
  branch_name: string | null;
  overdue_total: number | null;
  recovered_total: number | null;
  collection_rate_pct: number | null;
}

export function BranchComparisonChart({ branches }: { branches: BranchItem[] }) {
  const mounted = useMounted();
  const [mode, setMode] = React.useState<"amount" | "rate">("amount");

  if (branches.length === 0) return null;

  const data = branches.map((b) => ({
    name: b.branch_name ?? "Branch",
    overdue: b.overdue_total ?? 0,
    recovered: b.recovered_total ?? 0,
    rate: b.collection_rate_pct ?? 0,
  }));

  return (
    <Card className="transition-all duration-200 hover:border-primary/30 hover:shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <div>
          <CardTitle>Branch recovery comparison</CardTitle>
          <p className="mt-0.5 text-caption text-muted-foreground">
            Compare overdue exposure vs recovered totals across branches
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setMode("amount")}
            className={`rounded-md px-2.5 py-1 transition-colors ${
              mode === "amount"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Amount
          </button>
          <button
            type="button"
            onClick={() => setMode("rate")}
            className={`rounded-md px-2.5 py-1 transition-colors ${
              mode === "rate"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Rate %
          </button>
        </div>
      </CardHeader>
      <CardContent>
        {!mounted ? (
          <div className="h-64 w-full animate-pulse rounded-lg bg-muted/50" />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  tickFormatter={(v) =>
                    mode === "amount" ? formatINR(Number(v)) : `${v}%`
                  }
                  width={70}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                  formatter={(value) =>
                    mode === "amount"
                      ? formatINR(Number(value ?? 0))
                      : formatPercent(Number(value ?? 0))
                  }
                  contentStyle={{
                    borderRadius: "0.5rem",
                    borderColor: "var(--border)",
                    backgroundColor: "var(--background)",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {mode === "amount" ? (
                  <>
                    <Bar dataKey="overdue" name="Overdue" fill="#163329" radius={[6, 6, 0, 0]} maxBarSize={38} />
                    <Bar dataKey="recovered" name="Recovered" fill="#8FA86B" radius={[6, 6, 0, 0]} maxBarSize={38} />
                  </>
                ) : (
                  <Bar dataKey="rate" name="Collection Rate" fill="#526438" radius={[6, 6, 0, 0]} maxBarSize={48} />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
