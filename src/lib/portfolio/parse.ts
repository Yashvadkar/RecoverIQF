import { z } from "zod";

export const COLUMNS = [
  "account_number", "borrower_ref", "full_name", "phone", "email", "address", "city", "state", "pincode",
  "language", "branch_name", "product", "emi_amount", "outstanding_amount", "overdue_amount", "missed_emis", "overdue_since",
] as const;
const OPTIONAL = ["email", "address", "language"];
const REQUIRED = COLUMNS.filter((c) => !OPTIONAL.includes(c));
export const MAX_ROWS = 1000;
export const MAX_CHARS = 1_000_000;

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (inQuotes) throw new Error("The file has an unclosed quote");
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

export function normalisePhone(raw: string): string {
  const d = raw.replace(/[\s\-()]/g, "");
  if (/^\+91[6-9]\d{9}$/.test(d)) return d;
  if (/^91[6-9]\d{9}$/.test(d)) return "+" + d;
  if (/^0?[6-9]\d{9}$/.test(d)) return "+91" + d.slice(-10);
  return d; // left as is so the check below rejects it
}

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const money = z.string().trim().transform((s) => s.replace(/[₹,\s]/g, ""))
  .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, "must be a number with at most 2 decimals"))
  .transform(Number);
const isRealDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

export const rowSchema = z.object({
  account_number: text(4, 40),
  borrower_ref: text(1, 60),
  full_name: text(2, 120),
  // Real Indian mobiles, or the reserved fake range used by the demo dataset (+91 00000 xxxxx).
  phone: z.string().trim().transform(normalisePhone).pipe(z.string().regex(/^\+91(?:[6-9]\d{9}|00000\d{5})$/, "must be a valid Indian mobile number")),
  email: z.string().trim().max(200).regex(/^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/, "must be a valid email"),
  address: z.string().trim().max(300),
  city: text(1, 80),
  state: text(1, 80),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit pincode"),
  language: z.string().trim().toLowerCase().regex(/^$|^(en|hi|mr|kn|gu)$/, "must be en, hi, mr, kn or gu"),
  branch_name: text(1, 120),
  product: text(1, 80),
  emi_amount: money.refine((n) => n > 0 && n <= 100_000_000, "must be above 0"),
  outstanding_amount: money.refine((n) => n <= 10_000_000_000, "is too large"),
  overdue_amount: money,
  missed_emis: z.string().trim().regex(/^\d{1,2}$/, "must be a whole number from 0 to 99").transform(Number),
  overdue_since: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
    .refine(isRealDate, "is not a real date")
    .refine((s) => s <= new Date().toISOString().slice(0, 10), "cannot be in the future"),
}).refine((r) => r.overdue_amount <= r.outstanding_amount, { path: ["overdue_amount"], message: "cannot exceed outstanding_amount" });

export type ImportRow = Omit<z.infer<typeof rowSchema>, "language"> & { language: string };
export type RowError = { row: number; account?: string; message: string };
export type ValidatedRow = { row: number; data: ImportRow };

export function validateCsv(input: string): { fatal: string | null; totalRows: number; rows: ValidatedRow[]; errors: RowError[] } {
  const none = { totalRows: 0, rows: [] as ValidatedRow[], errors: [] as RowError[] };
  if (input.length > MAX_CHARS) return { ...none, fatal: "The file is too large (limit about 1 MB)" };
  let table: string[][];
  try { table = parseCsv(input); } catch (e) { return { ...none, fatal: (e as Error).message }; }
  if (table.length < 2) return { ...none, fatal: "The file needs a header row and at least one data row" };
  if (table.length - 1 > MAX_ROWS) return { ...none, fatal: `At most ${MAX_ROWS} rows per import` };

  const header = table[0].map((h) => h.trim().toLowerCase());
  const missing = REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) return { ...none, fatal: `Missing columns: ${missing.join(", ")}` };
  if (new Set(header).size !== header.length) return { ...none, fatal: "The header has duplicate column names" };

  const rows: ValidatedRow[] = [];
  const errors: RowError[] = [];
  const firstSeen = new Map<string, number>();
  for (let i = 1; i < table.length; i++) {
    const rowNo = i + 1; // row 1 is the header
    const cells = table[i];
    const obj: Record<string, string> = {};
    header.forEach((h, k) => { obj[h] = cells[k] ?? ""; });
    const account = (obj.account_number ?? "").trim();
    if (cells.length > header.length && cells.slice(header.length).some((c) => c.trim() !== "")) {
      errors.push({ row: rowNo, account, message: "has more values than the header has columns" });
      continue;
    }
    const parsed = rowSchema.safeParse(obj);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      errors.push({ row: rowNo, account, message: `${issue.path.join(".") || "row"}: ${issue.message}` });
      continue;
    }
    const prior = firstSeen.get(parsed.data.account_number);
    if (prior) {
      errors.push({ row: rowNo, account, message: `account_number repeats row ${prior}` });
      continue;
    }
    firstSeen.set(parsed.data.account_number, rowNo);
    rows.push({ row: rowNo, data: { ...parsed.data, language: parsed.data.language || "en" } });
  }
  return { fatal: null, totalRows: table.length - 1, rows, errors };
}