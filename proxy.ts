/**
 * Next.js proxy: auth gate for non-localhost deployments.
 *
 * Uses HMAC-signed HttpOnly session cookies via lib/auth.ts, fails closed when
 * SADHANA_PASSCODE is unset on remote hosts, redirects browser navigations to /login,
 * and returns 401 JSON for unauthenticated API calls.
 */

import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, verifySessionToken } from "@/lib/auth";

const PUBLIC_PATHS = [
  "/_next",
  "/favicon.ico",
  "/icons",
  "/manifest.webmanifest",
  "/sw.js",
  "/api/auth",
  "/login",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname.startsWith(p));
}

function stripPort(hostHeader: string): string {
  const first = hostHeader.split(",")[0]?.trim().toLowerCase() ?? "";
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    return end >= 0 ? first.slice(0, end + 1) : first;
  }
  const colon = first.lastIndexOf(":");
  if (colon > 0 && first.indexOf(":") === colon) return first.slice(0, colon);
  return first;
}

function isLocalHostname(raw: string): boolean {
  const hostname = stripPort(raw);
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]") {
    return true;
  }
  const extra = process.env.SADHANA_TRUSTED_LOCAL_HOSTS?.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean) ?? [];
  return extra.includes(hostname);
}

function isLocalhostRequest(request: NextRequest): boolean {
  if (!isLocalHostname(request.nextUrl.hostname)) return false;

  // Next.js 16 populates x-forwarded-host from Host internally on every request,
  // so verify its hostname is also loopback rather than rejecting its mere presence.
  const fwdHost = request.headers.get("x-forwarded-host");
  if (fwdHost && !isLocalHostname(fwdHost)) return false;

  // Reject if a reverse proxy reports a non-loopback client address.
  const fwdFor = request.headers.get("x-forwarded-for");
  if (fwdFor) {
    const clientIp = fwdFor.split(",")[0]?.trim().toLowerCase() ?? "";
    if (clientIp && !isLocalHostname(clientIp) && clientIp !== "::ffff:127.0.0.1") {
      return false;
    }
  }

  return true;
}

export async function proxy(request: NextRequest) {
  if (isLocalhostRequest(request)) {
    return NextResponse.next();
  }

  // Explicit opt-in for ephemeral public portfolio demos (never set for private data).
  if (process.env.SADHANA_DEMO_MODE === "true") {
    return NextResponse.next();
  }

  if (isPublicPath(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const passcode = process.env.SADHANA_PASSCODE;

  // Fail closed: refuse remote serving when passcode isn't configured.
  if (!passcode) {
    return new NextResponse(
      JSON.stringify({
        error: "Sadhana is not configured for remote access. Set SADHANA_PASSCODE in .env.local.",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } },
    );
  }

  const cookie = request.cookies.get(AUTH_COOKIE)?.value;
  if (await verifySessionToken(cookie, passcode)) {
    return NextResponse.next();
  }

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return new NextResponse(JSON.stringify({ ok: false, error: "Authentication required" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
