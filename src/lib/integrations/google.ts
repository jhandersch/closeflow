export const GOOGLE_SCOPES = {
  gmail: "https://www.googleapis.com/auth/gmail.send",
  calendar: "https://www.googleapis.com/auth/calendar.events",
} as const;

export type GoogleCredentials = {
  refreshToken: string;
  accessToken?: string;
  expiresAt?: number;
  scopes: string[];
  email: string | null;
};

export const getGoogleConfig = () => {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.APP_URL;
  if (!clientId || !clientSecret || !baseUrl) return null;
  return {
    clientId,
    clientSecret,
    redirectUri: `${baseUrl.replace(/\/$/, "")}/api/integrations/google/callback`,
  };
};

type GoogleConfig = NonNullable<ReturnType<typeof getGoogleConfig>>;

export function buildGoogleAuthUrl(config: GoogleConfig, state: string) {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: ["openid", "email", GOOGLE_SCOPES.gmail, GOOGLE_SCOPES.calendar].join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
};

async function requestToken(body: Record<string, string>, fetchImpl: typeof fetch): Promise<TokenResponse> {
  const response = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Google token request failed (${response.status}).`);
  return (await response.json()) as TokenResponse;
}

async function getVerifiedGoogleEmail(accessToken: string | undefined, fetchImpl: typeof fetch) {
  if (!accessToken) return null;
  try {
    const response = await fetchImpl("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const profile = (await response.json()) as { email?: unknown; email_verified?: unknown };
    return profile.email_verified === true && typeof profile.email === "string" ? profile.email : null;
  } catch {
    return null;
  }
};

export async function exchangeGoogleCode(
  config: GoogleConfig,
  code: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GoogleCredentials> {
  const token = await requestToken(
    {
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    },
    fetchImpl,
  );
  if (!token.refresh_token) throw new Error("Google did not return a refresh token.");
  const email = await getVerifiedGoogleEmail(token.access_token, fetchImpl);
  return {
    refreshToken: token.refresh_token,
    accessToken: token.access_token,
    expiresAt: Date.now() + (token.expires_in ?? 3600) * 1000,
    scopes: (token.scope ?? "").split(" ").filter(Boolean),
    email,
  };
}

export async function getGoogleAccessToken(
  credentials: GoogleCredentials,
  config: GoogleConfig,
  fetchImpl: typeof fetch = fetch,
) {
  if (credentials.accessToken && credentials.expiresAt && credentials.expiresAt - 60_000 > Date.now()) {
    return credentials.accessToken;
  }
  const token = await requestToken(
    {
      refresh_token: credentials.refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "refresh_token",
    },
    fetchImpl,
  );
  if (!token.access_token) throw new Error("Google did not return an access token.");
  return token.access_token;
}

export async function revokeGoogleToken(refreshToken: string, fetchImpl: typeof fetch = fetch) {
  try {
    const response = await fetchImpl("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: refreshToken }),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

const stripHeaderBreaks = (value: string) => value.replace(/[\r\n]+/g, " ").trim();

export function buildRawEmail(input: { to: string; subject: string; body: string }) {
  const subject = `=?UTF-8?B?${Buffer.from(stripHeaderBreaks(input.subject)).toString("base64")}?=`;
  const lines = [
    `To: ${stripHeaderBreaks(input.to)}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(input.body).toString("base64"),
  ];
  return Buffer.from(lines.join("\r\n")).toString("base64url");
}

export async function sendGmail(
  accessToken: string,
  input: { to: string; subject: string; body: string },
  fetchImpl: typeof fetch = fetch,
) {
  const response = await fetchImpl("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: buildRawEmail(input) }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Gmail send failed (${response.status}).`);
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  input: { title: string; description?: string | null; startsAt: string; durationMinutes?: number },
  fetchImpl: typeof fetch = fetch,
) {
  const start = new Date(input.startsAt);
  const end = new Date(start.getTime() + (input.durationMinutes ?? 30) * 60_000);
  const response = await fetchImpl("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      summary: input.title,
      description: input.description ?? undefined,
      start: { dateTime: start.toISOString() },
      end: { dateTime: end.toISOString() },
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Google Calendar request failed (${response.status}).`);
  const created = (await response.json()) as { id?: string };
  return created.id ?? null;
}

export type GoogleCalendarItem = {
  googleEventId: string;
  title: string;
  description: string | null;
  scheduledAt: string;
};

type GoogleEventResource = {
  id?: string;
  status?: string;
  summary?: string;
  description?: string;
  start?: { dateTime?: string; date?: string };
};

export function mapGoogleEvent(event: GoogleEventResource): GoogleCalendarItem | null {
  if (!event.id || event.status === "cancelled") return null;
  const startValue = event.start?.dateTime ?? (event.start?.date ? `${event.start.date}T12:00:00Z` : null);
  if (!startValue) return null;
  const scheduledAt = new Date(startValue);
  if (Number.isNaN(scheduledAt.getTime())) return null;
  return {
    googleEventId: event.id,
    title: (event.summary ?? "").trim().slice(0, 200) || "(ohne Titel)",
    description: event.description?.trim().slice(0, 2000) || null,
    scheduledAt: scheduledAt.toISOString(),
  };
}

export async function listGoogleCalendarEvents(
  accessToken: string,
  range: { from: Date; to: Date },
  fetchImpl: typeof fetch = fetch,
  maxEvents = 500,
) {
  const items: GoogleCalendarItem[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      timeMin: range.from.toISOString(),
      timeMax: range.to.toISOString(),
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "250",
      ...(pageToken ? { pageToken } : {}),
    });
    const response = await fetchImpl(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
      { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) },
    );
    if (!response.ok) throw new Error(`Google Calendar list failed (${response.status}).`);
    const page = (await response.json()) as { items?: GoogleEventResource[]; nextPageToken?: string };
    for (const event of page.items ?? []) {
      const item = mapGoogleEvent(event);
      if (item) items.push(item);
    }
    pageToken = page.nextPageToken;
  } while (pageToken && items.length < maxEvents);
  return items.slice(0, maxEvents);
}
