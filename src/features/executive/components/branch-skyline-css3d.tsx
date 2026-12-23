"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardByBranchRow } from "@/features/executive/queries";
import { formatINR, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

const PRISM_W = 40;
const PRISM_D = 24;
const HALF_D = PRISM_D / 2;

/**
 * Lightweight, compositor-accelerated CSS 3D isometric branch skyline.
 * Renders real overdue exposure per branch as watertight extruded 3D prisms without WebGL.
 */
export function BranchSkylineCss3D({
  branches,
}: {
  branches: DashboardByBranchRow[];
}) {
  const [hoveredId, setHoveredId] = React.useState<string | null>(null);

  if (branches.length === 0) {
    return null;
  }

  const maxOverdue = Math.max(
    ...branches.map((b) => Math.max(Number(b.overdue_total ?? 0), 0)),
    1
  );
  const activeBranch =
    branches.find((b) => (b.branch_id ?? b.branch_name) === hoveredId) ?? branches[0];

  return (
    <Card className="overflow-hidden border-border/80">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0 pb-2">
        <div className="space-y-0.5">
          <CardTitle className="flex items-center gap-2">
            <span>Branch exposure skyline</span>
          </CardTitle>
          <p className="text-caption text-muted-foreground">
            Select a branch to see its overdue balance, recoveries and collection rate.
          </p>
        </div>

        {activeBranch ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-background/80 px-3 py-1.5 text-caption tabular-nums">
            <span className="font-semibold text-foreground">
              {activeBranch.branch_name ?? activeBranch.city ?? "Branch"}
            </span>
            <span className="text-muted-foreground">
              Overdue:{" "}
              <strong className="font-mono text-foreground">
                {formatINR(Number(activeBranch.overdue_total ?? 0))}
              </strong>
            </span>
            <span className="text-muted-foreground">
              Recovered:{" "}
              <strong className="font-mono text-foreground">
                {formatINR(Number(activeBranch.recovered_total ?? 0))}
              </strong>
            </span>
            <span className="text-muted-foreground">
              Rate:{" "}
              <strong className="font-mono text-primary">
                {formatPercent(activeBranch.collection_rate_pct ?? 0)}
              </strong>
            </span>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="pt-2">
        <div
          className="relative flex h-72 w-full items-end justify-start overflow-x-auto rounded-xl border border-border/70 bg-gradient-to-b from-card via-background to-muted/50 px-6 pb-7 pt-12"
          style={{ perspective: "950px" }}
        >
          {/* Subtle architectural ground grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-3 h-24 rounded-lg opacity-60"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(16,41,45,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,41,45,0.08) 1px, transparent 1px)",
              backgroundSize: "28px 28px",
              transform: "rotateX(62deg) translateZ(0)",
              transformOrigin: "center bottom",
            }}
          />

          {/* Watertight CSS 3D Prism Row */}
          <div
            className="relative z-10 mx-auto flex w-max min-w-full items-end justify-around gap-3 sm:gap-5"
            style={{ transformStyle: "preserve-3d" }}
          >
            {branches.map((b, idx) => {
              const id = b.branch_id ?? b.branch_name ?? String(idx);
              const overdue = Math.max(Number(b.overdue_total ?? 0), 0);
              const heightPx = Math.round((overdue / maxOverdue) * 138);
              const isSelected = (activeBranch?.branch_id ?? activeBranch?.branch_name) === id;
              const shortLabel = (b.city ?? b.branch_name ?? "Branch").split(" ")[0];

              return (
                <button
                  key={id}
                  type="button"
                  onMouseEnter={() => setHoveredId(id)}
                  onFocus={() => setHoveredId(id)}
                  onClick={() => setHoveredId(id)}
                  className="group flex min-w-20 flex-1 cursor-pointer flex-col items-center focus-visible:outline-ring"
                  aria-label={`${b.branch_name ?? shortLabel}: overdue ${formatINR(overdue)}`}
                >
                  <span
                    className={cn(
                      "mb-6 font-mono text-[10px] font-semibold tabular-nums transition-opacity duration-150",
                      isSelected ? "text-primary opacity-100" : "text-muted-foreground opacity-80"
                    )}
                  >
                    {overdue >= 100000
                      ? `₹${(overdue / 100000).toFixed(1).replace(/\.0$/, "")}L`
                      : formatINR(overdue)}
                  </span>

                  {/* Exact cuboid: W=40, D=24, H=heightPx */}
                  <div
                    className="relative transition-transform duration-300 ease-out motion-reduce:transition-none motion-reduce:[transform:rotateX(-14deg)_rotateY(-28deg)]!"
                    style={{
                      visibility: heightPx ? "visible" : "hidden",
                      width: `${PRISM_W}px`,
                      height: `${heightPx}px`,
                      transformStyle: "preserve-3d",
                      transform: isSelected
                        ? "rotateX(-14deg) rotateY(-28deg) translateY(-6px)"
                        : "rotateX(-14deg) rotateY(-28deg)",
                    }}
                  >
                    {/* Front face */}
                    <div
                      className={cn(
                        "absolute inset-0 transition-colors duration-200",
                        isSelected
                          ? "bg-gradient-to-b from-[#1e686b] to-[#0f2f34]"
                          : "bg-gradient-to-b from-[#2f787b] to-[#174247]"
                      )}
                      style={{
                        transform: `translateZ(${HALF_D}px)`,
                      }}
                    />
                    {/* Top specular face */}
                    <div
                      className={cn(
                        "absolute left-0 top-0 transition-colors duration-200",
                        isSelected ? "bg-[#5cb2aa]" : "bg-[#76bbb5]"
                      )}
                      style={{
                        width: `${PRISM_W}px`,
                        height: `${PRISM_D}px`,
                        transform: `rotateX(90deg) translateZ(${HALF_D}px)`,
                      }}
                    />
                    {/* Right shaded side face */}
                    <div
                      className={cn(
                        "absolute top-0 transition-colors duration-200",
                        isSelected ? "bg-[#0b272c]" : "bg-[#113338]"
                      )}
                      style={{
                        width: `${PRISM_D}px`,
                        height: `${heightPx}px`,
                        left: `${PRISM_W - HALF_D}px`,
                        transform: `rotateY(90deg)`,
                      }}
                    />
                  </div>

                  {/* Base label */}
                  <span
                    className={cn(
                      "mt-3.5 max-w-24 truncate text-caption transition-colors duration-150",
                      isSelected ? "font-semibold text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
