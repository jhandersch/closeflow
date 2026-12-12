export const BYPASS_COOKIE = process.env.NODE_ENV === "production"
  ? "__Host-closeflow-maintenance"
  : "closeflow_maintenance_access";
export const MAINTENANCE_SESSION_TTL_SECONDS = 30 * 60;
const MAX_CLOCK_SKEW_SECONDS = 30;
const MIN_SECRET_LENGTH = 24;

export const isMaintenanceEnabled = (value: string | undefined) =>
  ["on", "1", "true", "yes"].includes((value ?? "").trim().toLowerCase());

export const isUsableBypassSecret = (
  secret: string | undefined,
): secret is string =>
  typeof secret === "string" && secret.length >= MIN_SECRET_LENGTH;

/** Only these stay reachable: health monitoring, secret-protected cron and signed Stripe webhooks. */
export const isAllowedDuringMaintenance = (pathname: string) =>
  pathname === "/api/health" ||
  pathname === "/api/stripe/webhook" ||
  pathname === "/api/maintenance/access" ||
  pathname === "/api/cron" ||
  pathname.startsWith("/api/cron/");

const toHex = (value: ArrayBuffer) =>
  Array.from(new Uint8Array(value), (byte) => byte.toString(16).padStart(2, "0")).join("");

async function hmac(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
}

export async function maintenanceRateLimitKey(ip: string, secret: string | undefined) {
  if (!isUsableBypassSecret(secret)) throw new TypeError("A configured maintenance secret is required.");
  return `maintenance:access:${await hmac(secret, `closeflow-maintenance-ip:${ip}`)}`;
}

export function tokensMatch(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

export async function verifyMaintenancePassword(
  password: unknown,
  secret: string | undefined,
) {
  if (!isUsableBypassSecret(secret) || typeof password !== "string" || password.length > 1024) {
    return false;
  }
  const [providedDigest, expectedDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(`closeflow-maintenance-password:${password}`)),
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(`closeflow-maintenance-password:${secret}`)),
  ]);
  return tokensMatch(toHex(providedDigest), toHex(expectedDigest));
}

export async function bypassToken(
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  if (!isUsableBypassSecret(secret) || !Number.isSafeInteger(nowSeconds) || nowSeconds < 0) {
    throw new TypeError("A configured maintenance secret and valid timestamp are required.");
  }
  const expiresAt = nowSeconds + MAINTENANCE_SESSION_TTL_SECONDS;
  const signature = await hmac(secret, `closeflow-maintenance:${expiresAt}`);
  return `${expiresAt}.${signature}`;
}

export async function hasBypass(
  input: { cookie?: string | null },
  secret: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  if (!isUsableBypassSecret(secret) || typeof input.cookie !== "string") return false;
  const match = /^(\d{1,12})\.([0-9a-f]{64})$/.exec(input.cookie);
  if (!match) return false;
  const expiresAt = Number(match[1]);
  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= nowSeconds ||
    expiresAt > nowSeconds + MAINTENANCE_SESSION_TTL_SECONDS + MAX_CLOCK_SKEW_SECONDS
  ) {
    return false;
  }
  const expected = await hmac(secret, `closeflow-maintenance:${expiresAt}`);
  return tokensMatch(match[2], expected);
}

export const MAINTENANCE_API_BODY = {
  error: "CloseFlow is currently under maintenance. Please try again later.",
  maintenance: true,
};

export const ROBOTS_TXT = "User-agent: *\nDisallow: /\n";

export const MAINTENANCE_HEADERS = {
  "Cache-Control": "no-store",
  "Retry-After": "3600",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

export function maintenanceHtml(showAccessError = false) {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>CloseFlow – in Arbeit</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#0b1020;color:#e8ecf5;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:520px;width:100%;text-align:center}
h1{font-size:28px;margin:0 0 12px}
p{line-height:1.6;color:#aab3c7;margin:8px 0}
form{display:flex;flex-direction:column;gap:12px;margin:28px auto 0;max-width:360px;text-align:left}
label{font-size:14px;color:#cbd5e1}
input,button{font:inherit;border-radius:10px;padding:12px 14px}
input{border:1px solid #39445b;background:#111a2e;color:#fff}
button{border:0;background:#7c9cff;color:#071124;font-weight:700;cursor:pointer}
.error{color:#fecaca;margin-top:18px}
.en{font-size:14px;opacity:.8;margin-top:20px}
</style>
</head>
<body>
<main>
<h1>CloseFlow ist in Arbeit</h1>
<p>Wir überarbeiten CloseFlow gerade und sind bald wieder für Sie da. Anmeldung und Registrierung sind in dieser Zeit nicht verfügbar.</p>
${showAccessError ? '<p class="error" role="alert">Der Zugangscode ist ungültig oder der Zugang ist vorübergehend nicht verfügbar.</p>' : ""}
<form method="post" action="/api/maintenance/access">
<label for="maintenance-password">Zugangscode für den Wartungstest</label>
<input id="maintenance-password" name="password" type="password" autocomplete="current-password" minlength="24" maxlength="1024" required>
<button type="submit">Zum Login</button>
</form>
<p class="en">CloseFlow is currently under construction. Sign-in and sign-up are temporarily unavailable. We will be back soon.</p>
</main>
</body>
</html>`;
}
