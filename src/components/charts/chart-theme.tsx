"use client";

import { formatINR } from "@/lib/format";

/**
 * Compact INR formatting for chart axes (e.g. ₹12L, ₹45k, ₹0) so labels stay crisp.
 */
export function formatINRCompact(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "₹0";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_00_00_000) {
    return `${sign}₹${(abs / 1_00_00_000).toFixed(1).replace(/\.0$/, "")}Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}₹${(abs / 1_00_000).toFixed(1).replace(/\.0$/, "")}L`;
  }
  if (abs >= 1_000) {
    return `${sign}₹${(abs / 1_000).toFixed(0)}k`;
  }
  return formatINR(value);
}

interface TooltipPayloadEntry {
  name?: string | number;
  value?: number | string | Array<number | string>;
  color?: string;
  dataKey?: string | number;
}

export interface StyledChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: TooltipPayloadEntry[];
  labelFormatter?: (label: string) => string;
  valueFormatter?: (value: number, name: string) => string;
}

/**
 * Consistent institutional tooltip card for every Recharts visualization.
 */
export function StyledChartTooltip({
  active,
  label,
  payload,
  labelFormatter,
  valueFormatter,
}: StyledChartTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const rawLabel = label !== undefined && label !== null ? String(label) : "";
  const formattedLabel = labelFormatter ? labelFormatter(rawLabel) : rawLabel;

  return (
    <div className="min-w-36 rounded-lg border border-border bg-card/95 px-3 py-2 shadow-md backdrop-blur-sm">
      {formattedLabel ? (
        <p className="mb-1.5 border-b border-border/60 pb-1 text-caption font-semibold text-foreground">
          {formattedLabel}
        </p>
      ) : null}
      <div className="flex flex-col gap-1">
        {payload.map((entry, idx) => {
          const name = String(entry.name ?? entry.dataKey ?? "Value");
          const numeric = Number(Array.isArray(entry.value) ? entry.value[0] : entry.value ?? 0);
          const display = valueFormatter ? valueFormatter(numeric, name) : String(numeric);
          return (
            <div
              key={`${name}-${idx}`}
              className="flex items-center justify-between gap-4 text-caption"
            >
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color ?? "var(--chart-1)" }}
                />
                {name}
              </span>
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {display}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Reusable SVG gradient definitions for vertical and horizontal Recharts series.
 */
export function ChartGradientDefs({ idPrefix }: { idPrefix: string }) {
  return (
    <defs>
      <linearGradient id={`${idPrefix}-bar-1`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.98} />
        <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.62} />
      </linearGradient>
      <linearGradient id={`${idPrefix}-bar-2`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.98} />
        <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0.62} />
      </linearGradient>
      <linearGradient id={`${idPrefix}-bar-h-1`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.62} />
        <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.98} />
      </linearGradient>
      <linearGradient id={`${idPrefix}-area-2`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.28} />
        <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0.02} />
      </linearGradient>
    </defs>
  );
}

export const CHART_AXIS_TICK = {
  fontSize: 11,
  fill: "var(--muted-foreground)",
} as const;

export const CHART_GRID_PROPS = {
  strokeDasharray: "3 4",
  stroke: "var(--border)",
  strokeOpacity: 0.7,
  vertical: false,
} as const;
