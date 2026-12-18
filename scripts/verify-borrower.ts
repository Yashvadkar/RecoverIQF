/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";

config({ path: ".env.local" });

// If a route ever returns HTML (a Next.js error page), say which call and what it returned.
Response.prototype.json = async function (this: Response) {
  const t = await this.clone().text();
  try { return JSON.parse(t); } catch {
    throw new Error(`HTTP ${this.status} ${this.url} returned non-JSON: ${t.slice(0, 200).replace(/\s+/g, " ")}`);
  }
};

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const BASE = process.env.VERIFY_BASE_URL ?? "http://localhost:3000";
const H = { "Content-Type": "application/json", "x-riq-portal": "1" };

let failed = false;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
};
const post = (path: string, body: unknown, cookie?: string, headers: Record<string, string> = H) =>
  fetch(`${BASE}${path}`, { method: "POST", headers: { ...headers, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body), redirect: "manual" });
const get = (path: string, cookie?: string) =>
  fetch(`${BASE}${path}`, { headers: cookie ? { Cookie: cookie } : {}, redirect: "manual" });
const keysOf = (o: unknown): string[] =>
  o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => [k, ...keysOf(v)]) : [];
const banned = /risk|score|sentiment|agent|assign|gps|\blat\b|lng|latitude|longitude|note|branch|region|version|borrower_id|account_id|case_id|phone|email|address|full_name/i;

async function main() {
  const { data: cs } = await admin.from("cases").select("id")
    .eq("channel", "digital").eq("status", "new").eq("amount_recovered", 0)
    .order("overdue_amount", { ascending: true }).limit(1);
  if (!cs?.length) { check("a fresh digital case exists", false); process.exit(1); }
  const caseId = cs[0].id as string;
  const tables = ["nudges", "payments", "case_events"];
  const before: Record<string, Set<string>> = {};
  for (const t of tables) before[t] = new Set(((await admin.from(t).select("id").eq("case_id", caseId)).data ?? []).map((r: any) => r.id));

  try {
    const token = randomBytes(32).toString("base64url");
    const issued = await admin.rpc("portal_issue_link" as never, { p_case_id: caseId, p_token_hash: createHash("sha256").update(token).digest("hex") } as never);
    check("a link is issued", !issued.error, issued.error?.message ?? "");

    check("a POST without the portal header is refused", (await post("/api/borrower/link", { token }, undefined, { "Content-Type": "application/json" })).status === 400);
    check("a signed-out visitor gets 401 from /me", (await get("/api/borrower/me")).status === 401);

    const l: any = await (await post("/api/borrower/link", { token })).json();
    check("the link resolves with a masked phone only", l.status === "ok" && !/\d{5,}/.test(l.masked_phone ?? "") && !("link_id" in l), JSON.stringify(l));
    const b1 = JSON.stringify(await (await post("/api/borrower/link", { token: "short" })).json());
    const b2 = JSON.stringify(await (await post("/api/borrower/link", { token: randomBytes(32).toString("base64url") })).json());
    check("a malformed and an unknown token look identical", b1 === '{"status":"invalid"}' && b1 === b2, `${b1} / ${b2}`);

    const rq: any = await (await post("/api/borrower/otp/request", { token })).json();
    check("a code is requested", rq.ok === true && typeof rq.channel === "string", JSON.stringify({ ...rq, demo_code: rq.demo_code ? "***" : undefined }));
    if (!rq.demo_code) { check("the server echoes the code (set PORTAL_ECHO_CODE=1, restart npm run dev)", false); throw new Error("no demo_code"); }
    const rq2: any = await (await post("/api/borrower/otp/request", { token })).json();
    check("an immediate second request is throttled", rq2.ok === false && rq2.reason === "rate_limited");

    const wrong: any = await (await post("/api/borrower/otp/verify", { token, code: "000000" })).json();
    check("a wrong code counts an attempt", wrong.ok === false && wrong.reason === "wrong_code" && wrong.attempts_left === 4, JSON.stringify(wrong));
    const vr = await post("/api/borrower/otp/verify", { token, code: rq.demo_code });
    const setCookie = vr.headers.getSetCookie()[0] ?? "";
    check("the right code opens a session with a hardened cookie", ((await vr.json()) as any).ok === true && /HttpOnly/i.test(setCookie) && /SameSite=strict/i.test(setCookie), setCookie.replace(/=[^;]+/, "=..."));
    const cookie = setCookie.split(";")[0];

    const me: any = await (await get("/api/borrower/me", cookie)).json();
    check("me returns summary, payments and messages", !!me.summary && Array.isArray(me.payments) && Array.isArray(me.messages));
    const leaks = keysOf(me).filter((k) => banned.test(k));
    check("no internal fields reach the browser", leaks.length === 0, leaks.join(","));
    check("an unknown receipt is a 404", (await get(`/api/borrower/receipt/${randomUUID()}`, cookie)).status === 404);

    const p1 = await post("/api/borrower/pay", {}, cookie);
    const j1: any = await p1.json();
    check("pay-now returns a payment link", p1.status === 200 && /^https?:\/\//.test(j1.url ?? ""), JSON.stringify(j1));
    const j2: any = await (await post("/api/borrower/pay", {}, cookie)).json();
    check("pressing pay again reuses the same link", !!j1.url && j2.url === j1.url);

    await post("/api/borrower/logout", {}, cookie);
    check("logout ends the session", (await get("/api/borrower/me", cookie)).status === 401);

    const staffApi = await post("/api/portfolio/import", {}, undefined, { "Content-Type": "application/json" });
    check("staff APIs still require sign-in", staffApi.status === 401, String(staffApi.status));
    const agent = await get("/agent");
    check("staff pages still redirect signed-out visitors to /login", agent.status >= 300 && agent.status < 400 && (agent.headers.get("location") ?? "").includes("/login"));
    const bp = await get(`/p/${token}`);
    check("the borrower page path is not redirected to login", !(bp.headers.get("location") ?? "").includes("/login"), String(bp.status));
  } finally {
    await admin.rpc("portal_purge_case" as never, { p_case_id: caseId } as never);
    for (const t of tables) {
      const { data } = await admin.from(t).select("id").eq("case_id", caseId);
      const del = (data ?? []).map((r: any) => r.id).filter((i: string) => !before[t].has(i));
      if (del.length) await admin.from(t).delete().in("id", del);
    }
    await admin.from("cases").update({ status: "new", amount_recovered: 0 }).eq("id", caseId);
  }
  console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
