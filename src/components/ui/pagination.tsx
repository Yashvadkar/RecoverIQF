"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PaginationProps {
  page: number;
  pageSize: number;
  totalCount: number;
  basePath?: string;
  onPageChange?: (page: number) => void;
  className?: string;
}

/**
 * Server-friendly pagination bar with >= 44px tap targets.
 */
export function Pagination({
  page,
  pageSize,
  totalCount,
  basePath,
  onPageChange,
  className,
}: PaginationProps) {
  const searchParams = useSearchParams();
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = totalCount === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalCount);

  const hasPrev = safePage > 1;
  const hasNext = safePage < totalPages;

  const buildHref = (targetPage: number): string | undefined => {
    if (!basePath) return undefined;
    const sp = new URLSearchParams(searchParams.toString());
    sp.set("page", String(targetPage));
    return `${basePath}?${sp.toString()}`;
  };

  const prevHref = hasPrev ? buildHref(safePage - 1) : undefined;
  const nextHref = hasNext ? buildHref(safePage + 1) : undefined;

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 pt-2",
        className
      )}
    >
      <p className="text-body-sm text-muted-foreground tabular-nums">
        {totalCount === 0
          ? "0 results"
          : `Showing ${startItem}–${endItem} of ${totalCount}`}
      </p>

      <div className="flex items-center gap-2">
        {prevHref ? (
          <Button variant="outline" size="default" asChild>
            <Link href={prevHref}>
              <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Previous</span>
            </Link>
          </Button>
        ) : (
          <Button
            variant="outline"
            size="default"
            disabled={!hasPrev}
            onClick={() => onPageChange?.(safePage - 1)}
          >
            <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Previous</span>
          </Button>
        )}

        <span className="px-2 text-body-sm font-medium text-foreground tabular-nums">
          Page {safePage} of {totalPages}
        </span>

        {nextHref ? (
          <Button variant="outline" size="default" asChild>
            <Link href={nextHref}>
              <span>Next</span>
              <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <Button
            variant="outline"
            size="default"
            disabled={!hasNext}
            onClick={() => onPageChange?.(safePage + 1)}
          >
            <span>Next</span>
            <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </Button>
        )}
      </div>
    </nav>
  );
}
