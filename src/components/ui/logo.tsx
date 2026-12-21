import { cn } from "@/lib/utils";

export interface RecoverIQLogoProps {
  compact?: boolean;
  className?: string;
  markClassName?: string;
  textClassName?: string;
}

/**
 * Institutional geometric mark for RecoverIQ:
 * Precision-chamfered ledger shield with an ascending recovery vector
 * and verification node — engineered to scale from 16px to hero sizes.
 */
export function RecoverIQLogo({
  compact = false,
  className,
  markClassName,
  textClassName,
}: RecoverIQLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn("size-8 shrink-0", markClassName)}
      >
        {/* Outer precision-chamfered institutional frame */}
        <path
          d="M9.5 3H22.5L29 9.5V22.5L22.5 29H9.5L3 22.5V9.5L9.5 3Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Inner structural ledger baseline */}
        <path
          d="M8.5 22.5H23.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeOpacity="0.45"
        />
        {/* Ascending recovery bars */}
        <path
          d="M10.5 19.5V15.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M16 19.5V12"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Peak vector + verification node */}
        <path
          d="M21.5 19.5V9.5"
          stroke="#8FA86B"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="21.5" cy="8.5" r="1.75" fill="#8FA86B" />
      </svg>
      {!compact ? (
        <span
          className={cn(
            "inline-flex items-baseline text-lg font-bold tracking-[-0.03em]",
            textClassName
          )}
        >
          <span>Recover</span>
          <span className="font-extrabold text-[#748854] dark:text-[#A6B88A]">IQ</span>
        </span>
      ) : null}
    </span>
  );
}
