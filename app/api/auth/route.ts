/**
 * POST   /api/auth — verify passcode and issue signed HttpOnly session cookie.
 * DELETE /api/auth — clear session cookie.
 */

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { fail, readJson } from "@/lib/api";
import { AUTH_COOKIE, signSessionToken, timingSafeEqualStr } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginSchema = z.object({
  passcode: z.string().min(1).max(200),
});

export async function POST(request: NextRequest) {
  const expected = process.env.SADHANA_PASSCODE;
  if (!expected) {
    return fail("Remote passcode authentication is not configured (set SADHANA_PASSCODE).", 503);
  }

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = loginSchema.safeParse(body.value);
  if (!parsed.success) return fail("Enter a passcode.", 400);

  if (!timingSafeEqualStr(parsed.data.passcode, expected)) {
    return fail("Incorrect passcode.", 401);
  }

  const token = await signSessionToken(expected);
  const res = NextResponse.json({ ok: true, data: { authenticated: true } });
  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";

  res.cookies.set(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true, data: { authenticated: false } });
  res.cookies.set(AUTH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
