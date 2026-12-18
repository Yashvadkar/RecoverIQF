import { cn } from "@/lib/utils";

export interface RecoverIQLogoProps {
  compact?: boolean;
  className?: string;
  markClassName?: string;
  textClassName?: string;
}

/**
 * Institutional geometric mark for RecoverIQ:
 * a structured ledger frame with an ascending recovery bar.
 */
export function RecoverIQLogo({
  compact = false,
  className,
  markClassName,
  textClassName,
}: RecoverIQLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn("size-7 shrink-0", markClassName)}
      >
        <rect
          x="2"
          y="2"
          width="24"
          height="24"
          rx="6"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M8.5 18.5V14.5M14 18.5V11M19.5 18.5V8.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      {!compact ? (
        <span
          className={cn(
            "text-lg font-bold tracking-tight",
            textClassName
          )}
        >
          RecoverIQ
        </span>
      ) : null}
    </span>
  );
}
