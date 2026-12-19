/* eslint-disable @typescript-eslint/no-explicit-any */
// Usage: npm run import:pincodes [-- path/to/file.csv]
// Loads pincode centroids (pincode,lat,lng,area,district,state) into public.pincode_geo, then reports how many of
// the pincodes used by your borrowers, branches and agents have coordinates.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { config } from "dotenv";

config({ path: ".env.local" });

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const file = process.argv.find((a, i) => i > 1 && a.endsWith(".csv")) ?? "data/pincode_geo_demo.csv";

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); if (row.some((x) => x !== "")) rows.push(row); }
  return rows;
}

async function main() {
  const rows = parseCsv(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (n: string) => head.indexOf(n);
  if (["pincode", "lat", "lng"].some((n) => col(n) < 0)) throw new Error("CSV needs columns: pincode, lat, lng (optional: area, district, state)");

  const ok: any[] = [];
  const rejected: string[] = [];
  for (const r of rows.slice(1)) {
    const pincode = (r[col("pincode")] ?? "").trim();
    const lat = Number(r[col("lat")]), lng = Number(r[col("lng")]);
    if (!/^\d{6}$/.test(pincode) || !(lat >= 6 && lat <= 38) || !(lng >= 68 && lng <= 98)) { rejected.push(pincode || "(blank)"); continue; }
    const opt = (n: string) => (col(n) >= 0 ? (r[col(n)] ?? "").trim() || null : null);
    ok.push({ pincode, lat, lng, area: opt("area"), district: opt("district"), state: opt("state") });
  }

  for (let i = 0; i < ok.length; i += 200) {
    const { error } = await admin.from("pincode_geo").upsert(ok.slice(i, i + 200), { onConflict: "pincode" });
    if (error) throw new Error(`import failed at row ${i}: ${error.message}`);
  }
  console.log(`imported ${ok.length} pincodes from ${file}` + (rejected.length ? `; rejected ${rejected.length}: ${rejected.slice(0, 10).join(", ")}` : ""));

  // coverage of the pincodes your data actually uses
  const used = new Set<string>();
  for (const [table, column] of [["borrowers", "pincode"], ["branches", "pincode"], ["agent_profiles", "home_pincode"]] as const) {
    const { data } = await admin.from(table).select(column).range(0, 4999);
    for (const r of (data ?? []) as any[]) if (r[column]) used.add(String(r[column]));
  }
  const have = new Set<string>();
  const list = [...used];
  for (let i = 0; i < list.length; i += 200) {
    const { data } = await admin.from("pincode_geo").select("pincode").in("pincode", list.slice(i, i + 200));
    for (const r of data ?? []) have.add(r.pincode);
  }
  const missing = list.filter((p) => !have.has(p)).sort();
  console.log(`coverage: ${have.size} of ${used.size} pincodes in your data have coordinates`);
  if (missing.length) console.log(`not mapped (cases there show as "location unknown"): ${missing.slice(0, 40).join(", ")}${missing.length > 40 ? " ..." : ""}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
