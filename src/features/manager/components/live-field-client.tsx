"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState, SkeletonBlock } from "@/components/ui/states";
import type { LiveFieldActivityRow } from "@/features/manager/queries";
import { useRealtimeTable } from "@/hooks/use-realtime-table";
import { formatDateTimeIST, formatMaskedValue } from "@/lib/format";

const LiveFieldMap = dynamic(
  () =>
    import("@/features/manager/components/live-field-map").then(
      (m) => m.LiveFieldMap
    ),
  {
    ssr: false,
    loading: () => <SkeletonBlock className="h-80 w-full" />,
  }
);

export function LiveFieldClient({ items }: { items: LiveFieldActivityRow[] }) {
  const router = useRouter();

  useRealtimeTable({
    table: "visits",
    event: "INSERT",
    onChange: () => {
      router.refresh();
    },
  });

  if (items.length === 0) {
    return (
      <EmptyState
        icon={MapPin}
        message="No field check-ins recorded in the last 24 hours."
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <LiveFieldMap items={items} />

      <div className="flex flex-col gap-2.5">
        <h2 className="label-caps text-muted-foreground">
          Last 24 hours ({items.length})
        </h2>
        <div className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
          {items.map((item) => (
            <Link key={item.id} href={`/manager/cases/${item.case_id}`}>
              <Card className="space-y-1 py-3 transition-colors duration-150 hover:border-primary/40">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold">{item.agent_name ?? "Agent"}</span>
                  <span className="text-caption text-muted-foreground tabular-nums">
                    {formatDateTimeIST(item.checked_in_at)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-caption text-muted-foreground">
                  <span className="font-mono">
                    {formatMaskedValue(item.account_masked)}
                  </span>
                  <span className="capitalize">
                    {(item.outcome ?? "visit").replaceAll("_", " ")} ·{" "}
                    {item.city ?? "—"}
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
