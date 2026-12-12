const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const MAINTENANCE_ACCESS_ORIGINS = new Set([
  "https://closeflowapp.de",
  "https://www.closeflowapp.de",
]);
const MAINTENANCE_ACCESS_HOSTS = new Set(["closeflowapp.de", "www.closeflowapp.de"]);

// Server-to-server callers: no browser session cookie, authenticated by signature or bearer secret.
const EXEMPT_PREFIXES = ["/api/stripe/webhook", "/api/cron/"];

type CsrfInput = {
  method: string;
  pathname: string;
  origin: string | null;
  host: string | null;
  secFetchSite: string | null;
  hasAuthorizationHeader: boolean;
};

export type MaintenanceCsrfDiagnostic =
  | "maintenance-origin-missing"
  | "maintenance-origin-invalid"
  | "maintenance-origin-untrusted";

export function getMaintenanceCsrfDiagnostic(input: CsrfInput): MaintenanceCsrfDiagnostic | null {
  if (input.pathname !== "/api/maintenance/access") return null;
  // Browsers serialize an opaque origin as the literal `null`. Some embedded
  // browsers can submit the same-origin maintenance form from an opaque
  // document context. Do not treat arbitrary malformed values as absent.
  if (!input.origin || input.origin === "null") {
    const host = input.host?.toLowerCase().split(":")[0] ?? "";
    const fetchSiteAllowed = input.origin === "null"
      ? input.secFetchSite === "same-origin"
      : input.secFetchSite === "same-origin" || input.secFetchSite === "same-site";
    if (
      MAINTENANCE_ACCESS_HOSTS.has(host) &&
      fetchSiteAllowed
    ) {
      return null;
    }
    return "maintenance-origin-missing";
  }
  try {
    const parsedOrigin = new URL(input.origin);
    if (MAINTENANCE_ACCESS_ORIGINS.has(parsedOrigin.origin)) return null;
    if (
      input.host &&
      parsedOrigin.host === input.host &&
      (parsedOrigin.protocol === "https:" ||
        (parsedOrigin.protocol === "http:" && /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(input.host)))
    ) {
      return null;
    }
    return "maintenance-origin-untrusted";
  } catch {
    return "maintenance-origin-invalid";
  }
}

/*
 * Defense in depth next to SameSite cookies: a browser-initiated write to /api
 * that comes from another site is rejected. Requests with an explicit
 * Authorization header are not ambient (cookie) credentials and pass.
 */
export function isCrossSiteApiWrite(input: CsrfInput) {
  const { method, pathname } = input;
  if (!WRITE_METHODS.has(method.toUpperCase())) return false;
  if (pathname !== "/api" && !pathname.startsWith("/api/")) return false;
  if (EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return false;
  if (input.hasAuthorizationHeader) return false;

  // This form is served on the apex/www aliases. Trust only an exact official
  // Origin here; all other API writes still use the Sec-Fetch-Site check below.
  if (pathname === "/api/maintenance/access") {
    return getMaintenanceCsrfDiagnostic(input) !== null;
  }

  if (input.secFetchSite === "cross-site") return true;

  if (input.origin && input.host) {
    try {
      return new URL(input.origin).host !== input.host;
    } catch {
      return true;
    }
  }
  return false;
}
