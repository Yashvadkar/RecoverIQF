import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PREFIXES = ["/login"];
// Borrower pages and APIs never involve a staff session.
const BORROWER_PREFIXES = ["/p/", "/api/borrower/"];
const ROLE_HOME: Record<string, string> = {
  agent: "/agent", l2_manager: "/manager", l1_manager: "/manager", executive: "/executive",
};

function redirectTo(request: NextRequest, to: string, from: NextResponse) {
  const res = NextResponse.redirect(new URL(to, request.url));
  from.cookies.getAll().forEach((c) => res.cookies.set(c)); // keep refreshed auth cookies
  return res;
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (BORROWER_PREFIXES.some((p) => path.startsWith(p))) return NextResponse.next({ request });

  const requestHeaders = new Headers(request.headers);
  // Strip any client-supplied value before trusting it downstream.
  requestHeaders.delete("x-recoveriq-uid");

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: requestHeaders } });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // getUser() validates the token with Supabase Auth, so don't swap it for a cookie read.
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    requestHeaders.set("x-recoveriq-uid", user.id);
    const updated = NextResponse.next({ request: { headers: requestHeaders } });
    response.cookies.getAll().forEach((c) => updated.cookies.set(c));
    response = updated;
  }
  const isPublic = path === "/" || PUBLIC_PREFIXES.some((p) => path.startsWith(p));

  if (!user && !isPublic) {
    if (path.startsWith("/api/")) {
      // Routes that accept a bearer token validate it themselves.
      if (request.headers.get("authorization")?.startsWith("Bearer ")) return response;
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    return redirectTo(request, "/login", response);
  }

  if (user && (path === "/" || path === "/login")) {
    const { data: profile } = await supabase
      .from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
    const home = profile?.is_active ? ROLE_HOME[profile.role as string] : undefined;
    if (home) return redirectTo(request, home, response);
    // Signed in without a usable profile: show the page instead of looping.
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_next/hmr|_next/webpack-hmr|favicon.ico|api/webhooks|api/health|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?|mp4|webm|txt|xml|js|css|map|webmanifest)$).*)",
  ],
};