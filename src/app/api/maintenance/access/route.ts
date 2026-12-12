import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { readRequestBodyWithinLimit } from "@/lib/inputLimits";
import {
  BYPASS_COOKIE,
  MAINTENANCE_HEADERS,
  MAINTENANCE_SESSION_TTL_SECONDS,
  bypassToken,
  isMaintenanceEnabled,
  isUsableBypassSecret,
  maintenanceHtml,
  maintenanceRateLimitKey,
  verifyMaintenancePassword,
} from "@/lib/maintenance";

export const runtime = "nodejs";

const MAX_FORM_BYTES = 2048;
const RATE_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 };

function htmlResponse(status: number, showAccessError: boolean, retryAfter?: number) {
  const headers = new Headers(MAINTENANCE_HEADERS);
  headers.set("Content-Type", "text/html; charset=utf-8");
  if (retryAfter !== undefined) headers.set("Retry-After", String(Math.max(1, retryAfter)));
  return new NextResponse(maintenanceHtml(showAccessError), { status, headers });
}

export async function POST(request: Request) {
  if (!isMaintenanceEnabled(process.env.MAINTENANCE_MODE)) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const secret = process.env.MAINTENANCE_BYPASS_SECRET;
  if (!isUsableBypassSecret(secret)) return htmlResponse(503, true, 60);

  const rateLimitKey = await maintenanceRateLimitKey(getClientIp(request), secret);
  const rateLimit = await checkRateLimit(rateLimitKey, RATE_LIMIT);
  if (!rateLimit.success) {
    return htmlResponse(
      429,
      true,
      Math.ceil((rateLimit.resetAt - Date.now()) / 1000),
    );
  }

  if (!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return htmlResponse(415, true);
  }

  const body = await readRequestBodyWithinLimit(request, MAX_FORM_BYTES);
  if (!body) return htmlResponse(413, true);

  const fields = [...new URLSearchParams(new TextDecoder().decode(body)).entries()];
  if (fields.length !== 1 || fields[0]?.[0] !== "password") {
    return htmlResponse(400, true);
  }

  if (!(await verifyMaintenancePassword(fields[0][1], secret))) {
    return htmlResponse(401, true);
  }

  const token = await bypassToken(secret);

  const response = NextResponse.redirect(new URL("/login", request.url), 303);
  response.cookies.set(BYPASS_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAINTENANCE_SESSION_TTL_SECONDS,
    priority: "high",
  });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
