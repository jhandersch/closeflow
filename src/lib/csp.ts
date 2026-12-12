export type CspOptions = {
  nonce: string;
  isDev?: boolean;
  supabaseUrl?: string | null;
};

const originOf = (value?: string | null) => {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

/**
 * Strict script policy: only scripts carrying the per-request nonce (and what
 * they load via 'strict-dynamic') run. Styles keep 'unsafe-inline' because React
 * style attributes cannot carry a nonce; script injection stays blocked.
 */
export function buildCsp({ nonce, isDev = false, supabaseUrl }: CspOptions) {
  const supabaseOrigin = originOf(supabaseUrl);
  const connect = ["'self'"];
  if (supabaseOrigin) {
    connect.push(supabaseOrigin, supabaseOrigin.replace(/^http/, "ws"));
  }
  if (isDev) connect.push("ws:", "http://localhost:*");
  connect.push("https://hcaptcha.com", "https://*.hcaptcha.com");

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://hcaptcha.com https://*.hcaptcha.com${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://hcaptcha.com https://*.hcaptcha.com",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connect.join(" ")}`,
    "frame-src 'self' https://hcaptcha.com https://*.hcaptcha.com",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (!isDev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function generateNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
