const REDACTED = "[REDACTED]";

const SENSITIVE_KEY = /(?:password|passwd|secret|token|authorization|cookie|api[_-]?key|email|e-mail)/i;
const SENSITIVE_ASSIGNMENT = /\b(password|passwd|passphrase|secret|token|access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|client[_-]?secret|authorization|cookie)\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi;
const SENSITIVE_QUERY_PARAMETER = /([?&](?:password|secret|token|access_token|refresh_token|id_token|api_key|key|code)=)[^&#\s]*/gi;
const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi;
const BASIC = /\bBasic\s+[A-Za-z0-9+/=]+/gi;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

export function redactLogText(value: unknown, maxLength = 2000): string {
  if (typeof value !== "string") return "";
  return value.trim()
    .replace(BEARER, `Bearer ${REDACTED}`)
    .replace(BASIC, `Basic ${REDACTED}`)
    .replace(JWT, REDACTED)
    .replace(SENSITIVE_ASSIGNMENT, `$1$2${REDACTED}`)
    .replace(SENSITIVE_QUERY_PARAMETER, `$1${REDACTED}`)
    .replace(EMAIL, "[REDACTED_EMAIL]")
    .slice(0, Math.max(0, maxLength));
}

export function sanitizeErrorPath(value: unknown): string {
  const path = redactLogText(value, 500);
  if (!path.startsWith("/") || path.startsWith("//")) return "";
  return path.split(/[?#]/, 1)[0].slice(0, 300);
}

export function sanitizeLogDetails(details: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  if (!details || typeof details !== "object" || Array.isArray(details)) return sanitized;

  for (const [key, value] of Object.entries(details).slice(0, 30)) {
    if (SENSITIVE_KEY.test(key)) continue;
    if (typeof value === "string") sanitized[key.slice(0, 80)] = redactLogText(value, 500);
    else if (typeof value === "number" && Number.isFinite(value)) sanitized[key.slice(0, 80)] = value;
    else if (typeof value === "boolean" || value === null) sanitized[key.slice(0, 80)] = value;
  }
  return sanitized;
}
