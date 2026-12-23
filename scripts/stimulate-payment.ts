import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHmac, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { stdin as input, stdout as output } from "node:process";
import { createInterface } from "node:readline/promises";
import type { Database } from "@/types/database";

config({ path: ".env.local" });

const args = process.argv.slice(2);
const createTestMode = args.includes("--create-test");
const positionalArgs = args.filter((arg) => arg !== "--create-test");
const requestedId = positionalArgs[0];
const BASE = process.env.VERIFY_BASE_URL ?? "http://localhost:3000";
const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

type PaymentSelection =
  | { status: "selected"; id: string }
  | { status: "cancelled" }
  | { status: "empty" };

async function selectPaymentId(
  admin: SupabaseClient<Database>
): Promise<PaymentSelection> {
  const { data: payments, error } = await admin
    .from("payments")
    .select("id,amount,gateway_order_id")
    .eq("status", "initiated")
    .not("gateway_order_id", "like", "pending:%")
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) throw new Error(`Could not load eligible payments: ${error.message}`);
  if (!payments?.length) return { status: "empty" };

  const readline = createInterface({ input, output });
  try {
    console.log("Choose an initiated payment to simulate:");
    payments.forEach((payment, index) => {
      console.log(
        `${index + 1}. ${payment.id} | amount ${payment.amount} | link ${payment.gateway_order_id}`
      );
    });

    const answer = (await readline.question("Selection (0 to cancel): ")).trim();
    if (answer === "0") return { status: "cancelled" };

    const selection = Number(answer);
    if (!Number.isInteger(selection) || selection < 1 || selection > payments.length) {
      throw new Error("Invalid selection. No payment was processed.");
    }

    const payment = payments[selection - 1];
    if (!payment) throw new Error("Selected payment was not found.");
    const confirmation = (
      await readline.question(
        `Send a simulated paid webhook for ${payment.id}? (y/N): `
      )
    )
      .trim()
      .toLowerCase();

    return confirmation === "y" || confirmation === "yes"
      ? { status: "selected", id: payment.id }
      : { status: "cancelled" };
  } finally {
    readline.close();
  }
}

async function createTestPayment(
  admin: SupabaseClient<Database>
): Promise<string | null> {
  const { data: cases, error } = await admin
    .from("cases")
    .select("id,account_masked,status,overdue_amount,amount_recovered")
    .not("status", "in", "(paid,closed)")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) throw new Error(`Could not load eligible cases: ${error.message}`);

  const eligibleCases = (cases ?? [])
    .map((caseRow) => {
      const remainingCents =
        Math.round(Number(caseRow.overdue_amount) * 100) -
        Math.round(Number(caseRow.amount_recovered) * 100);
      return { ...caseRow, remainingCents };
    })
    .filter((caseRow) => caseRow.remainingCents > 0);

  if (!eligibleCases.length) {
    throw new Error("No open cases with an outstanding balance are available.");
  }

  const readline = createInterface({ input, output });
  try {
    console.log("Choose a case for a test payment (amount is capped at INR 1.00):");
    eligibleCases.forEach((caseRow, index) => {
      console.log(
        `${index + 1}. ${caseRow.id} | account ${caseRow.account_masked} | outstanding INR ${(caseRow.remainingCents / 100).toFixed(2)}`
      );
    });

    const answer = (await readline.question("Selection (0 to cancel): ")).trim();
    if (answer === "0") return null;

    const selection = Number(answer);
    if (!Number.isInteger(selection) || selection < 1 || selection > eligibleCases.length) {
      throw new Error("Invalid selection. No test payment was created.");
    }

    const caseRow = eligibleCases[selection - 1];
    if (!caseRow) throw new Error("Selected case was not found.");
    const amountCents = Math.min(100, caseRow.remainingCents);
    const amount = amountCents / 100;
    const confirmation = (
      await readline.question(
        `Create an INR ${amount.toFixed(2)} test payment for case ${caseRow.id} and mark it paid? (y/N): `
      )
    )
      .trim()
      .toLowerCase();

    if (confirmation !== "y" && confirmation !== "yes") return null;

    const paymentId = randomUUID();
    const { error: insertError } = await admin.from("payments").insert({
      id: paymentId,
      case_id: caseRow.id,
      amount,
      method: "payment_link",
      status: "initiated",
      gateway_order_id: `plink_SIM_${paymentId}`,
    });
    if (insertError) {
      throw new Error(`Could not create test payment: ${insertError.message}`);
    }

    return paymentId;
  } finally {
    readline.close();
  }
}

async function main() {
  if (positionalArgs.length > 1 || (requestedId && createTestMode)) {
    throw new Error(
      "Usage: npm run simulate:payment [-- <payment-id> | --create-test]"
    );
  }
  if (!requestedId && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw new Error(
      "No payment ID provided. Run this command in an interactive terminal, pass an ID with `npm run simulate:payment -- <payment-id>`, or use `npm run simulate:payment -- --create-test`."
    );
  }
  if (!secret) throw new Error("RAZORPAY_WEBHOOK_SECRET is not set");

  const admin = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  let id = requestedId;
  if (!id) {
    if (createTestMode) {
      const createdId = await createTestPayment(admin);
      if (!createdId) {
        console.log("Cancelled. No payment was created or processed.");
        return;
      }
      id = createdId;
    } else {
      const selection = await selectPaymentId(admin);
      if (selection.status === "cancelled") {
        console.log("Cancelled. No payment was processed.");
        return;
      }
      if (selection.status === "empty") {
        throw new Error(
          "No initiated payments with gateway links are available. Use `npm run simulate:payment -- --create-test` to create one after confirmation."
        );
      }
      id = selection.id;
    }
  }
  if (!id) {
    console.log("Cancelled. No payment was processed.");
    return;
  }

  const { data: p, error } = await admin
    .from("payments")
    .select("id,amount,status,gateway_order_id")
    .eq("id", id)
    .single();
  if (error || !p) throw new Error(`Could not load payment: ${error?.message ?? "No such payment"}`);
  if (p.status !== "initiated") throw new Error(`Payment is already ${p.status}`);
  if (p.gateway_order_id.startsWith("pending:")) throw new Error("This payment has no gateway link yet");

  const paise = Math.round(Number(p.amount) * 100);
  const event = {
    event: "payment_link.paid",
    payload: {
      payment_link: { entity: { id: p.gateway_order_id, reference_id: p.id, amount: paise, amount_paid: paise, status: "paid" } },
      payment: { entity: { id: `pay_SIM_${Date.now()}`, amount: paise, status: "captured", captured: true, method: "upi" } },
    },
  };
  const raw = JSON.stringify(event);
  const res = await fetch(`${BASE}/api/webhooks/razorpay`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-razorpay-signature": createHmac("sha256", secret!).update(raw).digest("hex"),
      "x-razorpay-event-id": `evt_sim_${Date.now()}`,
    },
    body: raw,
  });
  const responseBody = await res.text();
  console.log(res.status, responseBody);
  if (!res.ok) throw new Error(`Webhook failed with HTTP ${res.status}.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
