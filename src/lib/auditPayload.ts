const SENSITIVE_KEY = /token|secret|password|authorization|api[_-]?key/i;

// Store only short, flat values and omit credential-like keys.
export const sanitizeAuditPayload = (payload: Record<string, unknown> = {}) => {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (SENSITIVE_KEY.test(key)) continue;
    if (typeof value === "string") clean[key] = value.slice(0, 200);
    else if (typeof value === "number" || typeof value === "boolean" || value === null) clean[key] = value;
  }
  return clean;
};
