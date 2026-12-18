import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const password = process.env.SEED_PASSWORD!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, service, opts);

let failed = false;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
};
const rpc = (c: SupabaseClient, fn: string, args: object = {}) => c.rpc(fn as never, args as never);
async function login(email: string) {
  const c = createClient(url, anon, opts);
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new Error(`login failed for ${email}`);
  return { client: c, id: data.user.id };
}
const IST_MS = 5.5 * 3600 * 1000;
const istDay = (d: number) => new Date(Date.now() + IST_MS - d * 86400000).toISOString().slice(0, 10);
const dow = (d: number) => new Date(`${istDay(d)}T00:00:00Z`).getUTCDay();
const at = (d: number, hhmm: string) => new Date(`${istDay(d)}T${hhmm}:00+05:30`).toISOString();
const cfgVal = async (key: string) => (await admin.from("config").select("value").eq("key", key).single()).data!.value;
const sum = (rows: Record<string, number>[] | null, k: string) => (rows ?? []).reduce((a, r) => a + Number(r[k] ?? 0), 0);

async function main() {
  const exec = await login("anita.kulkarni@recoveriq.demo");
  const vikram = await login("vikram.joshi@recoveriq.demo");
  const neha = await login("neha.patil@recoveriq.demo");
  const sanjay = await login("sanjay.bhosale@recoveriq.demo");
  const rahul = await login("rahul.shinde@recoveriq.demo");
  const stamp = Date.now();
  const keys = ["field_risk_threshold", "nudge_caps", "quiet_hours", "contact_exclusions", "lender_name", "retention", "risk_weights"];
  const orig: Record<string, unknown> = {};
  for (const k of keys) orig[k] = await cfgVal(k);
  const upd = (c: SupabaseClient, key: string, value: unknown, reason = "QA check") => rpc(c, "update_policy", { p_key: key, p_value: value, p_reason: reason });
  const changeIds: string[] = [];

  try {
    // ---------- policy: permissions and validation ----------
    check("an L1 manager cannot change policy", (await upd(vikram.client, "field_risk_threshold", 50)).error?.code === "42501");
    check("an agent cannot change policy", (await upd(rahul.client, "field_risk_threshold", 50)).error?.code === "42501");
    const bad: [string, unknown, RegExp][] = [
      ["field_risk_threshold", 0, /between/], ["field_risk_threshold", 101, /between/], ["field_risk_threshold", 50.5, /whole/],
      ["field_risk_threshold", "x", /number/],
      ["nudge_caps", { per_day: 3, per_week: 2 }, /between/],
      ["quiet_hours", { start: "20:00", end: "08:00", tz: "Asia/Kolkata" }, /08:00 to 19:00/],
      ["quiet_hours", { start: "19:00", end: "07:00", tz: "Asia/Kolkata" }, /08:00 to 19:00/],
      ["quiet_hours", { start: "19:00", end: "08:00", tz: "UTC" }, /Asia\/Kolkata/],
      ["contact_exclusions", { dates: ["2026-13-40"], weekdays: [] }, /invalid date/],
      ["contact_exclusions", { dates: [], weekdays: [0, 1, 2, 3, 4, 5, 6] }, /at least one weekday/],
      ["lender_name", "Bad<script>", /letters/],
      ["retention", { closed_case_days: 5, gateway_payload_days: 90, transcription_log_days: 90 }, /between/],
      ["risk_weights", { dpd: 100 }, /cannot be changed/],
    ];
    const rejected: string[] = [];
    for (const [k, v, re] of bad) {
      const r = await upd(exec.client, k, v);
      if (!re.test(r.error?.message ?? "")) rejected.push(`${k}=${JSON.stringify(v)}`);
    }
    check("13 invalid policy values are all refused with a clear message", rejected.length === 0, rejected.join(" | "));
    check("a reason is required", /reason/.test((await upd(exec.client, "lender_name", "QA Bank", "")).error?.message ?? ""));
    let same = true;
    for (const k of keys) if (JSON.stringify(await cfgVal(k)) !== JSON.stringify(orig[k])) same = false;
    check("refused changes left every setting untouched", same);

    // ---------- policy: valid change is recorded, then restored ----------
    const ok = await upd(exec.client, "lender_name", "QA Bank (Test)", "Testing policy history");
    check("the executive can change a setting", !ok.error, ok.error?.message ?? "");
    const row = (await admin.from("config").select("value,updated_by").eq("key", "lender_name").single()).data;
    check("the new value is live and attributed", row?.value === "QA Bank (Test)" && row.updated_by === exec.id);
    const hist = (await admin.from("policy_changes").select("id,key,reason,changed_by,old_value").eq("key", "lender_name").order("created_at", { ascending: false }).limit(1).single()).data;
    if (hist) changeIds.push(hist.id);
    check("the change is in the history with its reason", hist?.reason === "Testing policy history" && hist.changed_by === exec.id && hist.old_value === orig.lender_name);
    check("an L1 manager can read the history", ((await vikram.client.from("policy_changes").select("id").limit(1)).data ?? []).length === 1);
    const l2h = await neha.client.from("policy_changes").select("id").limit(1);
    check("an L2 manager cannot", !l2h.error && (l2h.data ?? []).length === 0);
    const thr = await upd(exec.client, "field_risk_threshold", orig.field_risk_threshold, "Re-applying the same threshold");
    check("re-applying the routing threshold re-runs scoring harmlessly", !thr.error, thr.error?.message ?? "");

    // ---------- excluded dates and weekdays ----------
    const { data: fcs } = await admin.from("cases").select("id,contact_attempts").eq("assigned_agent_id", rahul.id).eq("status", "assigned").eq("contact_attempts", 0).limit(1);
    const fieldCase = fcs?.[0]?.id as string | undefined;
    const visit = () => ({ kind: "visit", id: randomUUID(), case_id: fieldCase, checked_in_at: at(1, "11:00"), lat: 18.53, lng: 73.84, accuracy_m: 10, outcome: "not_home" });
    if (!fieldCase) check("a fresh field case exists for the exclusion test", false);
    else {
      await upd(exec.client, "contact_exclusions", { dates: [istDay(1)], weekdays: [] }, "QA: exclude yesterday");
      const r1 = (await rpc(rahul.client, "sync_agent_batch", { p_items: [visit()] })).data as { status: string; error?: string }[];
      check("an excluded date blocks a field visit", r1?.[0]?.status === "rejected" && /excluded_date/.test(r1[0].error ?? ""), r1?.[0]?.error);
      await upd(exec.client, "contact_exclusions", { dates: [], weekdays: [dow(1)] }, "QA: exclude that weekday");
      const r2 = (await rpc(rahul.client, "sync_agent_batch", { p_items: [visit()] })).data as { status: string; error?: string }[];
      check("an excluded weekday blocks a field visit", r2?.[0]?.status === "rejected" && /excluded_weekday/.test(r2[0].error ?? ""), r2?.[0]?.error);
    }
    const { data: cands } = await admin.from("cases").select("id").eq("channel", "digital").eq("status", "new").order("risk_score", { ascending: true }).limit(25);
    let nudgeCase: string | undefined;
    for (const c of cands ?? []) {
      if ((await rpc(admin, "can_nudge", { p_case_id: c.id, p_channel: "sms", p_at: at(0, "11:00") })).data === null) { nudgeCase = c.id; break; }
    }
    if (!nudgeCase) check("a nudgeable digital case exists for the exclusion test", false);
    else {
      const can = async () => (await rpc(admin, "can_nudge", { p_case_id: nudgeCase, p_channel: "sms", p_at: at(0, "11:00") })).data;
      await upd(exec.client, "contact_exclusions", { dates: [istDay(0)], weekdays: [] }, "QA: exclude today");
      check("an excluded date blocks reminders", (await can()) === "excluded_date");
      await upd(exec.client, "contact_exclusions", { dates: [], weekdays: [dow(0)] }, "QA: exclude today's weekday");
      check("an excluded weekday blocks reminders", (await can()) === "excluded_weekday");
    }
    await upd(exec.client, "contact_exclusions", orig.contact_exclusions, "QA: restore");
    check("exclusions are restored and reminders flow again", !!nudgeCase && (await rpc(admin, "can_nudge", { p_case_id: nudgeCase, p_channel: "sms", p_at: at(0, "11:00") })).data === null);

    // ---------- reconciliation (a Pune digital case) ----------
    const { data: br } = await admin.from("branches").select("id,name");
    const puneId = br!.find((b) => b.name === "Pune - Shivajinagar")!.id;
    const { data: pc } = await admin.from("cases").select("id,status,amount_recovered").eq("branch_id", puneId).eq("channel", "digital").eq("status", "new").limit(1);
    if (!pc?.length) { check("a Pune digital case exists", false); }
    else {
      const caseId = pc[0].id as string;
      const tables = ["nudges", "payments", "case_events"];
      const before: Record<string, Set<string>> = {};
      for (const t of tables) before[t] = new Set(((await admin.from(t).select("id").eq("case_id", caseId)).data ?? []).map((r: { id: string }) => r.id));
      const old = new Date(Date.now() - 10 * 86400000).toISOString();
      try {
        await admin.from("payments").insert({ case_id: caseId, amount: 400, method: "payment_link", status: "initiated", gateway_order_id: `plink_QA_OPS_${stamp}_a`, created_at: old });
        await admin.from("payments").insert({ case_id: caseId, amount: 300, method: "payment_link", status: "failed", failure_reason: "link_expired", gateway_order_id: `plink_QA_OPS_${stamp}_b` });
        const pm = (await admin.from("payments").insert({ case_id: caseId, amount: 500, method: "payment_link", status: "initiated", gateway_order_id: `plink_QA_OPS_${stamp}_c`, short_url: "https://rzp.io/i/qaops" }).select("id").single()).data!;
        await rpc(admin, "apply_payment_event", { p_event_id: `evt_qa_ops_${stamp}`, p_event: { event: "payment_link.paid", payload: {
          payment_link: { entity: { id: `plink_QA_OPS_${stamp}_c`, reference_id: pm.id, amount: 40000, status: "paid" } },
          payment: { entity: { id: `pay_QA_OPS_${stamp}`, amount: 40000, status: "captured", method: "upi" } } } } });
        await admin.from("cases").update({ amount_recovered: 123 }).eq("id", caseId);

       const kinds = async (c: SupabaseClient) => {
  const r = await c.from("reconciliation_exceptions").select("kind").eq("case_id", caseId);
  if (r.error) return "ERR " + r.error.message;
  return (r.data ?? []).map((x: { kind: string }) => x.kind).sort().join(",");
};
        const want = "amount_mismatch,failed_link,recovered_drift,stale_pending";
        check("the executive sees all four exception kinds for the case", (await kinds(exec.client)) === want, await kinds(exec.client));
        check("the Pune L2 manager sees them too", (await kinds(neha.client)) === want);
        check("the Nagpur L2 manager does not", (await kinds(sanjay.client)) === "");
        const summ = (await exec.client.from("reconciliation_summary").select("exception_count").single()).data;
        check("the summary counts the exceptions", (summ?.exception_count ?? 0) >= 4, String(summ?.exception_count));
        await admin.from("cases").update({ amount_recovered: 0 }).eq("id", caseId);
        check("fixing the amount clears the drift", !(await kinds(exec.client)).includes("recovered_drift"));

        // ---------- outreach ----------
        const snap = async () => ({
          sent: sum((await exec.client.from("outreach_by_day").select("sent")).data, "sent"),
          blocked: sum((await exec.client.from("outreach_by_day").select("blocked")).data, "blocked"),
          failed: sum((await exec.client.from("outreach_by_day").select("failed")).data, "failed"),
          cap: sum(((await exec.client.from("outreach_blocked_reasons").select("nudges").eq("reason", "daily_cap")).data), "nudges"),
          conv: (await exec.client.from("outreach_conversion").select("*").single()).data as { reminders_sent: number; paid_within_7_days: number },
        });
        const b0 = await snap();
        const twoDays = new Date(Date.now() - 2 * 86400000).toISOString();
        const now = new Date().toISOString();
        await admin.from("payments").insert({
          case_id: caseId,
          amount: 500,
          method: "payment_link",
          status: "confirmed",
          gateway_order_id: `plink_QA_OPS_${stamp}_confirmed`,
          gateway_payment_id: `pay_QA_OPS_${stamp}_confirmed`,
          confirmed_at: now,
          created_at: now,
        });
        await admin.from("nudges").insert([
          { case_id: caseId, channel: "sms", kind: "payment_link", status: "sent", sent_at: twoDays, created_at: twoDays },
          { case_id: caseId, channel: "sms", kind: "payment_link", status: "blocked", blocked_reason: "daily_cap", created_at: now },
          { case_id: caseId, channel: "email", kind: "payment_link", status: "failed", error: "email_rejected", created_at: now },
        ]);
        const b1 = await snap();
        check("outreach counts sent, blocked and failed messages", b1.sent - b0.sent === 1 && b1.blocked - b0.blocked === 1 && b1.failed - b0.failed === 1, JSON.stringify({ s: b1.sent - b0.sent, b: b1.blocked - b0.blocked, f: b1.failed - b0.failed }));
        check("blocked reasons are broken down", b1.cap - b0.cap === 1);
        check("a confirmed payment within 7 days of a reminder counts as converted (inserted directly to test the view)",
          b1.conv.reminders_sent - b0.conv.reminders_sent === 1 && b1.conv.paid_within_7_days - b0.conv.paid_within_7_days === 1, JSON.stringify(b1.conv));
      } finally {
        for (const t of tables) {
          const { data } = await admin.from(t).select("id").eq("case_id", caseId);
          const del = (data ?? []).map((r: { id: string }) => r.id).filter((id: string) => !before[t].has(id));
          if (del.length) await admin.from(t).delete().in("id", del);
        }
        await admin.from("payment_events").delete().eq("gateway_event_id", `evt_qa_ops_${stamp}`);
        await admin.from("cases").update({ status: pc[0].status, amount_recovered: pc[0].amount_recovered }).eq("id", caseId);
      }
    }

    // ---------- segments ----------
    const { data: open } = await admin.from("cases").select("id,overdue_amount,amount_recovered").not("status", "in", "(paid,closed)").limit(10000);
    const seg = (await exec.client.from("portfolio_segments").select("cases,amount_remaining")).data ?? [];
    check("every open case appears in exactly one segment", sum(seg, "cases") === (open ?? []).length, `${sum(seg, "cases")} vs ${(open ?? []).length}`);
    const remaining = (open ?? []).reduce((a: number, c: { overdue_amount: number; amount_recovered: number }) => a + Number(c.overdue_amount) - Number(c.amount_recovered), 0);
    check("segment amounts add up to the remaining overdue amount", Math.abs(sum(seg, "amount_remaining") - remaining) < 0.05);
    const agentSeg = sum((await rahul.client.from("portfolio_segments").select("cases")).data, "cases");
    const mine = (await admin.from("cases").select("id", { count: "exact", head: true }).eq("assigned_agent_id", rahul.id).not("status", "in", "(paid,closed)")).count ?? 0;
    check("an agent's segments cover only their own cases", agentSeg === mine, `${agentSeg} vs ${mine}`);
  } finally {
    // restore every setting through the same validated path (and tidy the QA history rows)
    for (const k of keys) {
      if (k === "risk_weights") continue;
      if (JSON.stringify(await cfgVal(k)) !== JSON.stringify(orig[k])) await upd(exec.client, k, orig[k], "QA: restore");
    }
    await admin.from("policy_changes").delete().like("reason", "QA%");
    if (changeIds.length) await admin.from("policy_changes").delete().in("id", changeIds);
    await admin.from("policy_changes").delete().eq("reason", "Testing policy history").eq("changed_by", exec.id);
    await admin.from("policy_changes").delete().eq("reason", "Re-applying the same threshold");
  }

  let restored = true;
  for (const k of keys) if (JSON.stringify(await cfgVal(k)) !== JSON.stringify(orig[k])) restored = false;
  check("every setting is back to its original value", restored);
  console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });