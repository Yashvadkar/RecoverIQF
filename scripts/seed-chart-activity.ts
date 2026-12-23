// Preview with: npx tsx scripts/seed-chart-activity.ts
// Add --apply to populate only the six branches from import-demo.ts.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";
import { config } from "dotenv";
import { getDayKeyIST } from "../src/lib/format";

config({ path: ".env.local" });
const env = process.env;
const db = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const branches = ["PNQ", "NAG", "BLR", "MYS", "AMD", "SRT"];
const scripts = {
  p: ["Salary credited. I will pay on Friday.", "I have arranged the money for the pending EMI.", "Ready to pay after checking the statement."],
  n: ["Requested a copy of the account statement.", "Asked for a callback after work.", "Checking the last debit with the bank."],
  d: ["I cannot pay this week. My salary is delayed.", "I lost my job and need a revised schedule.", "There is no money left after medical expenses."],
};
const mixes = ["ppnnpdpp", "pnppn", "pndnpndn", "dnppnd", "dnddpnddnd", "nddpndd"];
const dayMs = 86400000;
const stamp = (ago: number, hour: number, minute: number) =>
  new Date(getDayKeyIST(Date.now() - ago * dayMs) + "T" + hour + ":" + minute + ":00+05:30").toISOString();

async function main() {
  if (env.DEMO_MODE !== "true") throw Error("DEMO_MODE must be true");
  const { data: cases } = await db.from("cases")
    .select("id,created_at,assigned_agent_id,status,channel,overdue_amount,amount_recovered,loan_accounts!inner(account_number)")
    .throwOnError();
  const accounts = new Map(cases.map(c => [c.loan_accounts.account_number, c]));
  if (cases.length !== 204 || accounts.size !== 204) throw Error("Expected the 204-case demo import");
  const { data: flags } = await db.from("config").select("key,value")
    .in("key", ["demo_data", "demo_activity_seeded", "demo_chart_seed"]).throwOnError();
  if (flags.some(f => f.key === "demo_chart_seed" && f.value === "complete")) {
    console.log("Chart activity already seeded.");
    return;
  }
  const resuming = flags.some(f => f.key === "demo_chart_seed" && f.value === "pending");
  const { data: previous } = await db.from("payments").select("id,case_id,gateway_order_id,amount,status,created_at").throwOnError();
  const { data: existingNotes } = await db.from("borrower_notes").select("id").throwOnError();
  if (!resuming && (previous.length || existingNotes.length || flags.some(f => f.value === true))) {
    throw Error("Expected a fresh demo without prior activity seeding");
  }

  const notes: Database["public"]["Tables"]["borrower_notes"]["Insert"][] = [];
  const orders = [];
  for (const [i, code] of branches.entries()) {
    const rows = Array.from({ length: 34 }, (_, j) => {
      const key = code + "-LN-" + String(i * 34 + j + 1).padStart(6, "0");
      const row = accounts.get(key);
      if (!row) throw Error("Demo account mismatch");
      return row;
    });
    const field = rows.filter(c => c.channel === "field" && c.assigned_agent_id && c.status === "assigned");
    const digital = rows.filter(c => c.channel === "digital" && (c.status === "new" ||
      previous.some(p => p.case_id === c.id && p.gateway_order_id.startsWith("plink_DEMO_CHART_"))));
    if (field.length < mixes[i].length || digital.length < 5) throw Error("Unexpected demo distribution");
    for (const [j, mood] of [...mixes[i]].entries()) {
      const c = field[j];
      if (!c.assigned_agent_id) throw Error("Missing field agent");
      const id = "d31a0000-0000-4000-9000-" + String(i * 100 + j).padStart(12, "0");
      if (existingNotes.some(n => n.id === id)) continue;
      notes.push({ id, case_id: c.id, agent_id: c.assigned_agent_id,
        body: scripts[mood as keyof typeof scripts][(i + j) % 3], language: "en", source: "typed",
        recorded_at: stamp(1 + j % 2, 10 + (i + j) % 8, 10 + j * 4) });
    }
    // Full digital settlements and partial field payments, spread over the past 16 days.
    for (const [j, c] of [...digital.slice(0, 5), ...field.slice(-2)].entries()) {
      const key = "DEMO_CHART_" + c.loan_accounts.account_number;
      const amount = Math.round(c.overdue_amount * (j < 5 ? 1 : j === 5 ? .35 : .6));
      const created = stamp(1 + (i * 7 + j * 3) % 16, 10 + (i + j) % 8, 10 + j * 5);
      const link = "plink_" + key;
      const prior = previous.find(p => p.gateway_order_id === link);
      if (prior && (prior.case_id !== c.id || prior.amount !== amount)) throw Error("Payment mismatch");
      if (!prior && c.amount_recovered !== 0) throw Error("Unexpected recovery");
      const created_at = prior?.created_at ?? created;
      if (Date.parse(created_at) < Date.parse(c.created_at)) throw Error("Payment predates case");
      orders.push({ case_id: c.id, amount, gateway_order_id: link, created_at, key, prior });
    }
  }

  console.log("New notes:", notes.length, "Planned demo payments:", orders.length,
    "Total INR:", orders.reduce((sum, p) => sum + p.amount, 0));
  if (!process.argv.includes("--apply")) return;

  await db.from("config").upsert([
    { key: "demo_data", value: true, description: "Show demo data badge" },
    { key: "demo_chart_seed", value: "pending", description: "Collections and sentiment demo" },
  ]).throwOnError();
  if (notes.length) await db.from("borrower_notes").insert(notes).throwOnError();
  const pending = orders.filter(o => !o.prior).map(({ case_id, amount, gateway_order_id, created_at }) =>
    ({ case_id, amount, gateway_order_id, created_at, method: "payment_link", status: "initiated" as const }));
  if (pending.length) await db.from("payments").insert(pending).throwOnError();
  // Same local event simulation as seed-activity.ts. No gateway or messaging requests.
  for (const [i, order] of orders.entries()) {
    const { key, gateway_order_id, created_at } = order;
    const amount = order.amount * 100;
    if (order.prior?.status !== "confirmed") {
      const { data } = await db.rpc("apply_payment_event", {
        p_event_id: "evt_" + key,
        p_event: { event: "payment_link.paid", payload: {
          payment_link: { entity: { id: gateway_order_id, amount, status: "paid" } },
          payment: { entity: { id: "pay_" + key, amount, status: "captured",
            method: ["upi", "upi", "netbanking", "upi", "card"][i % 5] } },
        } },
      }).throwOnError();
      if (!data || typeof data !== "object" || !("result" in data) || data.result !== "confirmed") {
        throw Error("Unexpected demo event result");
      }
    }
    await db.from("payments").update({ confirmed_at: new Date(Date.parse(created_at) + (i % 12 + 2) * 60000).toISOString() })
      .eq("gateway_order_id", gateway_order_id).eq("status", "confirmed").select("id").single().throwOnError();
  }
  await db.from("config").update({ value: "complete" }).eq("key", "demo_chart_seed").throwOnError();
  console.log("Demo collections and notes complete.");
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
