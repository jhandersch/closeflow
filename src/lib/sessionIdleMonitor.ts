type IdleMonitorOptions = {
  timeoutMs: number;
  now: () => number;
  schedule: (delayMs: number, callback: () => void) => () => void;
  onTimeout: () => void;
};

export function createSessionIdleMonitor({ timeoutMs, now, schedule, onTimeout }: IdleMonitorOptions) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("Invalid idle timeout");
  let lastActivityAt = now();
  let stopped = false;
  let cancelTimer: (() => void) | null = null;

  const check = () => {
    if (stopped) return;
    const remaining = timeoutMs - (now() - lastActivityAt);
    if (remaining <= 0) {
      stopped = true;
      cancelTimer?.();
      cancelTimer = null;
      onTimeout();
      return;
    }
    cancelTimer?.();
    cancelTimer = schedule(remaining, check);
  };

  const activity = () => {
    if (stopped) return;
    // A resumed tab must expire before a new interaction can extend the deadline.
    if (now() - lastActivityAt >= timeoutMs) {
      check();
      return;
    }
    lastActivityAt = now();
  };

  const dispose = () => {
    stopped = true;
    cancelTimer?.();
    cancelTimer = null;
  };

  check();
  return { activity, check, dispose };
}
