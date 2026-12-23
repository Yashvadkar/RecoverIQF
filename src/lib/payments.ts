import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPaymentLink } from "@/lib/razorpay";
import { checkCollectAmount } from "@/lib/collect-limit";

const inputSchema = z.object({
  caseId: z.string().uuid(),
  amount: z
    .number()
    .positive()
    .max(10_000_000)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Amount can have at most 2 decimal places"),
});

export type CollectionResult =
  | { ok: true; paymentId: string; shortUrl: string; amount: number; reused: boolean }
  | { ok: false; error: string };

export async function startCollection(input: unknown): Promise<CollectionResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request" };
  const { caseId, amount } = parsed.data;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };

  // Row-level security limits this to cases the signed-in user can see.
  const { data: c } = await supabase
    .from("case_overview").select("id, account_masked, amount_remaining").eq("id", caseId).maybeSingle();
  if (!c) return { ok: false, error: "Case not found." };

  // Never collect more than what is still owed on this case.
  const limit = checkCollectAmount(amount, c.amount_remaining);
  if (!limit.ok) return { ok: false, error: limit.error };

  const admin = createAdminClient();
  const paymentId = randomUUID();
  const { data, error } = await admin.rpc("begin_payment", {
    p_payment_id: paymentId, p_case_id: caseId, p_amount: amount, p_actor: user.id,
  });
  if (error) return { ok: false, error: error.message };

  const begun = data as unknown as { payment_id: string; short_url?: string | null; reused: boolean };
  if (begun.reused) {
    return begun.short_url
      ? { ok: true, paymentId: begun.payment_id, shortUrl: begun.short_url, amount, reused: true }
      : { ok: false, error: "A payment link is already being created. Try again in a few seconds." };
  }

  try {
    const link = await createPaymentLink({
      amountRupees: amount,
      referenceId: paymentId,
      description: `Overdue payment for account ${c.account_masked}`,
    });
    const { error: upErr } = await admin
      .from("payments").update({ gateway_order_id: link.id, short_url: link.short_url }).eq("id", paymentId);
    if (upErr) console.error("payment link created but not stored", paymentId, upErr.message);
    return { ok: true, paymentId, shortUrl: link.short_url, amount, reused: false };
  } catch (e) {
    console.error("razorpay link creation failed", e instanceof Error ? e.message : e);
    await admin.from("payments").update({ status: "failed", failure_reason: "gateway_error" }).eq("id", paymentId);
    return { ok: false, error: "The payment gateway is unavailable. Please try again." };
  }
}
// System-initiated link for digital self-cure (no agent involved).
export async function ensureSystemPaymentLink(caseId: string): Promise<{ paymentId: string; shortUrl: string } | null> {
  const admin = createAdminClient();
  const paymentId = randomUUID();
  const { data, error } = await admin.rpc("begin_system_payment", { p_payment_id: paymentId, p_case_id: caseId });
  if (error) {
    console.error("begin_system_payment failed", error.message);
    return null;
  }
  const begun = data as unknown as { payment_id: string; amount: number; short_url?: string | null; reused: boolean };
  if (begun.reused) return begun.short_url ? { paymentId: begun.payment_id, shortUrl: begun.short_url } : null;

  const { data: c } = await admin.from("cases").select("account_masked").eq("id", caseId).single();
  try {
    const link = await createPaymentLink({
      amountRupees: Number(begun.amount),
      referenceId: paymentId,
      description: `Overdue payment for account ${c?.account_masked ?? ""}`,
    });
    await admin.from("payments").update({ gateway_order_id: link.id, short_url: link.short_url }).eq("id", paymentId);
    return { paymentId, shortUrl: link.short_url };
  } catch (e) {
    console.error("system payment link failed", e instanceof Error ? e.message : e);
    await admin.from("payments").update({ status: "failed", failure_reason: "gateway_error" }).eq("id", paymentId);
    return null;
  }
}
