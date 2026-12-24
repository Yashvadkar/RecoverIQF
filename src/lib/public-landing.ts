/** Use only a configured HTTP(S) destination. A portal URL here would loop. */
export function publicLandingUrl(raw: string | undefined, host: string | null) {
  if (!raw || !URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  if (url.host === host?.toLowerCase() && url.pathname === "/") return null;
  return url.href;
}
