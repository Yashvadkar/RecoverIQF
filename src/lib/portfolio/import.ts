import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ApiUser } from "@/lib/api-auth";
import type { Json } from "@/types/database";
import { validateCsv, type RowError, type ValidatedRow } from "./parse";

export type PreviewResult =
  | { ok: false; fatal: string }
  | { ok: true; mode: "preview"; totalRows: number; validRows: number; invalidRows: number; newAccounts: number; existingAccounts: number; errors: RowError[]; errorCount: number };

export type CommitResult =
  | { ok: false; fatal: string }
  | { ok: false; reason: "validation"; errors: RowError[]; errorCount: number }
  | { ok: true; mode: "commit"; importId: string | null; inserted: number; updated: number; unchanged: number; rejected: number; skippedInvalid: number; rescored: number; allocated: number; errors: RowError[] };

type Checked =
  | { ok: false; fatal: string }
  | { ok: true; fatal: null; valid: ValidatedRow[]; errors: RowError[]; existing: Set<string>; totalRows: number };

async function check(csv: string, user: ApiUser): Promise<Checked> {
  const v = validateCsv(csv);
  if (v.fatal) return { ok: false, fatal: v.fatal };
  const admin = createAdminClient();
  const { data: branches } = await admin.from("branches").select("id,name,region_id");
  const byName = new Map((branches ?? []).map((b) => [b.name, b]));
  const regionOfBranch = new Map((branches ?? []).map((b) => [b.id, b.region_id]));

  const errors: RowError[] = [...v.errors];
  const inScope: ValidatedRow[] = [];
  for (const r of v.rows) {
    const b = byName.get(r.data.branch_name);
    if (!b) errors.push({ row: r.row, account: r.data.account_number, message: `unknown branch "${r.data.branch_name}"` });
    else if (user.role === "l1_manager" && b.region_id !== user.regionId) errors.push({ row: r.row, account: r.data.account_number, message: "this branch is outside your region" });
    else inScope.push(r);
  }

  // An existing account may only be updated by someone who owns its region (stops overwriting another region's data).
  const existing = new Set<string>();
  const foreign = new Set<string>();
  const accounts = inScope.map((r) => r.data.account_number);
  for (let i = 0; i < accounts.length; i += 200) {
    const { data } = await admin.from("loan_accounts").select("account_number, branch_id").in("account_number", accounts.slice(i, i + 200));
    for (const a of data ?? []) {
      existing.add(a.account_number);
      if (user.role === "l1_manager" && regionOfBranch.get(a.branch_id) !== user.regionId) foreign.add(a.account_number);
    }
  }
  const valid = inScope.filter((r) => {
    if (!foreign.has(r.data.account_number)) return true;
    errors.push({ row: r.row, account: r.data.account_number, message: "this account belongs to another region" });
    return false;
  });
  errors.sort((a, b) => a.row - b.row);
  return { ok: true, fatal: null, valid, errors, existing, totalRows: v.totalRows };
}

export async function previewImport(csv: string, user: ApiUser): Promise<PreviewResult> {
  const c = await check(csv, user);
  if (!c.ok) return { ok: false, fatal: c.fatal };
  const newAccounts = c.valid.filter((r) => !c.existing.has(r.data.account_number)).length;
  return {
    ok: true, mode: "preview", totalRows: c.totalRows, validRows: c.valid.length, invalidRows: c.totalRows - c.valid.length,
    newAccounts, existingAccounts: c.valid.length - newAccounts, errors: c.errors.slice(0, 50), errorCount: c.errors.length,
  };
}

export async function commitImport(csv: string, user: ApiUser, opts: { skipInvalid: boolean; filename?: string }): Promise<CommitResult> {
  const c = await check(csv, user);
  if (!c.ok) return { ok: false, fatal: c.fatal };
  const invalid = c.totalRows - c.valid.length;
  if (invalid > 0 && !opts.skipInvalid) return { ok: false, reason: "validation", errors: c.errors.slice(0, 50), errorCount: c.errors.length };
  if (c.valid.length === 0) return { ok: false, fatal: "There are no valid rows to import" };

  const admin = createAdminClient();
  const rowOf = new Map(c.valid.map((r) => [r.data.account_number, r.row]));
  const totals = { inserted: 0, updated: 0, unchanged: 0, rejected: 0 };
  const errors: RowError[] = [...c.errors];

  for (let i = 0; i < c.valid.length; i += 50) {
    const batch = c.valid.slice(i, i + 50);
    const { data, error } = await admin.rpc("intake_overdue_accounts", { p_rows: batch.map((r) => r.data) as unknown as Json, p_actor: user.id });
    if (error) throw new Error(error.message);
    const res = data as unknown as typeof totals & { errors: { account?: string; error: string }[] };
    totals.inserted += res.inserted; totals.updated += res.updated; totals.unchanged += res.unchanged; totals.rejected += res.rejected;
    for (const e of res.errors) errors.push({ row: rowOf.get(e.account ?? "") ?? 0, account: e.account, message: e.error });
  }

  // Score and route the touched cases, then allocate any unassigned field cases.
  const caseIds: string[] = [];
  const accounts = c.valid.map((r) => r.data.account_number);
  for (let i = 0; i < accounts.length; i += 200) {
    const { data: accts } = await admin.from("loan_accounts").select("id").in("account_number", accounts.slice(i, i + 200));
    const ids = (accts ?? []).map((a) => a.id);
    if (!ids.length) continue;
    const { data: cs } = await admin.from("cases").select("id").in("account_id", ids);
    caseIds.push(...(cs ?? []).map((x) => x.id));
  }
  let rescored = 0;
  for (let i = 0; i < caseIds.length; i += 500) {
    const { data } = await admin.rpc("score_cases", { p_case_ids: caseIds.slice(i, i + 500), p_actor: user.id });
    rescored += Number((data as { updated?: number } | null)?.updated ?? 0);
  }
  const { data: al } = await admin.rpc("allocate_cases", { p_actor: user.id });
  const allocated = Number((al as { allocated?: number } | null)?.allocated ?? 0);

  const { data: run } = await admin.from("import_runs").insert({
    actor_id: user.id, filename: opts.filename?.slice(0, 120) ?? null, rows_total: c.totalRows,
    inserted: totals.inserted, updated: totals.updated, unchanged: totals.unchanged,
    rejected: totals.rejected, skipped_invalid: invalid,
  }).select("id").single();

  errors.sort((a, b) => a.row - b.row);
  return { ok: true, mode: "commit", importId: run?.id ?? null, ...totals, skippedInvalid: invalid, rescored, allocated, errors: errors.slice(0, 50) };
}