const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Server-to-server callers: no browser session cookie, authenticated by signature or bearer secret.
const STRIPE_WEBHOOK_PATH = "/api/stripe/webhook";
const CRON_API_PREFIX = "/api/cron/";

type CsrfInput = {
  method: string;
  pathname: string;
  origin: string | null;
  expectedOrigin: string | null;
  secFetchSite: string | null;
  hasAuthorizationHeader: boolean;
};

/*
 * Defense in depth next to SameSite cookies: a browser-initiated write to /api
 * that comes from another site is rejected. Requests with an explicit
 * Authorization header are not ambient (cookie) credentials and pass.
 */
export function isCrossSiteApiWrite(input: CsrfInput) {
  const { method, pathname } = input;
  if (!WRITE_METHODS.has(method.toUpperCase())) return false;
  if (pathname !== "/api" && !pathname.startsWith("/api/")) return false;
  if (pathname === STRIPE_WEBHOOK_PATH || pathname.startsWith(CRON_API_PREFIX)) return false;
  if (input.hasAuthorizationHeader) return false;

  if (input.secFetchSite === "cross-site") return true;

  if (input.origin) {
    if (!input.expectedOrigin) return true;
    try {
      return new URL(input.origin).origin !== new URL(input.expectedOrigin).origin;
    } catch {
      return true;
    }
  }

  // Cookie-authenticated writes need explicit same-origin browser evidence.
  // Older/non-browser clients can use an explicit Authorization header.
  return input.secFetchSite !== "same-origin";
}
