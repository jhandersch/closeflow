import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getClientIp } from "@/lib/rateLimit";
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
const RATE_LIMIT = { limit: 5, windowSeconds: 15 * 60 };

async function readFormBody(request: Request) {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_FORM_BYTES) return null;

  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_FORM_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function checkSharedRateLimit(key: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRole) return { available: false as const };
  try {
    const admin = createClient(url, serviceRole, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin.rpc("check_rate_limit", {
      p_key: key,
      p_limit: RATE_LIMIT.limit,
      p_window_seconds: RATE_LIMIT.windowSeconds,
    });
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row || typeof row.is_allowed !== "boolean") return { available: false as const };
    const resetAt = new Date(row.reset_at).getTime();
    if (!Number.isFinite(resetAt)) return { available: false as const };
    return {
      available: true as const,
      allowed: row.is_allowed,
      resetAt,
    };
  } catch {
    return { available: false as const };
  }
}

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
  const rateLimit = await checkSharedRateLimit(rateLimitKey);
  if (!rateLimit.available) return htmlResponse(503, true, 60);
  if (!rateLimit.allowed) return htmlResponse(429, true, Math.ceil((rateLimit.resetAt - Date.now()) / 1000));

  if (!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return htmlResponse(415, true);
  }

  const body = await readFormBody(request);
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
