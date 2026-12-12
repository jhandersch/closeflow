const globalState = globalThis;
globalState.__maintenanceRateLimits ??= new Map();

export function createClient() {
  return {
    rpc: async (_name, args) => {
      if (globalState.__maintenanceRateLimitError) {
        return { data: null, error: new Error("mock database unavailable") };
      }
      const current = globalState.__maintenanceRateLimits.get(args.p_key);
      const now = Date.now();
      const entry = !current || current.resetAt <= now
        ? { count: 0, resetAt: now + args.p_window_seconds * 1000 }
        : current;
      entry.count += 1;
      globalState.__maintenanceRateLimits.set(args.p_key, entry);
      return {
        data: [{
          is_allowed: entry.count <= args.p_limit,
          remaining_count: Math.max(0, args.p_limit - entry.count),
          reset_at: new Date(entry.resetAt).toISOString(),
        }],
        error: null,
      };
    },
  };
}
