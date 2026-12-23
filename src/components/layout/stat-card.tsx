import { type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { RollingValue } from "@/components/motion/primitives";
import { cn } from "@/lib/utils";

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: LucideIcon;
  className?: string;
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  className,
}: StatCardProps) {
  return (
    <Card
      data-slot="stat"
      className={cn(
        "group relative flex flex-col justify-between gap-2 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="label-caps text-muted-foreground">{label}</span>
        {Icon ? (
          <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border/60 bg-background/60 text-muted-foreground transition-colors duration-200 group-hover:border-primary/30 group-hover:text-primary">
            <Icon className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          </div>
        ) : null}
      </div>
      <div className="text-kpi text-foreground tabular-nums">
        {typeof value === "number" || typeof value === "string" ? <RollingValue text={String(value)} /> : value}
      </div>
      {hint ? (
        <p className="text-caption text-muted-foreground">{hint}</p>
      ) : null}
    </Card>
  );
}
