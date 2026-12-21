"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ExternalLink, MapPin, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

const SuggestVisitsMap = dynamic(
  () => import("./agent-visit-map-inner").then((m) => m.SuggestVisitsMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-72 w-full animate-pulse rounded-xl border border-border bg-muted/40" />
    ),
  }
);

export interface SuggestVisitCase {
  case_id: string;
  account_masked: string;
  masked_name: string;
  status: string;
  pincode: string | null;
  area: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  location_known: boolean;
  distance_km: number | null;
  score: number;
  amount_remaining: number;
  dpd: number;
  next_action: string | null;
  contacts_left: number;
  reasons: Array<{ factor: string; points: number; detail: string }>;
}

export interface SuggestVisitsPayload {
  generated_at: string;
  origin: { lat: number; lng: number } | null;
  origin_basis: "last_visit_today" | "home" | "home_pincode" | "none";
  window: {
    open: boolean;
    start: string;
    end: string;
    reason: null | "quiet_hours" | "excluded_date" | "excluded_weekday";
  };
  locations_are: string;
  method: string;
  cases: SuggestVisitCase[];
}

export function AgentVisitSuggestions() {
  const [data, setData] = React.useState<SuggestVisitsPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadSuggestions = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data: res, error: rpcErr } = await supabase.rpc(
        "suggest_visits" as never,
        { p_limit: 15 } as never
      );
      if (rpcErr) {
        setError(rpcErr.message);
        return;
      }
      setData(res as unknown as SuggestVisitsPayload);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function init() {
      const supabase = createClient();
      const { data: res, error: rpcErr } = await supabase.rpc(
        "suggest_visits" as never,
        { p_limit: 15 } as never
      );
      if (!active) return;
      if (rpcErr) {
        setError(rpcErr.message);
      } else {
        setData(res as unknown as SuggestVisitsPayload);
      }
      setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  const pinnedCases = React.useMemo(
    () =>
      (data?.cases ?? []).filter(
        (c) => c.location_known && c.lat !== null && c.lng !== null
      ),
    [data]
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="size-4 text-primary" aria-hidden="true" />
            Suggested visits
          </CardTitle>
          <p className="mt-0.5 text-caption text-muted-foreground">
            Transparent rule-based priority · Approximate pincode-area centroids, not borrower addresses.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={loadSuggestions}
          disabled={loading}
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p className="text-sm text-danger-ink">{error}</p>
        ) : null}

        {data && !data.window.open ? (
          <div className="flex items-center gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning-ink">
            <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
            <span>
              Contact window closed ({data.window.reason?.replaceAll("_", " ") ?? "quiet hours"}).{" "}
              Active hours: {data.window.start}–{data.window.end} IST.
            </span>
          </div>
        ) : null}

        {pinnedCases.length > 0 ? (
          <div className="space-y-1.5">
            <SuggestVisitsMap cases={pinnedCases} origin={data?.origin ?? null} />
            <p className="text-[11px] text-muted-foreground">
              Pins show approximate pincode area, not the borrower&apos;s address. Map tiles: © OpenStreetMap contributors.
            </p>
          </div>
        ) : null}

        {loading && !data ? (
          <p className="text-sm text-muted-foreground">Loading visit suggestions…</p>
        ) : (data?.cases ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No visit suggestions available.</p>
        ) : (
          <div className="divide-y divide-border">
            {(data?.cases ?? []).map((c) => (
              <div
                key={c.case_id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/agent/cases/${c.case_id}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      {c.masked_name}
                    </Link>
                    <span className="font-mono text-caption text-muted-foreground">
                      {c.account_masked}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs font-medium">
                      Score {c.score}
                    </span>
                    {!c.location_known ? (
                      <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs">
                        Area coordinates unavailable
                      </span>
                    ) : null}
                  </div>
                  <p className="text-caption text-muted-foreground">
                    {c.area ?? "Approximate area"} · {c.city ?? ""} {c.pincode ?? ""} ·{" "}
                    {formatINR(c.amount_remaining)} · {c.dpd} DPD
                    {c.distance_km !== null ? ` · ~${c.distance_km.toFixed(1)} km` : ""}
                  </p>
                  {c.reasons && c.reasons.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {c.reasons.map((r, idx) => (
                        <span
                          key={idx}
                          className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {r.factor}: +{r.points} ({r.detail})
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
                {c.location_known && c.lat !== null && c.lng !== null ? (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lng}#map=15/${c.lat}/${c.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-secondary"
                  >
                    Navigate
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
