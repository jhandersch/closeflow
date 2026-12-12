export type AlertSample = { event_type: string; created_at: string };

export type ErrorSpike = {
  total: number;
  threshold: number;
  windowHours: number;
  byType: Record<string, number>;
};

export const DEFAULT_SPIKE_THRESHOLD = 25;
export const CRITICAL_SECURITY_EVENT_TYPES = [
  "mfa.recovery.factor_reset_failed",
  "api.rate_limit.burst_detected",
] as const;

export const parseThreshold = (raw: string | undefined) => {
  const value = Number(raw);
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : DEFAULT_SPIKE_THRESHOLD;
};

// Returns a spike description when error events in the window reach the threshold.
export function detectErrorSpike(
  samples: AlertSample[],
  threshold: number,
  windowHours: number,
): ErrorSpike | null {
  const byType: Record<string, number> = {};
  let total = 0;
  for (const sample of samples) {
    if (!sample.event_type.startsWith("error.")) continue;
    total += 1;
    byType[sample.event_type] = (byType[sample.event_type] || 0) + 1;
  }
  return total >= threshold ? { total, threshold, windowHours, byType } : null;
}

// Count only explicit high-signal event types; never include actor IDs or details.
export function detectCriticalSecurityActivity(samples: AlertSample[]): Record<string, number> {
  const allowed = new Set<string>(CRITICAL_SECURITY_EVENT_TYPES);
  const counts: Record<string, number> = {};
  for (const sample of samples) {
    if (!allowed.has(sample.event_type)) continue;
    counts[sample.event_type] = (counts[sample.event_type] || 0) + 1;
  }
  return counts;
}
