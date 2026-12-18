import "server-only";
import { demoAllows } from "@/lib/nudges/demo";
import { SendError, sendEmail, sendSms } from "@/lib/nudges/providers";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export async function deliverOtp(a: { channel: "sms" | "email"; to: string; code: string; lender: string; otpId: string }) {
  const text = `${a.lender}: ${a.code} is your one-time code to view your loan account. It is valid for 10 minutes. Do not share it with anyone.`;
  const echoOn = process.env.PORTAL_ECHO_CODE === "1";
  const provider =
    a.channel === "sms"
      ? process.env.SMS_PROVIDER ?? (process.env.TEXTBEE_API_KEY ? "textbee" : "console")
      : process.env.EMAIL_PROVIDER ?? (process.env.RESEND_API_KEY ? "resend" : "console");

  const guard = demoAllows(a.channel, a.to);
  if (!guard.allowed) return { delivered: false, blocked: true, echo: echoOn ? a.code : undefined };
  try {
    if (a.channel === "sms") await sendSms({ to: a.to, body: text });
    else await sendEmail({
      to: a.to, subject: `${a.lender}: your verification code`, text,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px">${esc(text)}</div>`,
      idempotencyKey: `otp:${a.otpId}`,
    });
  } catch (e) {
    console.error("otp send failed", e instanceof SendError ? e.code : "unexpected_error");
    return { delivered: false, blocked: false, echo: undefined };
  }
  return { delivered: true, blocked: false, echo: echoOn && provider === "console" ? a.code : undefined };
}
