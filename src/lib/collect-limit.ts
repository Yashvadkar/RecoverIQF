// Pure rule (no secrets, no database): an agent can collect at most what is still owed on the case.
// Used by the server in startCollection and safe to import in the browser for the same check on the form.
export type LimitCheck = { ok: true } | { ok: false; error: string };

const fmt = (paise: number) => (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function checkCollectAmount(amountRupees: number, remainingRupees: number | null | undefined): LimitCheck {
  const amount = Math.round(amountRupees * 100); // whole paise, so 0.1 + 0.2 style rounding cannot matter
  const remaining = Math.round(Number(remainingRupees ?? 0) * 100);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Enter an amount greater than zero." };
  if (!Number.isFinite(remaining) || remaining <= 0) return { ok: false, error: "Nothing is left to collect on this case." };
  if (amount > remaining) {
    return { ok: false, error: `The amount cannot be more than the remaining Rs ${fmt(remaining)}.` };
  }
  return { ok: true };
}
