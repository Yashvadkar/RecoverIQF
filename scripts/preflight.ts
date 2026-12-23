import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local" });

type Level = "PASS" | "WARN" | "FAIL";
let hardFail = false;
const out = (level: Level, name: string, detail = "") => {
  if (level === "FAIL") hardFail = true;
  console.log(`${level}  ${name}${detail ? "  " + detail : ""}`);
};
const ok = (cond: boolean, name: string, detail = "", level: Level = "FAIL") => out(cond ? "PASS" : level, name, detail);
const env = process.env;

async function main() {
  // ---------- environment ----------
  for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "CRON_SECRET", "SEED_PASSWORD"]) {
    ok(!!env[k], `${k} is set`);
  }
  ok((env.RAZORPAY_KEY_ID ?? "").startsWith("rzp_test_"), "Razorpay is in TEST mode", (env.RAZORPAY_KEY_ID ?? "").slice(0, 9));
  ok((env.CRON_SECRET ?? "").length >= 16, "CRON_SECRET is long enough");
  ok((env.RAZORPAY_WEBHOOK_SECRET ?? "").length >= 16, "the webhook secret is long enough");
  ok((env.DEMO_MODE ?? "true").toLowerCase() !== "false", "DEMO_MODE is on (borrowers cannot be messaged by accident)");
  const sms = env.SMS_PROVIDER ?? (env.TEXTBEE_API_KEY ? "textbee" : "console");
  const mail = env.EMAIL_PROVIDER ?? (env.RESEND_API_KEY ? "resend" : "console");
  const speech = env.SPEECH_PROVIDER ?? (env.SARVAM_API_KEY ? "sarvam" : "mock");
  console.log(`INFO  providers: sms=${sms} email=${mail} speech=${speech}`);
  if (sms === "textbee") ok(!!env.DEMO_LIVE_PHONES, "an SMS allow-list is set for real sending", "", "WARN");
  if (mail === "resend") ok(!!env.DEMO_LIVE_EMAILS, "an email allow-list is set for real sending", "", "WARN");
  if (speech === "sarvam") ok(!!env.SARVAM_API_KEY, "the speech key is set");
  ok((env.SEED_PASSWORD ?? "").length >= 14, "the demo password is at least 14 characters", "", "WARN");

  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const rpc = (fn: string, args: object = {}) => admin.rpc(fn as never, args as never);
  const cfg = async (key: string) => (await admin.from("config").select("value").eq("key", key).maybeSingle()).data?.value as Record<string, number> | number | undefined;

  // ---------- configuration ----------
  const w = (await cfg("risk_weights")) as Record<string, number> | undefined;
  ok(!!w && Object.values(w).reduce((a, b) => a + b, 0) === 100, "risk weights sum to 100", JSON.stringify(w));
  const ret = (await cfg("retention")) as Record<string, number> | undefined;
  ok(!!ret && ret.closed_case_days >= 30 && ret.gateway_payload_days >= 7 && ret.transcription_log_days >= 7, "retention periods are above the safety floor", JSON.stringify(ret));
  const thr = await cfg("field_risk_threshold");
  ok(typeof thr === "number" && thr > 0 && thr <= 100, "the field routing threshold is sensible", String(thr));
  const miss = await cfg("default_missed_emis");
  ok(typeof miss === "number" && miss >= 1, "the default rule is a whole number", String(miss));
  const caps = (await cfg("nudge_caps")) as Record<string, number> | undefined;
  ok(!!caps && caps.per_day >= 1 && caps.per_week >= caps.per_day, "nudge caps are sensible", JSON.stringify(caps));
  ok(!!(await cfg("quiet_hours")), "quiet hours are configured");
  ok(!!(await cfg("cost_model")), "the cost model is configured");
  const demo = await cfg("demo_data");
  console.log(`INFO  demo_data flag: ${demo === (true as unknown as number) ? "ON (UI shows the Demo data badge)" : "off"}`);

  // ---------- data and invariants ----------
  const { data: cases } = await admin.from("cases")
    .select("id,status,channel,assigned_agent_id,risk_score,overdue_amount,amount_recovered").limit(10000);
  const cs = cases ?? [];
  const { count: profiles } = await admin.from("profiles").select("id", { count: "exact", head: true });
  const { count: accounts } = await admin.from("loan_accounts").select("id", { count: "exact", head: true });
  console.log(`INFO  ${cs.length} cases, ${accounts} accounts, ${profiles} users`);
  ok(cs.length === accounts, "exactly one case per account");
  ok(cs.length >= 150, "the demo dataset is loaded", String(cs.length), "WARN");
  const open = cs.filter((c) => c.status !== "paid" && c.status !== "closed");
  ok(open.every((c) => c.risk_score !== null), "every open case is scored");
  const unassignedFieldCases = cs.filter((c) => c.channel === "field" && !c.assigned_agent_id && c.status !== "paid" && c.status !== "closed");
  const unexpectedUnassignedFieldCases = unassignedFieldCases.filter((c) => c.status !== "escalated");
  ok(unexpectedUnassignedFieldCases.length === 0, "every open field case has an agent or is escalated", unexpectedUnassignedFieldCases.map((c) => `${c.id} (${c.status})`).join(", "));
  ok(cs.filter((c) => c.channel === "digital" && c.assigned_agent_id).length === 0, "no digital case has an agent");

  const { data: pays } = await admin.from("payments").select("case_id,amount,status,created_at").limit(20000);
  const sums = new Map<string, number>();
  for (const p of pays ?? []) if (p.status === "confirmed") sums.set(p.case_id, (sums.get(p.case_id) ?? 0) + Number(p.amount));
  const closed = cs.filter((c) => c.status === "paid" || c.status === "closed");
  ok(closed.every((c) => sums.has(c.id)), "every paid or closed case has a confirmed payment", `${closed.length} checked`);
  const drift = cs.filter((c) => Math.abs((sums.get(c.id) ?? 0) - Number(c.amount_recovered)) > 0.01);
  ok(drift.length === 0, "recovered amounts equal the confirmed payments on every case", drift.map((c) => `${c.id} (${c.status}, case: ${c.amount_recovered}, payments: ${sums.get(c.id) ?? 0})`).join(", "));
  const stale = (pays ?? []).filter((p) => p.status === "initiated" && Date.now() - new Date(p.created_at).getTime() > 3 * 86400000).length;
  ok(stale === 0, "no payment has been pending for more than 3 days", `${stale} stale`, "WARN");
  const { count: queued } = await admin.from("nudges").select("id", { count: "exact", head: true }).eq("status", "queued").lt("created_at", new Date(Date.now() - 86400000).toISOString());
  ok((queued ?? 0) === 0, "no nudge has been queued for more than a day", `${queued} stuck`, "WARN");

  // ---------- jobs and audit trail ----------
  const jobs = (await rpc("cron_status")).data as { name: string; active: boolean; last_status: string | null }[] | { error: string };
  if (Array.isArray(jobs)) {
    for (const name of ["sweep-promises", "retention"]) {
      const j = jobs.find((x) => x.name === name);
      ok(!!j && j.active, `scheduled job "${name}" exists and is active`);
      if (j) ok(j.last_status === "succeeded" || j.last_status === null, `job "${name}" last run`, String(j.last_status), "WARN");
    }
  } else out("WARN", "could not read the scheduled jobs", jobs.error);
  const chain = (await rpc("verify_audit_chain")).data as { ok: boolean; chain_rows: number; head: string | null };
  ok(chain?.ok === true, "the audit trail verifies", `${chain?.chain_rows} chained rows, head ${(chain?.head ?? "").slice(0, 12)}`);

  console.log(hardFail ? "\nPREFLIGHT FAILED: fix the FAIL lines before the demo" : "\nPREFLIGHT OK (check any WARN lines)");
  process.exit(hardFail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });