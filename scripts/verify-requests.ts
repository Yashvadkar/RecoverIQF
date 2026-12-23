/* eslint-disable @typescript-eslint/no-explicit-any */
// Borrower disputes and help requests: routing, staff access, permissions, closed cases. Database-level; no dev server needed.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
const call = async (fn: string, args: object = {}) => {
  const r = await admin.rpc(fn as never, args as never);
  return { data: r.data as any, error: r.error };
};
const keysOf = (o: unknown): string[] =>
  o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => [k, ...keysOf(v)]) : [];
async function loginById(id: string) {
  const email = (await admin.auth.admin.getUserById(id)).data.user?.email;
  if (!email) return null;
  const c = createClient(url, anonKey, opts);
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  return error || !data.user ? null : c;
}
async function openSession(caseId: string) {
  const token = randomBytes(32).toString("base64url");
  const issued = await call("portal_issue_link", { p_case_id: caseId, p_token_hash: sha(token), p_ttl_seconds: 3600 });
  const linkId = issued.data as string;
  const code = String(100000 + Math.floor(Math.random() * 900000));
  await call("portal_request_otp", { p_link_id: linkId, p_code_hash: sha(`${linkId}:${code}`), p_channel: "sms" });
  const session = sha(randomBytes(32).toString("hex"));
  const v = await call("portal_verify_otp", { p_link_id: linkId, p_code_hash: sha(`${linkId}:${code}`), p_session_hash: session });
  return v.data?.ok === true ? session : null;
}

async function main() {
  const stamp = Date.now();
  const { data: cs } = await admin.from("cases").select("id,branch_id,region_id")
    .eq("channel", "digital").eq("status", "new").eq("amount_recovered", 0)
    .order("overdue_amount", { ascending: true }).limit(1);
  if (!cs?.length) { check("a fresh digital case exists", false); process.exit(1); }
  const C = cs[0];
  const tables = ["nudges", "payments", "case_events", "disputes", "assistance_requests"];
  const before: Record<string, Set<string>> = {};
  for (const t of tables) before[t] = new Set(((await admin.from(t).select("id").eq("case_id", C.id)).data ?? []).map((r: any) => r.id));

  try {
    const sess = await openSession(C.id);
    check("a borrower session opens", !!sess);
    if (!sess) throw new Error("no session");

    // ---- dispute from the portal
    const bad = (await call("portal_raise_dispute", { p_session_hash: sess, p_reason: "no" })).data;
    check("a too-short dispute reason is refused", bad?.ok === false && bad.reason === "invalid_reason");
    const d1 = (await call("portal_raise_dispute", { p_session_hash: sess, p_reason: "I already paid this EMI last week, please check" })).data;
    check("a borrower can raise a dispute", d1?.ok === true && d1.status === "open", JSON.stringify(d1));
    const disp = (await admin.from("disputes").select("*").eq("case_id", C.id).order("created_at", { ascending: false }).limit(1).single()).data as any;
    check("it is stored as borrower-raised with no staff user", disp?.source === "borrower" && disp.raised_by === null && disp.status === "open");
    const owner = disp?.owner_id ? (await admin.from("profiles").select("id,role,branch_id,region_id").eq("id", disp.owner_id).single()).data : null;
    check("it is routed to the branch L2 manager (or the regional L1 manager)",
      !!owner && ((owner.role === "l2_manager" && owner.branch_id === C.branch_id) || (owner.role === "l1_manager" && owner.region_id === C.region_id)),
      owner ? `${owner.role}` : "no owner");
    check("the case moves to dispute", (await admin.from("cases").select("status").eq("id", C.id).single()).data?.status === "dispute");
    const ev = (await admin.from("case_events").select("event_type,actor_id").eq("case_id", C.id).eq("event_type", "dispute_raised")).data ?? [];
    check("the case trail records it with no staff actor", ev.length >= 1 && ev.every((e: any) => e.actor_id === null));
    const d2 = (await call("portal_raise_dispute", { p_session_hash: sess, p_reason: "raising it again for no reason" })).data;
    check("a second open dispute is refused", d2?.ok === false && d2.reason === "already_open");

    const sum = (await call("portal_summary", { p_session_hash: sess })).data as any;
    check("the borrower sees the dispute status", sum?.status === "dispute_under_review" && sum.dispute?.status === "open");
    const banned = /risk|score|sentiment|agent|assign|gps|\blat\b|lng|latitude|longitude|note|branch|region|version|borrower_id|account_id|case_id|phone|email|address|full_name|owner/i;
    const leaks = keysOf(sum).filter((k) => banned.test(k));
    check("the summary still has no internal fields", leaks.length === 0, leaks.join(","));
    check("the summary never contains the manager's id", !JSON.stringify(sum).includes(disp.owner_id));

    // ---- existing staff resolution works on a borrower-raised dispute
    const ownerClient = disp?.owner_id ? await loginById(disp.owner_id) : null;
    check("the owning manager can sign in", !!ownerClient);
    if (ownerClient) {
      const rd = await ownerClient.rpc("resolve_dispute" as never, { p_dispute_id: disp.id, p_note: "QA: checked with the borrower", p_outcome: "resolved" } as never);
      check("the existing resolve_dispute works on a borrower-raised dispute", !rd.error, rd.error?.message ?? "");
      const after = (await admin.from("disputes").select("status,resolved_at").eq("id", disp.id).single()).data as any;
      check("the dispute is resolved", after?.status === "resolved" && !!after.resolved_at);
    }

    // ---- help requests
    const h = (a: object) => call("portal_request_help", { p_session_hash: sess, ...a });
    check("an unknown request kind is refused", (await h({ p_kind: "loan_waiver" })).data?.reason === "invalid_kind");
    check("an over-long note is refused", (await h({ p_kind: "hardship", p_note: "x".repeat(301) })).data?.reason === "invalid_note");
    check("an unknown time window is refused", (await h({ p_kind: "hardship", p_window: "night" })).data?.reason === "invalid_window");
    const cb = (await h({ p_kind: "callback", p_note: "Please call after 5 pm", p_window: "evening" })).data;
    check("a callback can be requested", cb?.ok === true && cb.kind === "callback", JSON.stringify(cb));
    check("the same kind cannot be open twice", (await h({ p_kind: "callback" })).data?.reason === "already_open");
    check("a hardship request can be made too", (await h({ p_kind: "hardship", p_note: "Lost my job in November" })).data?.ok === true);

    const reqs = (await admin.from("assistance_requests").select("*").eq("case_id", C.id).order("kind")).data as any[];
    check("both requests are stored, borrower-sourced, with a branch owner",
      reqs.length === 2 && reqs.every((r) => r.source === "borrower" && r.owner_id && r.status === "open"));
    const ro = (await admin.from("profiles").select("id,role,branch_id,region_id").eq("id", reqs[0].owner_id).single()).data as any;
    check("requests are owned by the branch L2 manager (or the regional L1 manager)",
      (ro.role === "l2_manager" && ro.branch_id === C.branch_id) || (ro.role === "l1_manager" && ro.region_id === C.region_id), ro.role);
    const rev = (await admin.from("case_events").select("actor_id").eq("case_id", C.id).eq("event_type", "assistance_requested")).data ?? [];
    check("each request is on the case trail with no staff actor", rev.length === 2 && rev.every((e: any) => e.actor_id === null));
    const sum2 = (await call("portal_summary", { p_session_hash: sess })).data as any;
    check("the borrower sees request kind and status only",
      Array.isArray(sum2.requests) && sum2.requests.length === 2 && sum2.requests.every((r: any) => Object.keys(r).sort().join() === "created_at,kind,resolved_at,status"));

    // ---- staff access
    const cbReq = reqs.find((r) => r.kind === "callback");
    const ocl = await loginById(cbReq.owner_id);
    check("the request owner can sign in", !!ocl);
    if (ocl) {
      const wl = await ocl.from("assistance_worklist").select("id,kind,account_masked,masked_name,note").eq("id", cbReq.id);
      check("the owner sees the request in the worklist with masked case details", !wl.error && wl.data?.length === 1 && wl.data[0].note === "Please call after 5 pm", wl.error?.message ?? "");
      const ins = await ocl.from("assistance_requests" as never).insert({ case_id: C.id, kind: "extension" } as never);
      check("staff cannot create a request directly", !!ins.error);
      const upd = await ocl.from("assistance_requests" as never).update({ status: "resolved" } as never).eq("id", cbReq.id);
      const still = (await admin.from("assistance_requests").select("status").eq("id", cbReq.id).single()).data;
      check("staff cannot change a request directly", still?.status === "open" || !!upd.error);
    }
    const anita = await loginById((await admin.from("profiles").select("id").eq("role", "executive").limit(1).single()).data!.id);
    if (anita) {
      const ex = await anita.from("assistance_requests" as never).select("id").eq("case_id", C.id);
      check("an executive cannot read request notes", !ex.error && (ex.data ?? []).length === 0);
    } else check("an executive can sign in for the access check", false);
    const { data: agents } = await admin.from("profiles").select("id").eq("role", "agent").eq("is_active", true).limit(10);
    let stranger: SupabaseClient | null = null;
    for (const a of agents ?? []) { const c = await loginById(a.id); if (c) { stranger = c; break; } }
    if (stranger) {
      const r = await stranger.rpc("resolve_assistance_request" as never, { p_id: cbReq.id, p_status: "resolved", p_note: "not my request" } as never);
      check("an unrelated staff member cannot resolve it", r.error?.code === "42501", r.error?.code ?? "no error");
    } else check("an agent can sign in for the permission check", false);

    // ---- working a request
    if (ocl) {
      const res = (note: string | null, status: string) => ocl.rpc("resolve_assistance_request" as never, { p_id: cbReq.id, p_status: status, p_note: note } as never);
      check("the owner can mark it in progress", !(await res(null, "in_progress")).error);
      check("closing needs a note", (await res(null, "resolved")).error?.code === "23514");
      check("the owner can resolve it with a note", !(await res("Called at 5:30 pm, agreed a visit", "resolved")).error);
      check("a closed request cannot be closed again", (await res("closing again here", "declined")).error?.code === "23514");
      const done = (await admin.from("assistance_requests").select("status,resolved_at").eq("id", cbReq.id).single()).data as any;
      check("the resolution time is recorded", done?.status === "resolved" && !!done.resolved_at);
      const upEv = (await admin.from("case_events").select("actor_id").eq("case_id", C.id).eq("event_type", "assistance_updated")).data ?? [];
      check("staff updates are on the case trail with the staff actor", upEv.length >= 2 && upEv.every((e: any) => !!e.actor_id));
      check("a new callback can be requested once the first is closed", (await h({ p_kind: "callback", p_window: "morning" })).data?.ok === true);
    }

    // ---- who can call the borrower functions
    const anon = createClient(url, anonKey, opts);
    const a1 = await anon.rpc("portal_raise_dispute" as never, { p_session_hash: sess, p_reason: "anonymous attempt here" } as never);
    check("a signed-out visitor cannot call the borrower functions", a1.error?.code === "42501");
    if (ocl) {
      const a2 = await ocl.rpc("portal_request_help" as never, { p_session_hash: sess, p_kind: "callback" } as never);
      check("signed-in staff cannot call the borrower functions", a2.error?.code === "42501");
    }

    // ---- staff cannot forge a borrower-raised dispute
    const staffAgent = stranger;
    if (staffAgent) {
      const me = (await staffAgent.auth.getUser()).data.user!.id;
      const f1 = await staffAgent.from("disputes" as never).insert({ case_id: C.id, raised_by: me, source: "borrower", reason: "pretending to be the borrower" } as never);
      const f2 = await staffAgent.from("disputes" as never).insert({ case_id: C.id, raised_by: null, reason: "no raiser at all here" } as never);
      check("staff cannot create a dispute that claims to be borrower-raised or has no raiser", !!f1.error && !!f2.error);
    }

    // ---- a paid case takes no more disputes or requests
    const { data: cc } = await admin.from("cases").select("overdue_amount,amount_recovered").eq("id", C.id).single();
    const remaining = Number(cc!.overdue_amount) - Number(cc!.amount_recovered);
    const orderId = `plink_QA_REQ_${stamp}`;
    const pm = (await admin.from("payments").insert({ case_id: C.id, amount: remaining, method: "payment_link", status: "initiated", gateway_order_id: orderId, short_url: "https://rzp.io/i/qareq" }).select("id").single()).data!;
    const paise = Math.round(remaining * 100);
    await call("apply_payment_event", { p_event_id: `evt_qa_req_${stamp}`, p_event: { event: "payment_link.paid", payload: {
      payment_link: { entity: { id: orderId, reference_id: pm.id, amount: paise, status: "paid" } },
      payment: { entity: { id: `pay_QA_REQ_${stamp}`, amount: paise, status: "captured", method: "upi" } } } } });
    const st = (await admin.from("cases").select("status").eq("id", C.id).single()).data?.status;
    check("the case is paid", st === "paid", String(st));
    check("a paid case takes no new dispute", (await call("portal_raise_dispute", { p_session_hash: sess, p_reason: "a fresh dispute after payment" })).data?.reason === "case_closed");
    check("a paid case takes no new request", (await h({ p_kind: "settlement" })).data?.reason === "case_closed");
  } finally {
    await call("portal_purge_case", { p_case_id: C.id });
    for (const t of tables) {
      const { data } = await admin.from(t).select("id").eq("case_id", C.id);
      const del = (data ?? []).map((r: any) => r.id).filter((i: string) => !before[t].has(i));
      if (del.length) await admin.from(t).delete().in("id", del);
    }
    await admin.from("payment_events").delete().eq("gateway_event_id", `evt_qa_req_${stamp}`);
    await admin.from("cases").update({ status: "new", amount_recovered: 0 }).eq("id", C.id);
  }
  console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
