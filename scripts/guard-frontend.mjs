import { execSync } from "node:child_process";

const base = process.argv[2] || "main";
const PROTECTED = [
  "supabase/", "scripts/", ".github/", ".agents/", "vercel.json", "next.config.ts",
  "tsconfig.json", "postcss.config.mjs", "eslint.config.mjs",
  "src/proxy.ts", "src/types/database.ts", "src/lib/supabase/", "src/lib/auth.ts",
  "src/lib/payments.ts", "src/lib/razorpay.ts", "src/lib/nudges/", "src/lib/speech/",
  "src/app/api/", "src/app/actions/", "src/app/login/actions.ts","src/lib/api-auth.ts", "src/lib/portfolio/", "src/lib/borrower/", "docs/BACKEND_CONTRACT.md",
];
const REVIEW = ["package.json", "package-lock.json", "components.json"];

const run = (cmd) =>
  execSync(cmd, { encoding: "utf8" }).split(/\r?\n/).map((s) => s.trim().replace(/\\/g, "/")).filter(Boolean);
const hit = (f, list) => list.some((p) => (p.endsWith("/") ? f.startsWith(p) : f === p));

let changed;
try {
  const mergeBase = run(`git merge-base ${base} HEAD`)[0];
  changed = [...new Set([...run(`git diff --name-only ${mergeBase}`), ...run("git ls-files --others --exclude-standard")])];
} catch {
  console.error(`Could not compare with "${base}". Check the branch name.`);
  process.exit(2);
}

const bad = changed.filter((f) => hit(f, PROTECTED));
const review = changed.filter((f) => hit(f, REVIEW));
console.log(`${changed.length} file(s) changed since ${base}.`);
if (review.length) console.log(`REVIEW (dependencies or config changed): ${review.join(", ")}`);
if (bad.length) {
  console.error(`\nFAIL: protected files were changed:\n  ${bad.join("\n  ")}`);
  process.exit(1);
}
console.log("PASS: no protected files changed.");