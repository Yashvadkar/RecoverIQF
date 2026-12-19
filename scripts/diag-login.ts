import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const password = process.env.SEED_PASSWORD ?? "";
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, service, opts);

async function main() {
  console.log("project host:", new URL(url).hostname);
  console.log("SEED_PASSWORD set:", password.length > 0, "length:", password.length);
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) { console.log("listUsers failed:", error.message); return; }
  console.log("auth users:", data.users.length);
  for (const email of ["rahul.shinde@recoveriq.demo", "anita.kulkarni@recoveriq.demo"]) {
    const u = data.users.find((x) => x.email === email);
    console.log("\n" + email);
    if (!u) { console.log("  NOT FOUND in auth"); continue; }
    const p = (await admin.from("profiles").select("*").eq("id", u.id).maybeSingle()).data as Record<string, unknown> | null;
    console.log("  confirmed:", !!u.email_confirmed_at, "| banned_until:", u.banned_until ?? "none", "| last_sign_in:", u.last_sign_in_at ?? "never");
    console.log("  profile row:", !!p, "| role:", p?.role ?? "n/a");
    const c = createClient(url, anon, opts);
    const r = await c.auth.signInWithPassword({ email, password });
    console.log("  login:", r.error ? `FAILED status=${r.error.status} code=${r.error.code} msg=${r.error.message}` : "OK");
  }
}
main().catch((e) => { console.error(e); process.exit(1); });