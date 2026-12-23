import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local" });

const base = (process.argv[2] ?? process.env.VERIFY_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const https = base.startsWith("https://");
let failed = false;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
};
const call = (path: string, init: RequestInit = {}) => fetch(base + path, { redirect: "manual", ...init });

async function main() {
  console.log(`Smoke test against ${base}\n`);
  const login = await call("/login");
  check("the login page loads", login.status === 200, String(login.status));
  const health = await call("/api/health");
  const hb = (await health.json().catch(() => null)) as { status?: string } | null;
  check("the health endpoint reports ok", health.status === 200 && hb?.status === "ok", String(health.status));

    const landing = await call("/");
  check("the landing page loads for a signed-out visitor", landing.status === 200, String(landing.status));

  for (const p of ["/agent", "/manager", "/executive"]) {
    const r = await call(p);
    check(`${p} redirects a signed-out visitor to /login`, [307, 308].includes(r.status) && (r.headers.get("location") ?? "").includes("/login"), `${r.status} ${r.headers.get("location") ?? ""}`);
  }
    const portalBase = (process.argv.find((a) => a.startsWith("http")) ?? "").replace(/\/$/, "");
  const noHdr = await fetch(`${portalBase}/api/borrower/link`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: "x" }) });
  check("the borrower API refuses a request without the portal header", noHdr.status === 400, String(noHdr.status));
  const lk = await fetch(`${portalBase}/api/borrower/link`, { method: "POST", headers: { "Content-Type": "application/json", "x-riq-portal": "1" }, body: JSON.stringify({ token: "x" }) });
  const lkBody = (await lk.json().catch(() => null)) as { status?: string } | null;
  check("the borrower portal is configured (PORTAL_SECRET is set)", lk.status === 200 && lkBody?.status === "invalid", String(lk.status));
  const me = await fetch(`${portalBase}/api/borrower/me`, { redirect: "manual" });
  check("the borrower session route needs a session", me.status === 401, String(me.status));
  const bp = await fetch(`${portalBase}/p/${"a".repeat(43)}`, { redirect: "manual" });
  check("the borrower page /p/[token] exists", bp.status === 200, String(bp.status));
  
  const h = login.headers;
  check("X-Content-Type-Options is nosniff", h.get("x-content-type-options") === "nosniff");
  check("clickjacking is blocked", h.get("x-frame-options") === "DENY");
  check("a referrer policy is set", !!h.get("referrer-policy"));
  check("geolocation and microphone are limited to this site", /geolocation=\(self\)/.test(h.get("permissions-policy") ?? "") && /microphone=\(self\)/.test(h.get("permissions-policy") ?? ""));
  check("the framework version is not advertised", !h.get("x-powered-by"));
  if (https) {
    check("HSTS is enabled", !!h.get("strict-transport-security"));
    check("a Content-Security-Policy is sent (enforced or report-only)", !!(h.get("content-security-policy") ?? h.get("content-security-policy-report-only")));
  } else console.log("SKIP  HSTS and CSP checks (local http; they apply in production only)");

  const wh = await call("/api/webhooks/razorpay", { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
  check("an unsigned payment webhook is rejected", wh.status === 400, String(wh.status));
  for (const method of ["GET", "POST"]) {
    const c = await call("/api/cron/nudges", { method });
    check(`the cron route rejects ${method} without the secret`, c.status === 401, String(c.status));
  }
  const bad = await call("/api/cron/nudges", { method: "POST", headers: { authorization: "Bearer wrong-secret-value" } });
  check("the cron route rejects a wrong secret", bad.status === 401, String(bad.status));
  const tr = await call("/api/notes/transcribe", { method: "POST" });
  check("transcription rejects a signed-out request", tr.status === 401, String(tr.status));
  const tr2 = await call("/api/notes/transcribe", { method: "POST", headers: { authorization: "Bearer not-a-real-token" } });
  check("transcription rejects an invalid token", tr2.status === 401, String(tr2.status));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) {
    const anon = createClient(url, key, { auth: { persistSession: false } });
    const r = await anon.from("cases").select("id").limit(1);
    check("an anonymous visitor cannot read cases", !!r.error || (r.data ?? []).length === 0, r.error?.code ?? "no rows");
    const p = await anon.from("borrower_pii").select("phone").limit(1);
    check("an anonymous visitor cannot read borrower contact data", !!p.error || (p.data ?? []).length === 0, p.error?.code ?? "no rows");
  }

  console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });