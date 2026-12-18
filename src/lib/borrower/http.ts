import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipKey } from "./crypto";

const prod = process.env.NODE_ENV === "production";
const cookieName = () => (prod ? "__Host-riq_portal" : "riq_portal");

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const needsHeader = (req: NextRequest) => req.headers.get("x-riq-portal") === "1";

export async function readJson(req: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const clientIp = (req: NextRequest) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";

// Returns a response when the caller must stop (limit hit, or the limiter itself is down: fail closed).
export async function limited(req: NextRequest, name: string, limit: number, windowS: number) {
  const { data, error } = await createAdminClient().rpc("portal_rate_hit", {
    p_key: `${name}:${ipKey(clientIp(req))}`, p_limit: limit, p_window_s: windowS,
  });
  if (error) { console.error("portal rate limiter error", error.code); return json({ error: "unavailable" }, 503); }
  return data ? null : json({ error: "too_many_requests" }, 429);
}

const cookieOpts = { httpOnly: true, secure: prod, sameSite: "strict" as const, path: "/" };
export const sessionToken = (req: NextRequest) => {
  const v = req.cookies.get(cookieName())?.value;
  return v && /^[A-Za-z0-9_-]{43}$/.test(v) ? v : null;
};
export const setSession = (res: NextResponse, token: string) => res.cookies.set(cookieName(), token, { ...cookieOpts, maxAge: 3600 });
export const clearSession = (res: NextResponse) => res.cookies.set(cookieName(), "", { ...cookieOpts, maxAge: 0 });

// Maps a database error from a session-bound function to a response.
export function sessionFail(error: { code?: string }) {
  if (error.code === "28000") { const r = json({ error: "session_expired" }, 401); clearSession(r); return r; }
  if (error.code === "P0002") return json({ error: "not_found" }, 404);
  console.error("portal db error", error.code);
  return json({ error: "unavailable" }, 503);
}
