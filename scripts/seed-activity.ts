import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";

config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const RESET = process.argv.includes("--reset");
const YES = process.argv.includes("--yes");
const rpc = (fn: string, args: object = {}) => db.rpc(fn as never, args as never);

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261207);
const pick = <T,>(a: T[]): T => a[Math.floor(rand() * a.length)];

const IST_MS = 5.5 * 3600 * 1000;
const istDay = (daysAgo: number) => new Date(Date.now() + IST_MS - daysAgo * 86400000).toISOString().slice(0, 10);
const at = (daysAgo: number, hhmm: string) => new Date(`${istDay(daysAgo)}T${hhmm}:00+05:30`).toISOString();

const NOTES: Record<string, { pos: string[]; neu: string[]; neg: string[] }> = {
  en: { pos: ["Salary was delayed this month, I will pay next week.", "I have arranged the money, I will pay tomorrow."],
        neu: ["Borrower was not at home, spoke to the family.", "Asked for a statement of dues and will review it."],
        neg: ["I will not pay, stop calling me.", "I lost my job and have no money, I refuse to commit."] },
  hi: { pos: ["तनख्वाह देर से आई है, अगले हफ़्ते पैसे दे दूँगा।"], neu: ["घर पर कोई नहीं मिला, पड़ोसी से बात हुई।"], neg: ["मैं नहीं दूँगा, बार-बार फोन मत करो।"] },
  mr: { pos: ["पगार उशिरा झाला, पुढच्या आठवड्यात पैसे देतो."], neu: ["घरी कोणी नव्हते, शेजाऱ्यांशी बोललो."], neg: ["मी पैसे देणार नाही, फोन करू नका."] },
  kn: { pos: ["ಸಂಬಳ ತಡವಾಗಿದೆ, ಮುಂದಿನ ವಾರ ಹಣ ಕೊಡುತ್ತೇನೆ."], neu: ["ಮನೆಯಲ್ಲಿ ಯಾರೂ ಇರಲಿಲ್ಲ, ನೆರೆಹೊರೆಯವರೊಂದಿಗೆ ಮಾತನಾಡಿದೆ."], neg: ["ನಾನು ಹಣ ಕೊಡುವುದಿಲ್ಲ, ಕರೆ ಮಾಡಬೇಡಿ."] },
  gu: { pos: ["પગાર મોડો આવ્યો છે, આવતા અઠવાડિયે ચૂકવી દઈશ."], neu: ["ઘરે કોઈ ન હતું, પડોશી સાથે વાત કરી."], neg: ["હું પૈસા નહીં આપું, ફોન કરશો નહીં."] },
};
// Demo mood mix per state (invented for the demo, hence the demo_data flag).
const MOOD: Record<string, [number, number]> = { Maharashtra: [0.5, 0.8], Karnataka: [0.3, 0.6], Gujarat: [0.55, 0.85] };

async function reset() {
  if (!YES) { console.log("This deletes ALL visits, calls, notes, promises, disputes, nudges, payments and weight proposals. Re-run with --yes."); return; }
  const notNull = (t: string, col = "id") => db.from(t).delete().not(col, "is", null);
  for (const t of ["nudges", "payments", "visits", "call_logs", "borrower_notes", "promises_to_pay", "disputes", "weight_proposals"]) await notNull(t);
  await notNull("payment_events", "gateway_event_id");
  await db.from("case_events").delete().not("event_type", "in", "(case_created,allocated,risk_scored,reassigned)");
  await db.from("cases").update({ status: "assigned", contact_attempts: 0, amount_recovered: 0 }).not("assigned_agent_id", "is", null);
  await db.from("cases").update({ status: "new", contact_attempts: 0, amount_recovered: 0 }).is("assigned_agent_id", null);
  await db.from("config").delete().in("key", ["demo_data", "demo_activity_seeded", "demo_chart_seed"]);
  console.log("score_cases", (await rpc("score_cases")).data);
  console.log("Demo activity removed.");
}

async function main() {
  if (RESET) return reset();
  const seeded = await db.from("config").select("key").in("key", ["demo_activity_seeded", "demo_chart_seed"]).limit(1).maybeSingle().throwOnError();
  if (seeded.data) { console.log("Demo activity is already present. Skipping to avoid duplicate records."); return; }

  const { data: cases } = await db.from("cases").select("id,channel,assigned_agent_id,borrower_id,overdue_amount").limit(1000);
  const { data: bors } = await db.from("borrowers").select("id,state,preferred_language").limit(1000);
  const bor = new Map((bors ?? []).map((b) => [b.id, b]));
  let n = 0;

  const nudgeRows: Record<string, unknown>[] = [];

  async function pay(caseId: string, amount: number, daysAgo: number) {
    n++;
    const link = `plink_DEMO_${n}`;
    const id = randomUUID();
    await db.from("payments").insert({ id, case_id: caseId, amount, method: "payment_link", status: "initiated", gateway_order_id: link, short_url: `https://rzp.io/i/demo${n}` });
    const paise = Math.round(amount * 100);
    await rpc("apply_payment_event", {
      p_event_id: `evt_demo_${n}`,
      p_event: { event: "payment_link.paid", payload: {
        payment_link: { entity: { id: link, reference_id: id, amount: paise, status: "paid" } },
        payment: { entity: { id: `pay_DEMO_${n}`, amount: paise, status: "captured", method: pick(["upi", "upi", "card", "netbanking"]) } } } },
    });
    await db.from("payments").update({ confirmed_at: at(daysAgo, `${10 + Math.floor(rand() * 7)}:${pick(["05", "20", "40"])}`) }).eq("id", id);
  }

  for (const c of cases ?? []) {
    const b = bor.get(c.borrower_id);
    const od = Number(c.overdue_amount);
       if (c.channel === "digital") {
      if (rand() < 0.12) {
        const d = Math.floor(rand() * 12);
        await pay(c.id, Math.round(od), d);
        const when = new Date(Date.now() - (d + 1 + Math.floor(rand() * 4)) * 86400000).toISOString();
        nudgeRows.push({ case_id: c.id, channel: "sms", kind: "payment_link", status: "sent", created_at: when, sent_at: when });
      } else {
        const r = rand();
        const when = new Date(Date.now() - (8 + Math.floor(rand() * 20)) * 86400000).toISOString(); // older than a week: no effect on today's caps
        if (r < 0.5) nudgeRows.push({ case_id: c.id, channel: rand() < 0.8 ? "sms" : "email", kind: "payment_link", status: "sent", created_at: when, sent_at: when });
        else if (r < 0.62) nudgeRows.push({ case_id: c.id, channel: "sms", kind: "payment_link", status: "blocked", blocked_reason: pick(["daily_cap", "no_contact_channel", "quiet_hours"]), created_at: when });
        else if (r < 0.68) nudgeRows.push({ case_id: c.id, channel: "sms", kind: "payment_link", status: "failed", error: "sms_provider_error", created_at: when });
      }
      continue;
    }
    const agent = c.assigned_agent_id as string;
    const lang = b && NOTES[b.preferred_language] ? b.preferred_language : "en";
    const [pPos, pNeu] = MOOD[b?.state ?? ""] ?? [0.4, 0.7];
    const paying = rand() < 0.3;
    const payDay = Math.floor(rand() * 9);              // days ago the payment lands
    const lastVisitDay = paying ? payDay + 1 : 1 + Math.floor(rand() * 5);

    // Insert inside the allowed window ("yesterday", always valid), then move to the target day.
    const visits = rand() < 0.75 ? 1 + Math.floor(rand() * 2) : 0;
    for (let i = 0; i < visits; i++) {
      const id = randomUUID();
      const hh = `${10 + i * 2}:00`;
      const { error } = await db.from("visits").insert({
        id, case_id: c.id, agent_id: agent, checked_in_at: at(1, hh),
        lat: 18.5 + rand() * 0.2, lng: 73.8 + rand() * 0.2, accuracy_m: 10 + Math.floor(rand() * 20),
        outcome: pick(["met_borrower", "met_borrower", "not_home", "promise_made", "refused"]),
      });
      if (!error && lastVisitDay > 1) await db.from("visits").update({ checked_in_at: at(lastVisitDay, hh) }).eq("id", id);
    }
    if (rand() < 0.5) {
      await db.from("call_logs").insert({ id: randomUUID(), case_id: c.id, agent_id: agent, called_at: at(1, "15:00"), duration_s: 20 + Math.floor(rand() * 200), outcome: pick(["connected", "no_answer", "busy"]) });
    }
    if (rand() < 0.75) {
      const r = rand();
      const mood = r < pPos ? "pos" : r < pNeu ? "neu" : "neg";
      await db.from("borrower_notes").insert({
        id: randomUUID(), case_id: c.id, agent_id: agent, body: pick(NOTES[lang][mood]),
        language: lang, source: rand() < 0.3 ? "voice" : "typed", recorded_at: new Date(Date.now() - 3600_000).toISOString(),
      });
    }
    if (rand() < 0.25) {
      const pid = randomUUID();
      const { error } = await db.from("promises_to_pay").insert({ id: pid, case_id: c.id, promised_date: istDay(-1), promised_amount: Math.min(od, 1000), created_by: agent });
      if (!error && rand() < 0.5) await db.from("promises_to_pay").update({ promised_date: istDay(1) }).eq("id", pid); // lapses, swept as broken below
    }
    if (rand() < 0.04) {
      await db.from("disputes").insert({ id: randomUUID(), case_id: c.id, raised_by: agent, reason: "Borrower says the last EMI was already paid" });
    } else if (paying) {
      await pay(c.id, rand() < 0.6 ? Math.round(od) : Math.round(od / 2), payDay);
    }
  }

 for (let i = 0; i < nudgeRows.length; i += 200) await db.from("nudges").insert(nudgeRows.slice(i, i + 200));

  console.log("sweep_promises", (await rpc("sweep_promises")).data);
  console.log("score_cases", (await rpc("score_cases")).data);
  await db.from("config").upsert([
    { key: "demo_data", value: true, description: "UI shows a Demo data badge while true" },
    { key: "demo_activity_seeded", value: true, description: "Set by seed-activity.ts" },
  ]);
  console.log("Demo activity seeded.");
}

main().catch((e) => { console.error(e); process.exit(1); });