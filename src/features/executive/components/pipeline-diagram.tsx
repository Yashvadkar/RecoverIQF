"use client";

import * as React from "react";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPercent } from "@/lib/format";

interface PipelineDiagramProps {
  totalCases: number;
  openCases: number;
  paidCases: number;
  escalatedCases: number;
  disputeCases: number;
  openPromises: number;
}

export function ExecutivePipelineDiagram({
  totalCases,
  openCases,
  paidCases,
  escalatedCases,
  disputeCases,
  openPromises,
}: PipelineDiagramProps) {
  const safeTotal = Math.max(totalCases, 1);

  const stages = [
    {
      label: "Total portfolio",
      count: totalCases,
      pct: 100,
      color: "bg-[#163329]",
      border: "border-[#163329]/25",
    },
    {
      label: "Open queue",
      count: openCases,
      pct: (openCases / safeTotal) * 100,
      color: "bg-[#2D5A47]",
      border: "border-[#2D5A47]/25",
    },
    {
      label: "Open promises",
      count: openPromises,
      pct: (openPromises / safeTotal) * 100,
      color: "bg-[#526438]",
      border: "border-[#526438]/25",
    },
    {
      label: "Escalated",
      count: escalatedCases,
      pct: (escalatedCases / safeTotal) * 100,
      color: "bg-[#9A7B2C]",
      border: "border-[#9A7B2C]/30",
    },
    {
      label: "Disputes",
      count: disputeCases,
      pct: (disputeCases / safeTotal) * 100,
      color: "bg-[#8B4A3A]",
      border: "border-[#8B4A3A]/30",
    },
    {
      label: "Settled / Paid",
      count: paidCases,
      pct: (paidCases / safeTotal) * 100,
      color: "bg-[#3E6B48]",
      border: "border-[#3E6B48]/30",
    },
  ];

  return (
    <Card className="transition-all duration-200 hover:border-primary/30 hover:shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle>Portfolio recovery flow diagram</CardTitle>
        <p className="mt-0.5 text-caption text-muted-foreground">
          End-to-end case distribution across active, promised, escalated, and settled stages
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {stages.map((stage, idx) => (
            <div key={stage.label} className="relative flex flex-col">
              <div
                className={`group flex h-full flex-col justify-between gap-2 rounded-xl border ${stage.border} bg-background/70 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm`}
              >
                <span className="label-caps text-[10px] text-muted-foreground">
                  {stage.label}
                </span>
                <div>
                  <p className="text-xl font-bold tabular-nums text-foreground">
                    {stage.count}
                  </p>
                  <p className="text-[11px] font-medium tabular-nums text-muted-foreground">
                    {formatPercent(stage.pct)} of total
                  </p>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full ${stage.color} transition-all duration-500`}
                    style={{ width: `${Math.min(Math.max(stage.pct, 4), 100)}%` }}
                  />
                </div>
              </div>
              {idx < stages.length - 1 ? (
                <ArrowRight
                  className="pointer-events-none absolute -right-2.5 top-1/2 z-10 hidden size-3.5 -translate-y-1/2 text-muted-foreground/60 lg:block"
                  aria-hidden="true"
                />
              ) : null}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
