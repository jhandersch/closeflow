export type SessionActivityResult = "active" | "expired" | "unavailable";

type ReporterOptions = {
  now: () => number;
  intervalMs: number;
  send: () => Promise<SessionActivityResult>;
};

// Throttle interaction reports. Only the server determines the expiry time.
export function createSessionActivityReporter({ now, intervalMs, send }: ReporterOptions) {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) throw new Error("Invalid activity interval");
  let lastSuccess = Number.NEGATIVE_INFINITY;
  let lastFailure = Number.NEGATIVE_INFINITY;
  let expired = false;
  let pending: Promise<SessionActivityResult> | null = null;

  const report = (): Promise<SessionActivityResult> => {
    if (expired) return Promise.resolve("expired");
    if (pending) return pending;
    const time = now();
    if (time >= lastSuccess && time - lastSuccess < intervalMs) return Promise.resolve("active");
    if (time >= lastFailure && time - lastFailure < 5000) return Promise.resolve("unavailable");
    pending = Promise.resolve().then(send).catch((): SessionActivityResult => "unavailable")
      .then(result => {
        if (result === "active") { lastSuccess = now(); lastFailure = Number.NEGATIVE_INFINITY; }
        if (result === "unavailable") lastFailure = now();
        if (result === "expired") expired = true;
        return result;
      }).finally(() => { pending = null; });
    return pending;
  };

  return { report };
}
