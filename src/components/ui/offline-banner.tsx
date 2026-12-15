"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { offlineDb, type PendingActionRecord } from "@/lib/offline/db";
import { syncOfflineQueue } from "@/lib/offline/sync";

export function OfflineBanner() {
  const router = useRouter();
  const { toast } = useToast();
  const online = useOnlineStatus();
  const [pendingCount, setPendingCount] = React.useState(0);
  const [rejectedItems, setRejectedItems] = React.useState<PendingActionRecord[]>([]);
  const [syncing, setSyncing] = React.useState(false);

  const refreshQueue = React.useCallback(async () => {
    try {
      const all = await offlineDb.pendingActions.toArray();
      setPendingCount(all.filter((i) => i.status === "pending").length);
      setRejectedItems(all.filter((i) => i.status === "rejected"));
    } catch {
      // IndexedDB unavailable
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    offlineDb.pendingActions
      .toArray()
      .then((all) => {
        if (cancelled) return;
        setPendingCount(all.filter((i) => i.status === "pending").length);
        setRejectedItems(all.filter((i) => i.status === "rejected"));
      })
      .catch(() => {
        // IndexedDB unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [online]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const summary = await syncOfflineQueue();
      await refreshQueue();
      toast({
        title: "Sync complete",
        description: `${summary.synced} synced, ${summary.rejected} rejected.`,
        tone: summary.rejected > 0 ? "error" : "success",
      });
      router.refresh();
    } catch (err) {
      toast({
        title: "Sync failed",
        description: err instanceof Error ? err.message : "Unable to sync queue.",
        tone: "error",
      });
    } finally {
      setSyncing(false);
    }
  };

  if (online && pendingCount === 0 && rejectedItems.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2">
      {!online ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-body-sm text-warning-ink"
        >
          <WifiOff className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>Offline mode. New actions will be queued on this device.</span>
        </div>
      ) : null}

      {pendingCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 text-body-sm">
          <span className="font-medium tabular-nums">
            {pendingCount} queued {pendingCount === 1 ? "action" : "actions"} waiting to sync
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!online || syncing}
            onClick={handleSync}
          >
            <RefreshCw
              className={`size-4 ${syncing ? "animate-spin" : ""}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{syncing ? "Syncing..." : "Sync now"}</span>
          </Button>
        </div>
      ) : null}

      {rejectedItems.length > 0 ? (
        <div
          role="alert"
          className="space-y-1.5 rounded-xl border border-danger/30 bg-danger-soft p-3 text-body-sm text-danger-ink"
        >
          <p className="font-semibold">
            {rejectedItems.length} queued{" "}
            {rejectedItems.length === 1 ? "item was" : "items were"} rejected:
          </p>
          <ul className="list-disc pl-5 text-caption">
            {rejectedItems.map((item) => (
              <li key={item.id}>
                {item.kind}: {item.error ?? "Rejected by server"}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
