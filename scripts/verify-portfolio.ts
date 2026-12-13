import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { normalisePhone, parseCsv } from "../src/lib/portfolio/parse";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const password = process.env.SEED_PASSWORD!;
const BASE = process.env.VERIFY_BASE_URL ?? "http://localhost:3000";
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, service, opts);

let failed = false;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
};
async function token(email: string) {
  const c = createClient(url, anon, opts);
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`login failed for ${email}`);
  return data.session.access_token;
}
type Res = { ok?: boolean; fatal?: string; error?: string; reason?: string; validRows?: number; invalidRows?: number; newAccounts?: number; existingAccounts?: number; errorCount?: number; errors?: { row: number; message: string }[]; inserted?: number; unchanged?: number; updated?: number; skippedInvalid?: number; importId?: string | null; totalRows?: number };
async function post(tok: string | null, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`${BASE}/api/portfolio/import`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...headers },
    body: JSON.stringify(body),
  });
  let json: Res = {};
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, json };
}

const stamp = Date.now();
const IST_MS = 5.5 * 3600 * 1000;
const day70 = new Date(Date.now() + IST_MS - 70 * 86400000).toISOString().slice(0, 10);
const HEADER = "account_number,borrower_ref,full_name,phone,email,address,city,state,pincode,language,branch_name,product,emi_amount,outstanding_amount,overdue_amount,missed_emis,overdue_since";
const line = (i: number, o: Record<string, string> = {}) => {
  const d: Record<string, string> = {
    account_number: `QA-IMP-${stamp}-${i}`, borrower_ref: `B-QA-IMP-${stamp}-${i}`, full_name: `Import Tester ${i}`,
    phone: `+9100000${String(90000 + i)}`, email: `imp${i}@example.com`, address: `${i} QA Road`, city: "Pune", state: "Maharashtra",
    pincode: "411005", language: "mr", branch_name: "Pune - Shivajinagar", product: "Personal Loan", emi_amount: "5000",
    outstanding_amount: "90000", overdue_amount: "15000", missed_emis: "3", overdue_since: day70, ...o,
  };
  return HEADER.split(",").map((k) => (/[",\n]/.test(d[k]) ? `"${d[k].replace(/"/g, '""')}"` : d[k])).join(",");
};
const csv = (...rows: string[]) => [HEADER, ...rows].join("\n");

async function main() {
  try { await fetch(BASE, { method: "HEAD" }); } catch {
    console.error(`Cannot reach ${BASE}. Start the app with "npm run dev" in another terminal.`); process.exit(1);
  }

  // ---------- pure parsing checks ----------
  check("quoted fields, escaped quotes and CRLF parse correctly",
    JSON.stringify(parseCsv('a,b\r\n"x,1","y ""q"""\r\n')) === JSON.stringify([["a", "b"], ["x,1", 'y "q"']]));
  check("a leading byte-order mark is ignored", parseCsv("\uFEFFa,b\n1,2")[0][0] === "a");
  check("phone numbers are normalised to +91", normalisePhone("98765 43210") === "+919876543210" && normalisePhone("09876543210") === "+919876543210" && normalisePhone("919876543210") === "+919876543210");
  let threw = false;
  try { parseCsv('a,b\n"open,1'); } catch { threw = true; }
  check("an unclosed quote is reported", threw);

  const vikram = await token("vikram.joshi@recoveriq.demo");
  const neha = await token("neha.patil@recoveriq.demo");
  const rahul = await token("rahul.shinde@recoveriq.demo");
  const anita = await token("anita.kulkarni@recoveriq.demo");
  const fileName = `qa-${stamp}.csv`;
  const good = [line(1), line(2), line(3)];
  const withBad = csv(...good, line(4, { pincode: "123" }));

  try {
    // ---------- access ----------
    check("no credentials: 401", (await post(null, { csv: csv(line(1)), mode: "preview" })).status === 401);
    check("an agent cannot import: 403", (await post(rahul, { csv: csv(line(1)), mode: "preview" })).status === 403);
    check("an L2 manager cannot import: 403", (await post(neha, { csv: csv(line(1)), mode: "preview" })).status === 403);
    check("a foreign origin is refused: 403", (await post(vikram, { csv: csv(line(1)), mode: "preview" }, { origin: "https://evil.example" })).status === 403);

    // ---------- preview ----------
    const p = await post(vikram, { csv: withBad, mode: "preview" });
    check("preview reports 3 valid, 1 invalid, all new", p.status === 200 && p.json.validRows === 3 && p.json.invalidRows === 1 && p.json.newAccounts === 3 && p.json.existingAccounts === 0, JSON.stringify(p.json).slice(0, 200));
    check("the invalid row names the pincode problem", /pincode/.test(p.json.errors?.[0]?.message ?? "") && p.json.errors?.[0]?.row === 5);
    const none = await admin.from("loan_accounts").select("id", { count: "exact", head: true }).like("account_number", `QA-IMP-${stamp}-%`);
    check("preview stores nothing", (none.count ?? 0) === 0);

    // ---------- commit rules ----------
    const c0 = await post(vikram, { csv: withBad, mode: "commit" });
    check("commit with invalid rows is refused unless skipping is chosen", c0.status === 422 && c0.json.reason === "validation");
    const c1 = await post(vikram, { csv: withBad, mode: "commit", skipInvalid: true, filename: fileName });
    check("commit with skipInvalid imports the 3 valid rows", c1.status === 200 && c1.json.inserted === 3 && c1.json.skippedInvalid === 1, JSON.stringify(c1.json).slice(0, 200));
    const { data: accts } = await admin.from("loan_accounts").select("id").like("account_number", `QA-IMP-${stamp}-%`);
    const { data: cs } = await admin.from("cases").select("id,risk_score,channel,assigned_agent_id,branch_id").in("account_id", (accts ?? []).map((a) => a.id));
    check("exactly one case exists per imported account", (cs ?? []).length === 3);
    check("every imported case is scored and routed", (cs ?? []).every((x) => x.risk_score !== null && (x.channel === "field" || x.channel === "digital")));
    check("imported field cases are allocated to an agent", (cs ?? []).filter((x) => x.channel === "field").every((x) => x.assigned_agent_id));
    const run = await admin.from("import_runs").select("rows_total,inserted,skipped_invalid").eq("filename", fileName).maybeSingle();
    check("the run is recorded in the import history", run.data?.rows_total === 4 && run.data.inserted === 3 && run.data.skipped_invalid === 1, JSON.stringify(run.data));
    const c2 = await post(vikram, { csv: csv(...good), mode: "commit" });
    check("importing the same file again creates nothing new", c2.status === 200 && c2.json.inserted === 0 && c2.json.unchanged === 3, JSON.stringify(c2.json).slice(0, 160));

    // ---------- scope ----------
    const outside = await post(vikram, { csv: csv(line(9, { branch_name: "Bengaluru - Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" })), mode: "preview" });
    check("an L1 manager cannot import into another region", outside.json.validRows === 0 && /outside your region/.test(outside.json.errors?.[0]?.message ?? ""));
    const exec = await post(anita, { csv: csv(line(9, { branch_name: "Bengaluru - Indiranagar", city: "Bengaluru", state: "Karnataka", pincode: "560038" })), mode: "preview" });
    check("the executive can import into any region", exec.status === 200 && exec.json.validRows === 1);
    const { data: kar } = await admin.from("branches").select("id,name,region_id");
    const karBranch = kar!.find((b) => b.name === "Bengaluru - Indiranagar")!.id;
    const { data: foreign } = await admin.from("loan_accounts").select("account_number").eq("branch_id", karBranch).limit(1);
    const steal = await post(vikram, { csv: csv(line(8, { account_number: foreign![0].account_number })), mode: "preview" });
    check("an L1 manager cannot overwrite another region's account", steal.json.validRows === 0 && /another region/.test(steal.json.errors?.[0]?.message ?? ""));

    // ---------- malformed files ----------
    check("a missing column is refused with its name", /Missing columns: .*pincode/.test((await post(vikram, { csv: csv(line(1)).replace("pincode", "pin"), mode: "preview" })).json.fatal ?? ""));
    check("an unclosed quote is refused", (await post(vikram, { csv: `${HEADER}\n"abc`, mode: "preview" })).status === 400);
    check("more than 1000 rows is refused", (await post(vikram, { csv: csv(...Array.from({ length: 1001 }, (_, i) => line(i + 100))), mode: "preview" })).status === 400);
    check("an oversized body is refused", [413, 400].includes((await post(vikram, { csv: "x".repeat(1_200_000), mode: "preview" })).status));
  } finally {
    const { data: accts } = await admin.from("loan_accounts").select("id,borrower_id").like("account_number", `QA-IMP-${stamp}-%`);
    const ids = (accts ?? []).map((a) => a.id);
    const bors = (accts ?? []).map((a) => a.borrower_id);
    if (ids.length) {
      const { data: cs } = await admin.from("cases").select("id").in("account_id", ids);
      const caseIds = (cs ?? []).map((c) => c.id);
      if (caseIds.length) {
        await admin.from("payments").delete().in("case_id", caseIds);
        await admin.from("cases").delete().in("id", caseIds);
      }
      await admin.from("loan_accounts").delete().in("id", ids);
      await admin.from("borrower_pii").delete().in("borrower_id", bors);
      await admin.from("borrowers").delete().in("id", bors);
    }
    await admin.from("import_runs").delete().eq("filename", fileName);
  }

  console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });