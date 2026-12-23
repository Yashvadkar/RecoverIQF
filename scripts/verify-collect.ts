// Checks the rule that stops an agent collecting more than the borrower still owes. No network, no database.
import { checkCollectAmount } from "../src/lib/collect-limit";

let failed = false;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
};
const ok = (a: number, r: number | null | undefined) => checkCollectAmount(a, r).ok === true;
const err = (a: number, r: number | null | undefined) => {
  const c = checkCollectAmount(a, r);
  return c.ok ? "" : c.error;
};

check("collecting exactly what remains is allowed", ok(5000, 5000));
check("collecting part of what remains is allowed", ok(1200.5, 5000));
check("one paisa above the remaining amount is refused", !ok(5000.01, 5000));
check("far above the remaining amount is refused", !ok(1_000_000, 5000));
check("the refusal names the remaining amount", /Rs 5,?000/.test(err(6000, 5000)), err(6000, 5000));
check("zero is refused", !ok(0, 5000));
check("a negative amount is refused", !ok(-10, 5000));
check("NaN and Infinity are refused", !ok(NaN, 5000) && !ok(Infinity, 5000));
check("a case with nothing remaining refuses any amount", !ok(1, 0) && /Nothing is left/.test(err(1, 0)));
check("a missing remaining amount refuses (never allows)", !ok(100, null) && !ok(100, undefined));
check("a negative remaining amount refuses", !ok(100, -50));
check("decimal remaining amounts compare in whole paise", ok(1234.56, 1234.56) && !ok(1234.57, 1234.56));
check("floating point noise does not block a valid full payment", ok(0.1 + 0.2, 0.3) && ok(4999.99 + 0.01, 5000));
check("a string-like remaining amount from the database still works", ok(100, "500" as unknown as number));

console.log(failed ? "\nSOME CHECKS FAILED" : "\nALL CHECKS PASSED");
process.exit(failed ? 1 : 0);
