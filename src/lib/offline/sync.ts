"use client";

import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/types/database";
import { offlineDb, type PendingActionRecord } from "./db";

export interface SyncBatchItemResult {
  id: string;
  kind: string;
  status: "accepted" | "duplicate" | "rejected";
  error?: string;
}

export interface SyncSummary {
  synced: number;
  rejected: number;
  results: SyncBatchItemResult[];
}

function toBatchItem(item: PendingActionRecord): Record<string, unknown> {
  return {
    kind: item.kind,
    id: item.id,
    case_id: item.case_id,
    ...item.payload,
  };
}

/**
 * Replays pending offline actions in recorded_at order (max 200 per batch)
 * via `sync_agent_batch`. Accepted and duplicate items are removed from the queue;
 * rejected items remain visible with their database error message.
 */
export async function syncOfflineQueue(): Promise<SyncSummary> {
  const pending = await offlineDb.pendingActions
    .where("status")
    .equals("pending")
    .sortBy("recorded_at");

  if (pending.length === 0) {
    return { synced: 0, rejected: 0, results: [] };
  }

  const batch = pending.slice(0, 200);
  const supabase = createClient();
  const { data, error } = await supabase.rpc("sync_agent_batch", {
    p_items: batch.map(toBatchItem) as unknown as Json,
  });

  if (error) {
    throw new Error(error.message);
  }

  const results = Array.isArray(data)
    ? (data as unknown as SyncBatchItemResult[])
    : [];

  let synced = 0;
  let rejected = 0;

  for (const res of results) {
    if (res.status === "accepted" || res.status === "duplicate") {
      await offlineDb.pendingActions.delete(res.id);
      synced += 1;
    } else if (res.status === "rejected") {
      await offlineDb.pendingActions.update(res.id, {
        status: "rejected",
        error: res.error ?? "Rejected by server",
      });
      rejected += 1;
    }
  }

  return { synced, rejected, results };
}
