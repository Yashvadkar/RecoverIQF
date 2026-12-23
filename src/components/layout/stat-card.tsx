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
    <Card data-slot="stat"
      className={cn(
        "flex flex-col justify-between gap-2 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-sm motion-reduce:transform-none motion-reduce:transition-none",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="label-caps text-muted-foreground">{label}</span>
        {Icon ? (
          <Icon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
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
