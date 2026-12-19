/* eslint-disable @typescript-eslint/no-explicit-any */
// Checks the agent visit suggestions (rule-based ranking over pincode centroids). Read-only; no dev server needed.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const password = process.env.SEED_PASSWORD!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, service, opts);

let failed = false;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
};
async function login(email: string) {
  const c = createClient(url, anonKey, opts);
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  return error || !data.user ? null : { client: c, id: data.user.id };
}
const suggest = (c: SupabaseClient, limit = 15) => c.rpc("suggest_visits" as never, { p_limit: limit } as never);
const OPEN = ["new", "assigned", "in_progress", "promise_made"];

async function main() {
  // agents who can sign in, with their number of rankable field cases
  const { data: agents } = await admin.from("profiles").select("id").eq("role", "agent").eq("is_active", true);
  const ready: { client: SupabaseClient; id: string; n: number }[] = [];
  for (const a of agents ?? []) {
    const email = (await admin.auth.admin.getUserById(a.id)).data.user?.email;
    const l = email ? await login(email) : null;
    if (!l) continue;
    const n = (await admin.from("cases").select("id", { count: "exact", head: true }).eq("assigned_agent_id", a.id).eq("channel", "field").in("status", OPEN)).count ?? 0;
    ready.push({ client: l.client, id: a.id, n });
  }
  ready.sort((x, y) => y.n - x.n);
  if (!ready.length) { check("at least one agent can sign in (run npx tsx scripts/diag-login.ts)", false); process.exit(1); }
  const me = ready[0];
  check("an agent with field cases can sign in", me.n > 0, `${ready.length} agents signed in, best has ${me.n} cases`);

  // access rules
  const anon = createClient(url, anonKey, opts);
  check("a signed-out visitor cannot call suggest_visits", (await suggest(anon)).error?.code === "42501");
  const mgr = await login("vikram.joshi@recoveriq.demo");
  check("a manager can sign in for the access check", !!mgr);
  if (mgr) check("a manager cannot call suggest_visits", (await suggest(mgr.client)).error?.code === "42501");
  const geoRead = await me.client.from("pincode_geo").select("pincode", { count: "exact", head: true });
  check("an agent can read pincode coordinates", !geoRead.error && (geoRead.count ?? 0) > 0, `${geoRead.count ?? 0} pincodes loaded (run npm run import:pincodes if 0)`);
  const geoWrite = await me.client.from("pincode_geo" as never).insert({ pincode: "123456", lat: 10, lng: 80 } as never);
  check("an agent cannot change pincode coordinates", !!geoWrite.error);

  // the suggestions
  const res = await suggest(me.client, 15);
  const r = res.data as any;
  check("suggest_visits returns a result", !res.error && !!r, res.error?.message ?? "");
  if (!r) process.exit(1);
  const cases: any[] = r.cases ?? [];
  check("it returns ranked cases within the limit", cases.length > 0 && cases.length <= 15, `${cases.length} cases, ${(r.areas ?? []).length} areas`);
  check("a limit of 3 is respected", (((await suggest(me.client, 3)).data as any)?.cases ?? []).length <= 3);

  const ids = cases.map((c) => c.case_id);
  const { data: rows } = await admin.from("cases").select("id,assigned_agent_id,status,channel").in("id", ids);
  check("every case belongs to this agent and is an open field case",
    (rows ?? []).length === ids.length && (rows ?? []).every((c) => c.assigned_agent_id === me.id && c.channel === "field" && OPEN.includes(c.status)));
  check("cases are ranked by score, highest first", cases.every((c, i) => i === 0 || Number(cases[i - 1].score) >= Number(c.score)));
  check("every case has reasons, and the points add up to the score",
    cases.every((c) => {
      const sum = (c.reasons ?? []).reduce((a: number, x: any) => a + Number(x.points), 0);
      return Array.isArray(c.reasons) && c.reasons.length > 0 && c.reasons.every((x: any) => x.factor && x.detail) && Math.abs(Math.max(sum, 0) - Number(c.score)) < 0.15;
    }));
  check("no case is already at its daily contact cap", cases.every((c) => Number(c.contacts_left) >= 1));
  check("distance is blank exactly when the location or origin is unknown",
    cases.every((c) => (c.distance_km === null) === (!c.location_known || !r.origin)));
  check("distances stay plausible (a city-sized area)", cases.every((c) => c.distance_km === null || Number(c.distance_km) <= 80));
  const banned = /phone|email|address|borrower_id|full_name|sentiment|note|gps/i;
  const keys = JSON.stringify(r, (k, v) => (k && banned.test(k) ? "__BANNED__" : v));
  check("no personal contact data is returned", !keys.includes("__BANNED__"));
  check("the result says locations are area centroids and that it is not a prediction",
    /centroid/i.test(r.locations_are ?? "") && /not a prediction/i.test(r.method ?? ""));
  check("the origin is labelled", ["last_visit_today", "home", "home_pincode", "none"].includes(r.origin_basis), r.origin_basis);
  const istHour = new Date(Date.now() + 5.5 * 3600_000).getUTCHours();
  check("the contact window is closed outside 08:00-19:00 IST", !(istHour < 8 || istHour >= 19) || r.window?.open === false, `IST hour ${istHour}, open=${r.window?.open}`);

  if (ready.length > 1) {
    const other = ((await suggest(ready[1].client, 50)).data as any)?.cases ?? [];
    const mine = new Set((((await suggest(me.client, 50)).data as any)?.cases ?? []).map((c: any) => c.case_id));
    check("a second agent never sees this agent's cases", other.every((c: any) => !mine.has(c.case_id)));
  } else check("a second agent can sign in for the isolation check (see diag-login)", false);

  // how many open field cases have a mapped pincode
  const { data: open } = await admin.from("cases").select("borrower_id").eq("channel", "field").in("status", OPEN);
  const bids = [...new Set((open ?? []).map((c) => c.borrower_id))];
  const pins = new Set<string>();
  for (let i = 0; i < bids.length; i += 150) {
    const { data } = await admin.from("borrowers").select("pincode").in("id", bids.slice(i, i + 150));
    for (const b of data ?? []) pins.add(b.pincode);
  }
  const list = [...pins];
  const have = new Set<string>();
  for (let i = 0; i < list.length; i += 150) {
    const { data } = await admin.from("pincode_geo").select("pincode").in("pincode", list.slice(i, i + 150));
    for (const g of data ?? []) have.add(g.pincode);
  }
  const pct = list.length ? Math.round((have.size / list.length) * 100) : 0;
  check("at least 70% of the pincodes with open field cases have coordinates", pct >= 70, `${have.size} of ${list.length} (${pct}%)`);

  console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
