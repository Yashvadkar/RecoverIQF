import Dexie, { type Table } from "dexie";
import type { CaseWorklistRow } from "@/features/cases/types";

export interface CachedCaseRecord {
  id: string;
  agent_id: string;
  data: CaseWorklistRow;
  cached_at: number;
}

export type OfflineActionKind = "visit" | "call" | "note" | "promise";

export interface PendingActionRecord {
  id: string;
  kind: OfflineActionKind;
  case_id: string;
  recorded_at: string;
  payload: Record<string, unknown>;
  status: "pending" | "rejected";
  error?: string;
}

export interface PendingAudioRecord {
  id: string;
  case_id: string;
  language: string;
  recorded_at: string;
  blob: Blob;
  status: "pending" | "failed";
  error?: string;
}

class RecoverIQOfflineDB extends Dexie {
  assignedCases!: Table<CachedCaseRecord, string>;
  pendingActions!: Table<PendingActionRecord, string>;
  pendingAudio!: Table<PendingAudioRecord, string>;

  constructor() {
    super("recoveriq_offline");
    this.version(1).stores({
      assignedCases: "id, agent_id, cached_at",
      pendingActions: "id, case_id, recorded_at, status",
      pendingAudio: "id, case_id, recorded_at, status",
    });
  }
}

export const offlineDb = new RecoverIQOfflineDB();

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export async function purgeExpiredCaseCache(): Promise<void> {
  const cutoff = Date.now() - CACHE_TTL_MS;
  await offlineDb.assignedCases.where("cached_at").below(cutoff).delete();
}

export async function clearOfflineStore(): Promise<void> {
  await Promise.all([
    offlineDb.assignedCases.clear(),
    offlineDb.pendingActions.clear(),
    offlineDb.pendingAudio.clear(),
  ]);
}
