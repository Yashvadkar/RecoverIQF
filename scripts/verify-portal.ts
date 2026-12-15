/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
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
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const call = async (fn: string, args: object = {}) => {
  const r = await admin.rpc(fn as never, args as never);
  return { data: r.data as any, error: r.error };
};
const sess = () => sha(randomBytes(32).toString("hex"));
const code = () => String(100000 + Math.floor(Math.random() * 900000));
const keysOf = (o: unknown): string[] =>
  o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => [k, ...keysOf(v)]) : [];
const issue = async (caseId: string, ttl = 3600) => {
  const token = randomBytes(32).toString("base64url");
  const r = await call("portal_issue_link", { p_case_id: caseId, p_token_hash: sha(token), p_ttl_seconds: ttl });
  return { token, id: r.data as string, error: r.error };
};
const otp = (linkId: string, c: string) =>
  call("portal_request_otp", { p_link_id: linkId, p_code_hash: sha(`${linkId}:${c}`), p_channel: "sms" });
const verify = (linkId: string, c: string, s: string, idle = 900) =>
  call("portal_verify_otp", { p_link_id: linkId, p_code_hash: sha(`${linkId}:${c}`), p_session_hash: s, p_idle_s: idle, p_absolute_s: 3600 });
const resolve = async (token: string) => (await call("portal_resolve_link", { p_token_hash: sha(token) })).data as any;
async function openSession(caseId: string) {
  const l = await issue(caseId);
  const c = code();
  await otp(l.id, c);
  const s = sess();
  const v = await verify(l.id, c, s);
  return { link: l, session: s, ok: v.data?.ok === true };
}

async function main() {
  const stamp = Date.now();
  const { data: cs } = await admin.from("cases").select("id,borrower_id,overdue_amount,amount_recovered")
    .eq("channel", "digital").eq("status", "new").eq("amount_recovered", 0)
    .order("overdue_amount", { ascending: true }).limit(40);
  const seen = new Set<string>();
  const pick = (cs ?? []).filter((c) => !seen.has(c.borrower_id) && seen.add(c.borrower_id)).slice(0, 2);
  if (pick.length < 2) { check("two fresh digital cases exist", false); process.exit(1); }
  const [A, B] = pick;
  const ids = [A.id, B.id];
  const tables = ["nudges", "payments", "case_events"];
  const before: Record<string, Set<string>> = {};
  for (const t of tables) before[t] = new Set(((await admin.from(t).select("id").in("case_id", ids)).data ?? []).map((r: any) => r.id));

  try {
    // ---- only the server may call these functions
    const anon = createClient(url, anonKey, opts);
    const staff = createClient(url, anonKey, opts);
    const li = await staff.auth.signInWithPassword({ email: "anita.kulkarni@recoveriq.demo", password });
    check("staff login works", !li.error, li.error?.message ?? "");
    for (const [who, c] of [["a signed-out visitor", anon], ["a signed-in staff user", staff]] as const) {
      const r = await c.rpc("portal_resolve_link" as never, { p_token_hash: sha("x") } as never);
      const r2 = await c.rpc("portal_summary" as never, { p_session_hash: sha("x") } as never);
      check(`${who} cannot call portal functions`, r.error?.code === "42501" && r2.error?.code === "42501", `${r.error?.code}/${r2.error?.code}`);
    }

    // ---- links and tokens
    const a1 = await issue(A.id);
    check("a link is issued", !!a1.id && !a1.error, a1.error?.message ?? "");
    if (!a1.id) throw new Error("portal_issue_link is not callable: apply the migration and reload the schema cache");
    const ok = await resolve(a1.token);
    check("a valid token resolves", ok.status === "ok" && ok.link_id === a1.id);
    const bad = await resolve(randomBytes(32).toString("base64url"));
    check("an unknown token is simply invalid", bad.status === "invalid" && Object.keys(bad).join() === "status");
    const tgt = (await call("portal_contact_target", { p_link_id: a1.id })).data;
    check("the server can look up the OTP destination", !!tgt && "phone" in tgt && "email" in tgt);

    // ---- OTP throttle and lock
    const right = code();
    const o1 = (await otp(a1.id, right)).data;
    check("an OTP is issued", o1.ok === true && o1.channel === "sms");
    const o2 = (await otp(a1.id, code())).data;
    check("a second request within 30 s is throttled", o2.ok === false && o2.reason === "rate_limited");
    const left: number[] = [];
    let last: any = {};
    for (let i = 0; i < 5; i++) {
      last = (await verify(a1.id, "000000", sess())).data;
      if (last.attempts_left !== undefined) left.push(last.attempts_left);
    }
    check("4 wrong codes count down and the 5th locks the link", left.join() === "4,3,2,1" && last.reason === "locked", JSON.stringify({ left, last }));
    const afterLock = (await verify(a1.id, right, sess())).data;
    check("the right code no longer works once locked", afterLock.ok === false && afterLock.reason === "locked");
    check("a locked link reports locked", (await resolve(a1.token)).status === "locked");

    // ---- happy path and no leakage
    const a2 = await issue(A.id);
    const c2 = code();
    await otp(a2.id, c2);
    const sA = sess();
    check("the right code opens a session", (await verify(a2.id, c2, sA)).data?.ok === true);
    const sum = (await call("portal_summary", { p_session_hash: sA })).data as any;
    const caseA = (await admin.from("cases").select("account_masked").eq("id", A.id).single()).data!;
    check("the summary shows this borrower's case", sum.account_masked === caseA.account_masked && Number(sum.amount_remaining) > 0);
    const banned = /risk|score|sentiment|agent|assign|gps|\blat\b|lng|latitude|longitude|note|branch|region|version|borrower_id|account_id|case_id|phone|email|address|full_name/i;
    const badKeys = keysOf(sum).filter((k) => banned.test(k));
    check("the summary has no internal fields", badKeys.length === 0, badKeys.join(","));
    const pii = (await admin.from("borrower_pii").select("full_name,phone").eq("borrower_id", A.borrower_id).single()).data;
    const blob = JSON.stringify(sum);
    check("the summary has no raw name, phone or case id", !(pii?.full_name && blob.includes(pii.full_name)) && !(pii?.phone && blob.includes(pii.phone)) && !blob.includes(A.id));
    check("a pending payment shows nothing before one exists", sum.pending_payment === null);

    // ---- messages: sent items only, three fields only
    const nowIso = new Date().toISOString();
    await admin.from("nudges").insert([
      { case_id: A.id, channel: "sms", kind: "payment_link", status: "sent", sent_at: nowIso, created_at: nowIso },
      { case_id: A.id, channel: "sms", kind: "payment_link", status: "blocked", blocked_reason: "daily_cap", created_at: nowIso },
    ]);
    const msgs = (await call("portal_messages", { p_session_hash: sA })).data as any[];
    check("messages show only sent items as date, channel and kind", msgs.length === 1 && Object.keys(msgs[0]).sort().join() === "at,channel,kind", JSON.stringify(msgs));

    // ---- isolation between borrowers
    const payB = (await admin.from("payments").insert({
      case_id: B.id, amount: 1, method: "payment_link", status: "confirmed",
      gateway_order_id: `plink_QA_PORTAL_${stamp}_b`, gateway_payment_id: `pay_QA_PORTAL_${stamp}_b`,
      confirmed_at: nowIso, created_at: nowIso }).select("id").single()).data!;
    const rcpB = await call("portal_receipt", { p_session_hash: sA, p_payment_id: payB.id });
    check("another borrower's receipt cannot be read", rcpB.error?.code === "P0002", rcpB.error?.code ?? "no error");
    const listA = (await call("portal_payments", { p_session_hash: sA })).data as any[];
    check("the payment list never includes another case", !listA.some((p) => p.ref === payB.id));

    // ---- expiry, idle timeout, link cap, logout
    const s1 = await issue(A.id, 2);
    await sleep(3000);
    check("an expired link is refused", (await resolve(s1.token)).status === "expired");
    check("no code can be requested on an expired link", (await otp(s1.id, code())).data.reason === "link_unavailable");
    const a3 = await issue(A.id);
    const c3 = code();
    await otp(a3.id, c3);
    const sIdle = sess();
    check("a session with a 2 s idle limit opens", (await verify(a3.id, c3, sIdle, 2)).data?.ok === true);
    await sleep(3000);
    check("an idle session is refused", (await call("portal_summary", { p_session_hash: sIdle })).error?.code === "28000");

    const bl: { token: string; id: string }[] = [];
    for (let i = 0; i < 6; i++) bl.push(await issue(B.id));
    check("only the 5 newest links stay active", (await resolve(bl[0].token)).status === "revoked" && (await resolve(bl[5].token)).status === "ok");
    const cb = code();
    await otp(bl[5].id, cb);
    const sB = sess();
    await verify(bl[5].id, cb, sB);
    check("a session works before logout", !(await call("portal_summary", { p_session_hash: sB })).error);
    await call("portal_end_session", { p_session_hash: sB });
    check("logout ends the session", (await call("portal_summary", { p_session_hash: sB })).error?.code === "28000");

    // ---- rate limiter
    const key = `qa:${stamp}`;
    const hits: boolean[] = [];
    for (let i = 0; i < 4; i++) hits.push((await call("portal_rate_hit", { p_key: key, p_limit: 3, p_window_s: 60 })).data);
    check("the rate limiter allows 3 then blocks", hits.join() === "true,true,true,false", hits.join());

    // ---- payment: pending link shown, then full payment revokes links
    const remaining = Number(A.overdue_amount) - Number(A.amount_recovered);
    const orderId = `plink_QA_PORTAL_${stamp}_a`;
    const pm = (await admin.from("payments").insert({
      case_id: A.id, amount: remaining, method: "payment_link", status: "initiated",
      gateway_order_id: orderId, short_url: "https://rzp.io/i/qaportal" }).select("id").single()).data!;
    const sum2 = (await call("portal_summary", { p_session_hash: sA })).data as any;
    check("an open payment link is offered as pay-now", sum2.pending_payment?.url === "https://rzp.io/i/qaportal");
    const paise = Math.round(remaining * 100);
    await call("apply_payment_event", { p_event_id: `evt_qa_portal_${stamp}`, p_event: { event: "payment_link.paid", payload: {
      payment_link: { entity: { id: orderId, reference_id: pm.id, amount: paise, status: "paid" } },
      payment: { entity: { id: `pay_QA_PORTAL_${stamp}_a`, amount: paise, status: "captured", method: "upi" } } } } });
    const st = (await admin.from("cases").select("status").eq("id", A.id).single()).data?.status;
    check("the case is paid by the webhook path", st === "paid", String(st));
    check("full payment revokes the link", (await resolve(a2.token)).status === "revoked");
    const sum3 = (await call("portal_summary", { p_session_hash: sA })).data as any;
    check("an open session turns read-only and shows paid", sum3.status === "paid" && sum3.case_open === false && sum3.pending_payment === null);
    const hist = (await call("portal_payments", { p_session_hash: sA })).data as any[];
    const conf = hist.find((p) => p.ref === pm.id);
    check("the receipt is listed and readable", conf?.status === "confirmed" && !(await call("portal_receipt", { p_session_hash: sA, p_payment_id: pm.id })).error);
    check("no new link can be issued for a paid case", (await issue(A.id)).error?.code === "23514");

    // ---- purge
    await call("portal_purge_case", { p_case_id: A.id });
    await call("portal_purge_case", { p_case_id: B.id });
    check("purge removes every link", (await resolve(a1.token)).status === "invalid" && (await resolve(bl[5].token)).status === "invalid");
  } finally {
    for (const id of ids) await call("portal_purge_case", { p_case_id: id });
    for (const t of tables) {
      const { data } = await admin.from(t).select("id").in("case_id", ids);
      const del = (data ?? []).map((r: any) => r.id).filter((i: string) => !before[t].has(i));
      if (del.length) await admin.from(t).delete().in("id", del);
    }
    await admin.from("payment_events").delete().eq("gateway_event_id", `evt_qa_portal_${stamp}`);
    await admin.from("cases").update({ status: "new", amount_recovered: 0 }).in("id", ids);
  }

  console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });