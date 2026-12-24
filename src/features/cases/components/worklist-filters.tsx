"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Search } from "lucide-react";
import { parseCity } from "../city";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select";
import { buildQueryHref, type SearchParamInput } from "@/lib/ui/search-params";

interface WorklistFiltersBarProps {
  basePath: string;
  currentParams: SearchParamInput;
  city?: string;
  totalCount: number;
  dpdBucket?: string;
  nextAction?: string;
  status?: string;
}

const ALL_VALUE = "__all__";

export function WorklistFiltersBar({
  basePath,
  currentParams,
  totalCount,
  city,
  dpdBucket,
  nextAction,
  status,
}: WorklistFiltersBarProps) {
  const router = useRouter();
  const [cityError, setCityError] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const hasFilters = Boolean(city || dpdBucket || nextAction || status);

  const updateFilter = (key: string, value: string) => {
    const next = value === ALL_VALUE ? undefined : value;
    startTransition(() => router.push(
      buildQueryHref(basePath, currentParams, { [key]: next, page: 1 }),
      { scroll: false }
    ));
  };

  return (
    <section id="queue" aria-label="Case filters" aria-busy={pending}
      className="scroll-mt-20 space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 aria-live="polite" className="font-semibold tabular-nums">
          {pending ? "Updating cases…" : totalCount + (totalCount === 1 ? " case" : " cases")}
        </h2>
        <form role="search" className="flex min-w-0 flex-auto items-center gap-2 sm:max-w-sm"
          onSubmit={(event) => {
            event.preventDefault();
            const value = String(new FormData(event.currentTarget).get("city") ?? "").trim();
            if (value && !parseCity(value)) return setCityError(true);
            setCityError(false);
            updateFilter("city", value);
          }}>
          <input type="search" name="city" aria-label="Search by city" maxLength={64}
            onChange={() => setCityError(false)} aria-invalid={cityError} key={city ?? ""} defaultValue={city ?? ""} placeholder="Search by city"
            className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-base outline-offset-2" />
          <Button aria-label="Search cases" type="submit" disabled={pending} className="size-11">
            <Search className="size-4" aria-hidden />
          </Button>
        </form>
      </div>
      {cityError && <p role="alert" className="text-sm text-destructive">Enter a city name without numbers or wildcards.</p>}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick status filters">
        {[
          ["promise_made", "Promises"],
          ["dispute", "Disputes"],
          ["escalated", "Escalations"],
          ["paid", "Paid"],
        ].map(([value, label]) => (
          <button type="button" key={value} aria-pressed={status === value} disabled={pending}
            onClick={() => updateFilter("status", status === value ? ALL_VALUE : value)}
            className="min-h-10 cursor-pointer rounded-full border border-border px-3 text-sm font-medium transition-colors hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground motion-reduce:transition-none">
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
        <SelectField
          label="DPD bucket"
          value={dpdBucket ?? ALL_VALUE}
          onValueChange={(v) => updateFilter("dpd_bucket", v)}
          options={[
            { value: ALL_VALUE, label: "All buckets" },
            { value: "0-30", label: "0–30 days" },
            { value: "31-60", label: "31–60 days" },
            { value: "61-90", label: "61–90 days" },
            { value: "90+", label: "90+ days" },
          ]}
        />

        <SelectField
          label="Next action"
          value={nextAction ?? ALL_VALUE}
          onValueChange={(v) => updateFilter("next_action", v)}
          options={[
            { value: ALL_VALUE, label: "All actions" },
            { value: "resolve_dispute", label: "Resolve dispute" },
            { value: "follow_up_promise", label: "Follow up promise" },
            { value: "first_contact", label: "First contact" },
            { value: "revisit", label: "Revisit" },
            { value: "monitor", label: "Monitor" },
          ]}
        />

        <SelectField
          label="Status"
          value={status ?? ALL_VALUE}
          onValueChange={(v) => updateFilter("status", v)}
          options={[
            { value: ALL_VALUE, label: "All statuses" },
            { value: "assigned", label: "Assigned" },
            { value: "in_progress", label: "In progress" },
            { value: "promise_made", label: "Promise made" },
            { value: "dispute", label: "Dispute" },
            { value: "escalated", label: "Escalated" },
            { value: "paid", label: "Paid" },
          ]}
        />

        {hasFilters ? (
          <Button
            variant="outline"
            size="field"
            onClick={() => startTransition(() => router.push(basePath, { scroll: false }))}
            className="w-full lg:w-auto"
          >
            <RotateCcw className="size-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Reset</span>
          </Button>
        ) : null}
      </div>
    </section>
  );
}
