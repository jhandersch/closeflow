import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendOperatorAlertEmail } from "@/lib/email";
import { detectCriticalSecurityActivity, detectErrorSpike, parseThreshold } from "@/lib/alerting";
import { publicBaseUrl } from "@/lib/emailAlerts";

export const maxDuration = 60;

const WINDOW_HOURS = 24;
const MAX_ROWS = 5000;

const isAuthorized = (request: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") || "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

/*
 * Daily operator alert for error spikes and high-signal security events.
 * The mail contains aggregate event counts only, no user data or messages.
 */
export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const since = new Date(Date.now() - WINDOW_HOURS * 60 * 60 * 1000).toISOString();
  const admin = createAdminClient();
  const [errorsResult, securityResult] = await Promise.all([
    admin.from("audit_logs")
      .select("event_type, created_at")
      .like("event_type", "error.%")
      .gte("created_at", since)
      .limit(MAX_ROWS),
    admin.from("security_events")
      .select("event_type, created_at")
      .in("event_type", ["mfa.recovery.factor_reset_failed", "api.rate_limit.burst_detected"])
      .gte("created_at", since)
      .limit(MAX_ROWS),
  ]);

  if (errorsResult.error || securityResult.error) {
    console.error("Alert cron data load failed.");
    return NextResponse.json({ error: "Load failed" }, { status: 500 });
  }

  const errorSamples = errorsResult.data || [];
  const securityCounts = detectCriticalSecurityActivity(securityResult.data || []);
  const securityTotal = Object.values(securityCounts).reduce((total, count) => total + count, 0);
  const spike = detectErrorSpike(errorSamples, parseThreshold(process.env.CLOSEFLOW_ALERT_ERROR_THRESHOLD), WINDOW_HOURS);
  if (!spike && securityTotal === 0) {
    return NextResponse.json({ ok: true, alert: false, errors: errorSamples.length, securityEvents: 0 });
  }

  const to = process.env.CLOSEFLOW_ALERT_EMAIL;
  if (!to) {
    console.error("Operator alert could not be sent because no recipient is configured.");
    return NextResponse.json({ error: "Alert delivery unavailable" }, { status: 503 });
  }

  try {
    const subjects = [
      ...(spike ? [`${spike.total} errors`] : []),
      ...(securityTotal ? [`${securityTotal} security events`] : []),
    ];
    const lines = [
      ...(spike ? [
        `${spike.total} errors were captured in the last ${spike.windowHours} hours (threshold ${spike.threshold}).`,
        ...Object.entries(spike.byType).map(([type, count]) => `${type}: ${count}`),
      ] : []),
      ...Object.entries(securityCounts).map(([type, count]) => `${type}: ${count} in the last ${WINDOW_HOURS} hours.`),
      `Details: ${publicBaseUrl()}/settings/monitoring`,
    ];
    await sendOperatorAlertEmail({
      to,
      subject: `CloseFlow alert: ${subjects.join("; ")} in the last ${WINDOW_HOURS} hours`,
      lines,
    });
  } catch {
    console.error("Operator alert email delivery failed.");
    return NextResponse.json({ error: "Alert delivery failed" }, { status: 503 });
  }
  return NextResponse.json({ ok: true, alert: true, sent: true, securityEvents: securityTotal });
}
