"use server";

import { z } from "zod";
import { sendEmail } from "@/lib/nudges/providers";

const pilotSchema = z.string().trim().email();

export async function requestPilot(email: string): Promise<boolean> {
  const parsed = pilotSchema.safeParse(email);
  if (!parsed.success) return false;

  const recipient = parsed.data;
  const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  const loginUrl = `${appUrl}/login`;
  const idempotencyKey = `pilot-${recipient.toLowerCase()}-${Math.floor(Date.now() / 60_000)}`;

  try {
    await sendEmail({
      to: recipient,
      subject: "Your RecoverIQ Pilot Setup Link",
      text: [
        "Welcome to RecoverIQ.",
        "",
        "Your pilot sandbox is ready with 204 simulated cases across 6 cities, role-based portals (Field Agent, L2 Manager, L1 Head, Executive), Sarvam multilingual STT, and Razorpay webhook settlement.",
        "",
        `Sign in to the Staff Portal: ${loginUrl}`,
        "",
        "— Team Aether · RecoverIQ",
      ].join("\n"),
      html: `
        <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#10292d;background:#f7f6f0;border-radius:12px;">
          <h2 style="margin:0 0 12px;font-size:22px;color:#10292d;">Your RecoverIQ Pilot is Ready</h2>
          <p style="margin:0 0 16px;line-height:1.55;color:#355156;">
            Explore the RecoverIQ Operations Portal with <strong>204 simulated cases</strong> across 6 cities, role-based views (Field Agent, L2 Manager, L1 Head, Executive), Sarvam multilingual voice notes, and SHA-256 audit verification.
          </p>
          <a href="${loginUrl}" style="display:inline-block;padding:12px 20px;background:#10292d;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600;font-size:14px;">
            Open Staff Portal →
          </a>
          <p style="margin:20px 0 0;font-size:12px;color:#5a7074;">
            RecoverIQ · Built by Team Aether
          </p>
        </div>
      `,
      idempotencyKey,
    });
    return true;
  } catch (err) {
    console.error("requestPilot email failed:", err instanceof Error ? err.message : err);
    return false;
  }
}
