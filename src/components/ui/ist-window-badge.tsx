"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { useMounted } from "@/hooks/use-mounted";
import { cn } from "@/lib/utils";

function getISTClockStatus(): { timeLabel: string; inWindow: boolean } {
  const now = new Date();
  const istParts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = Number(istParts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = istParts.find((p) => p.type === "minute")?.value ?? "00";
  const inWindow = hour >= 8 && hour < 19;

  return {
    timeLabel: `${String(hour).padStart(2, "0")}:${minute} IST`,
    inWindow,
  };
}

export function IstWindowBadge({ compact = false }: { compact?: boolean }) {
  const mounted = useMounted();
  const [, setTick] = React.useState(0);

  React.useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 30000);
    return () => window.clearInterval(id);
  }, []);

  if (!mounted) {
    return (
      <div className="h-7 w-full animate-pulse rounded-md bg-sidebar-accent/50" />
    );
  }

  const { timeLabel, inWindow } = getISTClockStatus();

  if (compact) {
    return (
      <div
        title={`Contact Window: ${inWindow ? "Active (08:00-19:00 IST)" : "Quiet Hours"} · ${timeLabel}`}
        className="mx-auto flex size-8 items-center justify-center rounded-md border border-sidebar-border bg-sidebar-accent/60"
      >
        <span
          className={cn(
            "size-2 rounded-full",
            inWindow ? "bg-[#8FA86B] animate-pulse" : "bg-amber-400"
          )}
        />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent/50 px-2.5 py-1.5 text-[11px]">
      <span className="inline-flex items-center gap-1.5 font-medium text-sidebar-foreground/90">
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            inWindow ? "bg-[#8FA86B] animate-pulse" : "bg-amber-400"
          )}
        />
        {inWindow ? "Window Open" : "Quiet Hours"}
      </span>
      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-sidebar-foreground/70 tabular-nums">
        <Clock className="size-3" aria-hidden="true" />
        {timeLabel}
      </span>
    </div>
  );
}
