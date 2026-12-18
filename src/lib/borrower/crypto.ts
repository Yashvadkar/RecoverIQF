import "server-only";
import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";

function secret(): string {
  const s = process.env.PORTAL_SECRET;
  if (!s || s.length < 32) throw new Error("PORTAL_SECRET is missing or shorter than 32 characters");
  return s;
}
const hmac = (label: string, value: string) => createHmac("sha256", secret()).update(`${label}:${value}`).digest("hex");

export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const newToken = () => randomBytes(32).toString("base64url"); // 256 bits
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const newOtp = () => String(randomInt(100000, 1000000));
export const hashOtp = (linkId: string, code: string) => hmac("otp", `${linkId}:${code}`);
export const newSession = newToken;
export const hashSession = (s: string) => hmac("sess", s);
export const ipKey = (ip: string) => hmac("ip", ip).slice(0, 40);
