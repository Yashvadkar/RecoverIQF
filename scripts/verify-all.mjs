// One command for final QA: resets the demo data, runs every verify:* suite in a safe order and prints one summary.
// Usage:  npm run qa                 (needs `npm run dev` running in another window for the suites marked *)
//         npm run qa -- --no-reset   (skip the data reset)
//         npm run qa -- --only=ops,portal
//         npm run qa -- --allow-skip (do not fail when a suite had to be skipped)
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const has = (n) => args.includes(n);
const only = (args.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);
const BASE = process.env.VERIFY_BASE_URL ?? "http://localhost:3000";

// Suites that call the running app (npm run dev). Everything else talks to the database directly.
const NEEDS_SERVER = new Set(["payments", "transcribe", "nudges", "portfolio", "borrower"]);
const ORDER = ["rls", "intake", "engine", "field", "payments", "transcribe", "nudges", "insights", "hardening",
  "concurrency", "ops", "portfolio", "portal", "borrower", "requests", "map", "speech"];

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const scripts = Object.keys(pkg.scripts ?? {});
let suites = scripts.filter((s) => s.startsWith("verify:")).map((s) => s.slice(7));
if (only.length) suites = suites.filter((s) => only.includes(s));
suites.sort((a, b) => {
  const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
  return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b);
});
if (!suites.length) { console.error("No verify:* scripts found (or --only matched nothing)."); process.exit(2); }

const run = (script, extra = []) => {
  const t0 = Date.now();
  const r = spawnSync("npm", ["run", script, ...extra], { shell: true, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return { out: `${r.stdout ?? ""}${r.stderr ?? ""}`, code: r.status ?? 1, secs: Math.round((Date.now() - t0) / 1000) };
};

async function serverUp() {
  try {
    const res = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(4000) });
    return res.status < 500;
  } catch { return false; }
}

const log = [];
const logIt = (title, out) => log.push(`\n===== ${title} =====\n${out}`);

console.log(`QA run: ${suites.length} suites, ${new Date().toISOString()}\n`);

if (!has("--no-reset")) {
  for (const [label, script, extra] of [
    ["reset demo data", "seed:activity", ["--", "--reset", "--yes"]],
    ["re-score cases", "engine:run", []],
  ]) {
    process.stdout.write(`${label} ... `);
    const r = run(script, extra);
    logIt(label, r.out);
    if (r.code !== 0) {
      console.log("FAILED\n" + r.out.split("\n").slice(-15).join("\n"));
      writeFileSync("qa-last-run.log", log.join("\n"));
      process.exit(1);
    }
    console.log(`done (${r.secs}s)`);
  }
  console.log("");
}

const up = await serverUp();
console.log(up ? `app reachable at ${BASE}\n` : `app NOT reachable at ${BASE}: suites marked * will be skipped (start it with npm run dev)\n`);

const results = [];
for (const s of suites) {
  const star = NEEDS_SERVER.has(s) ? "*" : " ";
  if (NEEDS_SERVER.has(s) && !up) {
    results.push({ s, state: "SKIPPED", pass: 0, fail: 0, secs: 0 });
    console.log(`-  ${s.padEnd(12)}${star} SKIPPED (app not running)`);
    continue;
  }
  const r = run(`verify:${s}`);
  logIt(`verify:${s}`, r.out);
  const pass = (r.out.match(/^PASS\b/gm) ?? []).length;
  const failLines = r.out.split("\n").filter((l) => /^FAIL\b/.test(l));
  const ok = r.code === 0 && /ALL CHECKS PASSED/.test(r.out) && failLines.length === 0;
  results.push({ s, state: ok ? "PASSED" : "FAILED", pass, fail: failLines.length, secs: r.secs });
  console.log(`${ok ? "ok" : "XX"} ${s.padEnd(12)}${star} ${ok ? "passed" : "FAILED"}  ${pass} checks passed, ${failLines.length} failed (${r.secs}s)`);
  if (!ok) {
    const lines = failLines.length ? failLines : r.out.trim().split("\n").slice(-6);
    for (const l of lines.slice(0, 12)) console.log("     " + l.slice(0, 220));
  }
}

writeFileSync("qa-last-run.log", log.join("\n"));
const failed = results.filter((r) => r.state === "FAILED");
const skipped = results.filter((r) => r.state === "SKIPPED");
const total = results.reduce((a, r) => a + r.pass, 0);
console.log(`\n${results.length - failed.length - skipped.length} of ${results.length} suites passed, ${total} checks passed in total.`);
if (skipped.length) console.log(`Skipped: ${skipped.map((r) => r.s).join(", ")}`);
if (failed.length) console.log(`Failed: ${failed.map((r) => r.s).join(", ")}`);
console.log("Full output: qa-last-run.log (do not commit it)");
const bad = failed.length > 0 || (skipped.length > 0 && !has("--allow-skip"));
console.log(bad ? "\nQA NOT CLEAN" : "\nQA CLEAN");
process.exit(bad ? 1 : 0);
