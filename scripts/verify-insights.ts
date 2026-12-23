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
const near = (a: number, b: number, eps = 0.011) => Math.abs(a - b) <= eps;
const openStatus = (s: string) => s !== "paid" && s !== "closed";

const SAMPLES = [
  { lang: "en", body: "Salary was delayed this month, I will pay next week.", expect: 1 },
  { lang: "hi", body: "तनख्वाह देर से आई है, अगले हफ़्ते पैसे दे दूँगा।", expect: 1 },
  { lang: "hi", body: "पैसे दे दूंगा, थोड़ा समय चाहिए।", expect: 1 },
  { lang: "mr", body: "पगार उशिरा झाला, पुढच्या आठवड्यात पैसे देतो.", expect: 1 },
  { lang: "kn", body: "ಸಂಬಳ ತಡವಾಗಿದೆ, ಮುಂದಿನ ವಾರ ಹಣ ಕೊಡುತ್ತೇನೆ.", expect: 1 },
  { lang: "gu", body: "પગાર મોડો આવ્યો છે, આવતા અઠવાડિયે ચૂકવી દઈશ.", expect: 1 },
  { lang: "en", body: "I will not pay, stop calling me.", expect: -1 },
  { lang: "hi", body: "मैं नहीं दूँगा, बार-बार फोन मत करो।", expect: -1 },
  { lang: "hi", body: "Bhai paise nahi dunga, mana kar diya.", expect: -1 },
  { lang: "mr", body: "मी पैसे देणार नाही, फोन करू नका.", expect: -1 },
  { lang: "kn", body: "ನಾನು ಹಣ ಕೊಡುವುದಿಲ್ಲ, ಕರೆ ಮಾಡಬೇಡಿ.", expect: -1 },
  { lang: "gu", body: "હું પૈસા નહીં આપું, ફોન કરશો નહીં.", expect: -1 },
  { lang: "en", body: "Borrower was not at home, spoke to the family.", expect: 0 },
  { lang: "mr", body: "घरी कोणी नव्हते, शेजाऱ्यांशी बोललो.", expect: 0 },
];

async function main() {
  const rahul = await login("rahul.shinde@recoveriq.demo");
  const neha = await login("neha.patil@recoveriq.demo");
  const vikram = await login("vikram.joshi@recoveriq.demo");
  const exec = await login("anita.kulkarni@recoveriq.demo");

  const { data: allCases } = await admin.from("cases")
    .select("id,status,overdue_amount,amount_recovered,branch_id,region_id,assigned_agent_id").limit(5000);
  const cases = allCases ?? [];
  const { data: branches } = await admin.from("branches").select("id,name");
  const { data: regions } = await admin.from("regions").select("id,name");
  const puneId = branches!.find((b) => b.name === "Pune - Shivajinagar")!.id;
  const mahId = regions!.find((r) => r.name === "Maharashtra")!.id;
  const recovered = (rows: typeof cases) => rows.reduce((s, c) => s + Math.min(Number(c.amount_recovered), Number(c.overdue_amount)), 0);

  // ---------- 1. Sentiment trigger and aggregation ----------
  const target = cases.find((c) => c.assigned_agent_id === rahul.id && openStatus(c.status) && c.status !== "dispute");
  if (!target) { check("rahul has an open assigned case for the sentiment test", false); process.exit(1); }
  const caseId = target.id;
  const { data: priorNotes } = await admin.from("borrower_notes").select("id").eq("case_id", caseId);
  const priorIds = new Set((priorNotes ?? []).map((r: { id: string }) => r.id));
  const { data: priorEv } = await admin.from("case_events").select("id").eq("case_id", caseId);
  const priorEvIds = new Set((priorEv ?? []).map((r: { id: string }) => r.id));
  const origCfg = (await admin.from("config").select("value").eq("key", "risk_weights").single()).data!.value;
  const createdProposals: string[] = [];

  try {
    const base = Date.now() - 120_000;
    const rows = SAMPLES.map((s, i) => ({
      id: randomUUID(), case_id: caseId, agent_id: rahul.id, body: s.body, language: s.lang, source: "typed",
      recorded_at: new Date(base + i * 1000).toISOString(),
    }));
    const ins = await rahul.client.from("borrower_notes").insert(rows);
    check("notes insert as the agent", !ins.error, ins.error?.message ?? "");
    const { data: scored } = await admin.from("borrower_notes").select("id,sentiment,sentiment_terms").in("id", rows.map((r) => r.id));
    const byId = new Map((scored ?? []).map((r: { id: string; sentiment: number; sentiment_terms: string[] }) => [r.id, r]));
    const bad: string[] = [];
    rows.forEach((r, i) => { if (byId.get(r.id)?.sentiment !== SAMPLES[i].expect) bad.push(`${SAMPLES[i].lang}:${SAMPLES[i].expect}`); });
    check("every sample is scored correctly in all five languages", bad.length === 0, bad.join(","));
    check("matched terms are stored for explainability", (byId.get(rows[0].id)?.sentiment_terms ?? []).length > 0);

    const { data: newest } = await admin.from("borrower_notes").select("sentiment,recorded_at")
      .eq("case_id", caseId).not("sentiment", "is", null).order("recorded_at", { ascending: false }).limit(5);
    const expAvg = Math.round(((newest ?? []).reduce((s: number, n: { sentiment: number }) => s + n.sentiment, 0) / (newest ?? []).length) * 100) / 100;
    const cs = await rahul.client.from("case_sentiment").select("notes_count,avg_sentiment,label").eq("case_id", caseId).single();
    check("case sentiment is the mean of the last 5 notes", cs.data?.notes_count === 5 && near(Number(cs.data.avg_sentiment), expAvg, 0.006), JSON.stringify(cs.data));
    const lab = async (a: number, n: number, m: number) => (await rpc(admin, "sentiment_label", { p_avg: a, p_n: n, p_min: m })).data;
    check("labels follow the thresholds",
      (await lab(0.5, 5, 3)) === "positive" && (await lab(-0.5, 5, 3)) === "negative" && (await lab(0.1, 5, 3)) === "neutral" && (await lab(0.9, 2, 3)) === "insufficient_data");

    const city = await rahul.client.from("city_sentiment").select("state,city,label,borrowers_with_notes");
    check("an agent only sees sentiment for their own cases' places", (city.data ?? []).length > 0 && (city.data ?? []).every((r: { state: string }) => r.state === "Maharashtra"));
    const st = await exec.client.from("state_sentiment").select("state,label,borrowers_with_notes");
    check("the executive sees state-level sentiment", !st.error && (st.data ?? []).length >= 1, st.error?.message ?? "");

    // ---------- 2. Dashboards agree with the raw data ----------
    const kpi = async (c: SupabaseClient) => (await c.from("dashboard_kpis").select("*").single()).data;
    const ek = await kpi(exec.client);
    check("executive KPIs match the raw cases",
      ek.total_cases === cases.length && ek.open_cases === cases.filter((c) => openStatus(c.status)).length &&
      ek.paid_cases === cases.filter((c) => c.status === "paid").length && near(Number(ek.recovered_total), recovered(cases)), JSON.stringify({ t: ek.total_cases, r: ek.recovered_total }));
    const od = cases.reduce((s, c) => s + Number(c.overdue_amount), 0);
    check("collection rate is recovered divided by overdue", ek.collection_rate_pct === null ? od === 0 : near(Number(ek.collection_rate_pct), Math.round((recovered(cases) / od) * 10000) / 100, 0.02), String(ek.collection_rate_pct));
    check("an L2 manager's KPIs cover only their branch", (await kpi(neha.client)).total_cases === cases.filter((c) => c.branch_id === puneId).length);
    check("an L1 manager's KPIs cover only their region", (await kpi(vikram.client)).total_cases === cases.filter((c) => c.region_id === mahId).length);
    check("an agent's KPIs cover only their own cases", (await kpi(rahul.client)).total_cases === cases.filter((c) => c.assigned_agent_id === rahul.id).length);

    const [v, calls, sms, email, model] = await Promise.all([
      admin.from("visits").select("id", { count: "exact", head: true }),
      admin.from("call_logs").select("id", { count: "exact", head: true }),
      admin.from("nudges").select("id", { count: "exact", head: true }).eq("channel", "sms").in("status", ["sent", "delivered"]),
      admin.from("nudges").select("id", { count: "exact", head: true }).eq("channel", "email").in("status", ["sent", "delivered"]),
      admin.from("config").select("value").eq("key", "cost_model").single(),
    ]);
    const cm = model.data!.value as { visit: number; call: number; sms: number; email: number };
    const expCost = (v.count ?? 0) * cm.visit + (calls.count ?? 0) * cm.call + (sms.count ?? 0) * cm.sms + (email.count ?? 0) * cm.email;
    check("estimated cost follows the configured unit costs", near(Number(ek.estimated_cost), expCost, 0.02), `${ek.estimated_cost} vs ${expCost}`);

    const ageing = await exec.client.from("dashboard_ageing").select("open_cases");
    check("ageing buckets add up to the open cases", (ageing.data ?? []).reduce((s: number, r: { open_cases: number }) => s + r.open_cases, 0) === ek.open_cases);
    const byBranch = await exec.client.from("dashboard_by_branch").select("total_cases");
    check("branch comparison adds up to all cases", (byBranch.data ?? []).reduce((s: number, r: { total_cases: number }) => s + r.total_cases, 0) === cases.length);
    const { data: pays } = await admin.from("payments").select("amount").eq("status", "confirmed");
    const byDay = await exec.client.from("collections_by_day").select("amount");
    check("collections by day add up to confirmed payments",
      near((byDay.data ?? []).reduce((s: number, r: { amount: number }) => s + Number(r.amount), 0), (pays ?? []).reduce((s: number, p: { amount: number }) => s + Number(p.amount), 0), 0.02));
    const ap = async (c: SupabaseClient) => ((await c.from("agent_performance").select("agent_id")).data ?? []).length;
    check("agent performance is scoped: executive 13, L2 Pune 3, agent 1", (await ap(exec.client)) === 13 && (await ap(neha.client)) === 3 && (await ap(rahul.client)) === 1);
    const lf = await exec.client.from("live_field_activity").select("id,lat,lng").limit(5);
    check("live field activity is readable", !lf.error, lf.error?.message ?? "");

    // ---------- 3. Leaderboard ----------
    type LB = { rank: number; agent_id: string; recovered_amount: number; cases_paid: number; is_me: boolean };
    const board = async (c: SupabaseClient) => ((await rpc(c, "branch_leaderboard", { p_days: 30 })).data ?? []) as LB[];
    const lr = await board(rahul.client);
    check("an agent's leaderboard has their branch's 3 agents and exactly one 'me'", lr.length === 3 && lr.filter((r) => r.is_me).length === 1);
    check("the manager of the same branch sees the same 3 agents", (await board(neha.client)).length === 3);
    check("the L1 manager sees their region's 5 agents", (await board(vikram.client)).length === 5);
    const le = await board(exec.client);
    check("the executive sees all 13 agents", le.length === 13);
    let ranksOk = true;
    le.forEach((r, i) => {
      if (i === 0) { if (r.rank !== 1) ranksOk = false; return; }
      const p = le[i - 1];
      const tie = Number(r.recovered_amount) === Number(p.recovered_amount) && r.cases_paid === p.cases_paid;
      if (Number(r.recovered_amount) > Number(p.recovered_amount) || r.rank !== (tie ? p.rank : p.rank + 1)) ranksOk = false;
    });
    check("ranks are dense, tied scores share a rank, nothing is invented", ranksOk);
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const { data: recent } = await admin.from("payments").select("amount,case_id").eq("status", "confirmed").gte("confirmed_at", since);
    const owner = new Map(cases.map((c) => [c.id, c.assigned_agent_id]));
    const mine = (recent ?? []).filter((p: { case_id: string }) => owner.get(p.case_id) === rahul.id).reduce((s: number, p: { amount: number }) => s + Number(p.amount), 0);
    check("an agent's recovered amount equals their real confirmed payments", near(Number(lr.find((r) => r.is_me)?.recovered_amount ?? -1), mine, 0.02));

    // ---------- 4. Learning loop ----------
    const w = origCfg as Record<string, number>;
    const bad101 = { ...w, dpd: (w.dpd ?? 0) + 1 };
    const ins1 = await admin.from("weight_proposals").insert({ current_weights: w, proposed_weights: bad101, metrics: {} }).select("id").single();
    if (ins1.error || !ins1.data) {
      throw new Error(`could not create the test weight proposal: ${ins1.error?.message ?? "no row returned"}`);
    }
    createdProposals.push(ins1.data.id);
    const second = await admin.from("weight_proposals").insert({ current_weights: w, proposed_weights: w, metrics: {} });
    check("only one proposal can be pending at a time", second.error?.code === "23505", second.error?.code ?? "no error");
    const rev = (c: SupabaseClient, id: string, d: string, note: string) => rpc(c, "review_weight_proposal", { p_id: id, p_decision: d, p_note: note });
    check("an L2 manager cannot review proposals", (await rev(neha.client, ins1.data.id, "approved", "no")).error?.code === "42501");
    check("an agent cannot propose weights", (await rpc(rahul.client, "propose_risk_weights")).error?.code === "42501");
    check("a review note is required", !!(await rev(vikram.client, ins1.data.id, "approved", "")).error);
    const badApprove = await rev(vikram.client, ins1.data.id, "approved", "testing a bad sum");
    check("weights that do not sum to 100 cannot be approved", /sum to 100/.test(badApprove.error?.message ?? ""), badApprove.error?.message ?? "no error");
    const unchanged = (await admin.from("config").select("value").eq("key", "risk_weights").single()).data!.value;
    check("a failed approval leaves the weights unchanged", JSON.stringify(unchanged) === JSON.stringify(w));
    const rej = await rev(vikram.client, ins1.data.id, "rejected", "Not enough evidence");
    const rejRow = await admin.from("weight_proposals").select("status,review_note,reviewed_by").eq("id", ins1.data.id).single();
    check("a manager can reject with a note", !rej.error && rejRow.data?.status === "rejected" && rejRow.data.reviewed_by === vikram.id, rej.error?.message ?? "");

    const prop = (await rpc(admin, "propose_risk_weights")).data as { result: string; proposal_id?: string };
    if (prop.result !== "created") {
      console.log(`SKIP  proposal content checks (${prop.result}). Run "npm run seed:activity" for enough recovered and unrecovered cases.`);
      if (prop.result === "pending_exists") console.log("      A pending proposal already exists; review it in the app first.");
    } else {
      createdProposals.push(prop.proposal_id!);
      const p = (await admin.from("weight_proposals").select("*").eq("id", prop.proposal_id!).single()).data!;
      const pw = p.proposed_weights as Record<string, number>;
      check("the proposal's weights sum to 100", Object.values(pw).reduce((a, b) => a + b, 0) === 100, JSON.stringify(pw));
      const factors = (p.metrics as { factors: Record<string, { effect: number; delta_points: number }> }).factors;
      check("every factor carries its evidence and a bounded change",
        Object.keys(w).every((k) => factors[k] && Math.abs(factors[k].delta_points) <= 5 && Math.abs(factors[k].effect) <= 1));
      check("a second request returns the pending proposal", ((await rpc(admin, "propose_risk_weights")).data as { result: string }).result === "pending_exists");
      const ok = await rev(vikram.client, prop.proposal_id!, "approved", "Evidence reviewed");
      const newCfg = (await admin.from("config").select("value").eq("key", "risk_weights").single()).data!.value;
      check("approval updates the live weights", !ok.error && JSON.stringify(newCfg) === JSON.stringify(pw), ok.error?.message ?? "");
    }
  } finally {
    await admin.from("config").update({ value: origCfg }).eq("key", "risk_weights");
    await rpc(admin, "score_cases");
    for (const id of createdProposals) await admin.from("weight_proposals").delete().eq("id", id);
    const { data: nn } = await admin.from("borrower_notes").select("id").eq("case_id", caseId);
    const del = (nn ?? []).map((r: { id: string }) => r.id).filter((id: string) => !priorIds.has(id));
    if (del.length) await admin.from("borrower_notes").delete().in("id", del);
    const { data: ee } = await admin.from("case_events").select("id").eq("case_id", caseId);
    const delE = (ee ?? []).map((r: { id: string }) => r.id).filter((id: string) => !priorEvIds.has(id));
    if (delE.length) await admin.from("case_events").delete().in("id", delE);
  }

  console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});