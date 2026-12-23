import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { getDayKeyIST } from "@/lib/format";

// One synthetic account shared by local browser sessions. Never writes to Supabase.
const file = ".next/borrower-demo.json";
const enabled = process.env.NODE_ENV === "development" && process.env.DEMO_MODE === "true";
type Entry = { id: string; kind: string; amount: number; detail: string; at: string };
function read(): Entry[] {
  try { return JSON.parse(readFileSync(file, "utf8")); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return []; throw e; }
}
function snapshot(entries: Entry[]) {
  const due = 9200 - entries.reduce((n,e) => n + (e.kind === "Payment" ? e.amount : 0), 0);
  return { entries, due, version: entries[0]?.id ?? "start" };
}
const json = (value: unknown, status = 200) => Response.json(value, {status, headers: {"Cache-Control":"no-store"}});
export function GET() {
  return enabled ? json(snapshot(read())) : json({},404);
}
export async function POST(req: Request) {
  if (!enabled || req.headers.get("x-riq-demo") !== "1") return json({},404);
  const body = await req.json().catch(() => null);
  const entries = read();
  const {due, version} = snapshot(entries);
  if (body?.version !== version) return json({error:"Account changed. Review the updated balance."},409);
  const {kind, amount, detail} = body;
  if (kind === "Reset" && entries.length) {
    renameSync(file, file + "." + randomUUID());
    return json(snapshot([]));
  }
  if (!due || !["Payment","Promise","Hardship","Dispute"].includes(kind)) return json({error:"Action unavailable."},400);
  if (kind !== "Payment" && entries.some(e => e.kind === kind)) return json({error:"There is already a request of this type."},409);
  const money = kind === "Payment" || kind === "Promise";
  if (money && (!Number.isSafeInteger(amount) || amount < 1 || amount > due)) return json({error:"Check the amount."},400);
  if (kind === "Promise" && (typeof detail !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(detail) ||
    !Number.isFinite(Date.parse(detail)) || getDayKeyIST(detail) !== detail || detail < getDayKeyIST(Date.now()) || detail > getDayKeyIST(Date.now()+60*86400000))) return json({error:"Choose a valid payment date."},400);
  if (kind === "Hardship" && !["Salary delay","Medical expenses","Reduced income"].includes(detail) ||
      kind === "Dispute" && !["Payment missing","Incorrect balance","Account not recognised"].includes(detail)) return json({error:"Choose a reason."},400);
  const item = {id:randomUUID(),kind,amount:money ? amount : 0,detail:kind === "Payment" ? "Simulated UPI" : detail,at:new Date().toISOString()};
  entries.unshift(item);
  writeFileSync(file + ".tmp",JSON.stringify(entries));
  renameSync(file + ".tmp",file);
  return json(snapshot(entries));
}
