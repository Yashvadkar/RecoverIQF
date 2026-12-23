import type { NextConfig } from "next";
import path from "node:path";

const isProd = process.env.NODE_ENV === "production";
const supabaseHost = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").host; } catch { return ""; }
})();
// "report-only" logs violations in the browser console without blocking; switch to "enforce" after checking every screen.
const cspMode = process.env.CSP_MODE ?? "report-only";

const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.tile.openstreetmap.org",
  "font-src 'self' data:",
  `connect-src 'self' https://${supabaseHost} wss://${supabaseHost}`,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig: NextConfig = {
  devIndicators: false,
  turbopack: { root: path.resolve(__dirname) },
  poweredByHeader: false,
  async headers() {
    const h = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "geolocation=(self), microphone=(self), camera=(), payment=()" },
    ];
    if (isProd) {
      h.push({ key: "Strict-Transport-Security", value: "max-age=31536000" });
      if (cspMode === "enforce") h.push({ key: "Content-Security-Policy", value: csp });
      else if (cspMode === "report-only") h.push({ key: "Content-Security-Policy-Report-Only", value: csp });
    }
    return [{ source: "/:path*", headers: h }];
  },
};

export default nextConfig;