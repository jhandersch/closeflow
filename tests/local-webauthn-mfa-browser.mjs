import { localFixtures } from "./local-fixtures.mjs";
// Local-only passkey-first-factor plus TOTP-MFA test using Chrome's virtual authenticator.
// Requires a local Supabase stack with auth.passkey enabled, a running
// Next.js server at http://localhost:3000, and the LOCAL_SUPABASE_* variables.
// Creates one synthetic .invalid user and deletes it in a finally block.
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const {
  LOCAL_SUPABASE_URL,
  LOCAL_SUPABASE_SERVICE_KEY,
  LOCAL_SUPABASE_PUBLIC_KEY,
  BASE_URL = "http://localhost:3000",
  CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
} = process.env;

if (
  !LOCAL_SUPABASE_URL ||
  !LOCAL_SUPABASE_SERVICE_KEY ||
  !LOCAL_SUPABASE_PUBLIC_KEY
) {
  throw new Error("Missing local Supabase test configuration.");
}

const isLoopback = (hostname) =>
  new Set(["127.0.0.1", "localhost", "::1"]).has(hostname);
const supabaseUrl = new URL(LOCAL_SUPABASE_URL);
const appUrl = new URL(BASE_URL);
if (!isLoopback(supabaseUrl.hostname) || appUrl.origin !== "http://localhost:3000") {
  throw new Error("Refusing to run outside the local localhost test setup.");
}

const authOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    experimental: { passkey: true },
  },
};
const admin = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_KEY, authOptions);
const fixtureId = randomUUID();
const email = `closeflow-local-webauthn-${fixtureId}@example.invalid`;
const password = `Cf_${randomUUID()}_R8!`;
let userId;
let workspaceId;
let chrome;
let profileDir;
let cdp;
let stage = "test setup";

const failWithCode = (error) => {
  const details = [
    error?.code ? `code=${error.code}` : null,
    error?.name ? `name=${error.name}` : null,
    Number.isInteger(error?.status) ? `status=${error.status}` : null,
  ].filter(Boolean);
  throw new Error(
    `Local WebAuthn integration failed (${details.join(",") || "unknown_error"}).`
  );
};

const totpCode = (base32Secret) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const character of base32Secret.replace(/=+$/, "").toUpperCase()) {
    const value = alphabet.indexOf(character);
    if (value < 0) throw new Error("Supabase returned an invalid TOTP secret.");
    bits += value.toString(2).padStart(5, "0");
  }
  const key = Buffer.from(
    bits.match(/.{8}/g).map((chunk) => Number.parseInt(chunk, 2))
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const value =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(value % 1_000_000).padStart(6, "0");
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connectCdp(wsUrl) {
  const socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  const events = [];
  socket.addEventListener("message", (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!message.id || !pending.has(message.id)) {
      if (message.method) events.push(message);
      return;
    }
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message || "CDP error"));
    else resolve(message.result || {});
  });

  return {
    send(method, params = {}, sessionId) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
    },
    close() {
      socket.close();
    },
    events,
  };
}

async function waitFor(predicate, message, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await sleep(250);
  }
  throw new Error(message);
}

async function evaluate(expression, sessionId) {
  const result = await cdp.send(
    "Runtime.evaluate",
    { expression, awaitPromise: true, returnByValue: true },
    sessionId
  );
  if (result.exceptionDetails) {
    throw new Error(`Browser evaluation failed (${result.exceptionDetails.text || "exception"}).`);
  }
  return result.result?.value;
}

async function clickButtonByText(sessionId, text) {
  const rect = await evaluate(
    `(() => { const button = [...document.querySelectorAll('button')].filter((item) => item.textContent.trim() === ${JSON.stringify(text)}).at(-1); if (!button || button.disabled) return null; button.scrollIntoView({ block: 'center' }); const bounds = button.getBoundingClientRect(); return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }; })()`,
    sessionId
  );
  if (!rect) return false;
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: rect.x,
    y: rect.y,
  }, sessionId);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: rect.x,
    y: rect.y,
    button: "left",
    clickCount: 1,
  }, sessionId);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: rect.x,
    y: rect.y,
    button: "left",
    clickCount: 1,
  }, sessionId);
  return true;
}

async function setSessionCookie(sessionId, session) {
  const encoded = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const chunkSize = 3_000;
  for (const name of [
    "sb-127-auth-token",
    ...Array.from({ length: 5 }, (_, index) => `sb-127-auth-token.${index}`),
  ]) {
    await cdp.send(
      "Network.deleteCookies",
      { name, url: BASE_URL },
      sessionId
    );
  }
  const chunks =
    encoded.length <= chunkSize
      ? [{ name: "sb-127-auth-token", value: encoded }]
      : Array.from({ length: Math.ceil(encoded.length / chunkSize) }, (_, index) => ({
          name: `sb-127-auth-token.${index}`,
          value: encoded.slice(index * chunkSize, (index + 1) * chunkSize),
        }));

  for (const chunk of chunks) {
    const result = await cdp.send(
      "Network.setCookie",
      {
        ...chunk,
        url: BASE_URL,
        sameSite: "Lax",
        httpOnly: false,
      },
      sessionId
    );
    assert.equal(result.success, true, "Could not set local test session cookie");
  }
}

async function clearAuthCookies(sessionId) {
  for (const name of [
    "sb-127-auth-token",
    ...Array.from({ length: 5 }, (_, index) => `sb-127-auth-token.${index}`),
  ]) {
    await cdp.send("Network.deleteCookies", { name, url: BASE_URL }, sessionId);
  }
}

async function injectLocalCaptchaToken(sessionId) {
  const injected = await evaluate(
    `(() => {
      const container = document.querySelector('[aria-label="CAPTCHA verification"]');
      if (!container) return 'captcha-container-missing';
      const fiberKey = Object.keys(container).find((key) => key.startsWith('__reactFiber$'));
      let fiber = fiberKey ? container[fiberKey] : null;
      while (fiber) {
        const callback = fiber.memoizedProps?.onToken;
        if (typeof callback === 'function') {
          callback('local-only-synthetic-captcha-token');
          return 'injected';
        }
        fiber = fiber.return;
      }
      return 'captcha-callback-missing';
    })()`,
    sessionId
  );
  assert.equal(injected, "injected", "Could not inject the local-only CAPTCHA test token");
}

async function fillInput(sessionId, selector, value) {
  const filled = await evaluate(
    `(() => {
      const input = document.querySelector(${JSON.stringify(selector)});
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return input.value === ${JSON.stringify(value)};
    })()`,
    sessionId
  );
  assert.equal(filled, true, `Could not fill local login input ${selector}`);
}

async function startBrowser() {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "closeflow-webauthn-"));
  const resolvedTemp = path.resolve(tempRoot);
  const resolvedOsTemp = path.resolve(os.tmpdir());
  if (
    !resolvedTemp.startsWith(`${resolvedOsTemp}${path.sep}`) ||
    !path.basename(resolvedTemp).startsWith("closeflow-webauthn-")
  ) {
    throw new Error("Refusing to use an unexpected temporary browser profile path.");
  }
  profileDir = resolvedTemp;

  chrome = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--no-first-run",
      "--no-default-browser-check",
      "--no-proxy-server",
      "--remote-debugging-port=0",
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ],
    { stdio: "ignore", windowsHide: true }
  );

  const activePortPath = path.join(profileDir, "DevToolsActivePort");
  let activePort;
  await waitFor(async () => {
    try {
      activePort = (await readFile(activePortPath, "utf8")).split(/\r?\n/)[0];
      return /^\d+$/.test(activePort);
    } catch {
      return false;
    }
  }, "Chrome did not start its local DevTools endpoint.");

  const versionResponse = await fetch(`http://127.0.0.1:${activePort}/json/version`);
  assert.equal(versionResponse.ok, true, "Chrome DevTools endpoint is unavailable");
  const version = await versionResponse.json();
  cdp = await connectCdp(version.webSocketDebuggerUrl);

  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);
  await cdp.send("Network.enable", {}, sessionId);
  await cdp.send(
    "Page.addScriptToEvaluateOnNewDocument",
    {
      source: `(() => { const create = navigator.credentials.create.bind(navigator.credentials); const get = navigator.credentials.get.bind(navigator.credentials); window.__webauthnDebug = { createCalls: 0, getCalls: 0, errorName: null, rpId: null, getRpId: null, userVerification: null, residentKey: null, authenticatorAttachment: null }; navigator.credentials.create = function(options) { window.__webauthnDebug.createCalls += 1; const publicKey = options?.publicKey; window.__webauthnDebug.rpId = publicKey?.rp?.id || null; window.__webauthnDebug.userVerification = publicKey?.authenticatorSelection?.userVerification || null; window.__webauthnDebug.residentKey = publicKey?.authenticatorSelection?.residentKey || null; window.__webauthnDebug.authenticatorAttachment = publicKey?.authenticatorSelection?.authenticatorAttachment || null; return create(options).catch((error) => { window.__webauthnDebug.errorName = error.name || 'UnknownError'; throw error; }); }; navigator.credentials.get = function(options) { window.__webauthnDebug.getCalls += 1; window.__webauthnDebug.getRpId = options?.publicKey?.rpId || null; return get(options).catch((error) => { window.__webauthnDebug.errorName = error.name || 'UnknownError'; throw error; }); }; })();`,
    },
    sessionId
  );
  await cdp.send("WebAuthn.enable", { enableUI: false }, sessionId);
  const authenticator = await cdp.send(
    "WebAuthn.addVirtualAuthenticator",
    {
      options: {
        protocol: "ctap2",
        transport: "usb",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    },
    sessionId
  );
  await cdp.send(
    "WebAuthn.setAutomaticPresenceSimulation",
    { authenticatorId: authenticator.authenticatorId, enabled: true },
    sessionId
  );
  await cdp.send(
    "WebAuthn.setUserVerified",
    { authenticatorId: authenticator.authenticatorId, isUserVerified: true },
    sessionId
  );
  return { sessionId, authenticatorId: authenticator.authenticatorId };
}

async function main() {
  stage = "create synthetic local user";
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { onboarding_completed: true },
  });
  if (createError || !created.user) failWithCode(createError);
  userId = created.user.id;

  stage = "create synthetic privileged workspace";
  const { data: workspace, error: workspaceError } = await localFixtures.from("workspaces")
    .insert({ name: `LOCAL-PASSKEY-${fixtureId}`, owner_id: userId, plan: "free" })
    .select("id")
    .single();
  if (workspaceError || !workspace) failWithCode(workspaceError);
  workspaceId = workspace.id;
  const { error: memberError } = await localFixtures.from("workspace_members").insert({
    workspace_id: workspaceId,
    user_id: userId,
    role: "owner",
  });
  if (memberError) failWithCode(memberError);

  stage = "establish local TOTP fallback";
  const userClient = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_PUBLIC_KEY, authOptions);
  const { error: signInError } = await userClient.auth.signInWithPassword({ email, password });
  if (signInError) failWithCode(signInError);

  const { data: totp, error: enrollTotpError } = await userClient.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Local passkey TOTP fallback",
  });
  if (enrollTotpError || !totp?.totp?.secret) failWithCode(enrollTotpError);

  const { error: totpVerifyError } = await userClient.auth.mfa.challengeAndVerify({
    factorId: totp.id,
    code: totpCode(totp.totp.secret),
  });
  if (totpVerifyError) failWithCode(totpVerifyError);

  const { data: aal2 } = await userClient.auth.mfa.getAuthenticatorAssuranceLevel();
  assert.equal(aal2?.currentLevel, "aal2", "TOTP fallback did not reach AAL2");
  const { data: aal2Session } = await userClient.auth.getSession();
  assert.ok(aal2Session.session, "Missing AAL2 session for factor enrollment");

  stage = "start isolated Chrome virtual authenticator";
  const browser = await startBrowser();
  await setSessionCookie(browser.sessionId, aal2Session.session);
  await cdp.send("Page.navigate", { url: `${BASE_URL}/settings#security` }, browser.sessionId);

  stage = "load WebAuthn settings";
  await waitFor(
    () => evaluate("Boolean(document.body?.innerText?.includes('Passkey sign-in'))", browser.sessionId),
    "Passkey settings did not appear; local Next.js may not have loaded its feature flag."
  );
  const enrollClicked = await clickButtonByText(browser.sessionId, "Add passkey");
  assert.equal(enrollClicked, true, "Passkey enrollment button was unavailable");

  stage = "complete passkey registration ceremony";
  let registrationError = "";
  try {
    await waitFor(async () => {
      const visibleText = String(
        await evaluate(
          "Array.from(document.querySelectorAll('[role=\"status\"], [role=\"alert\"]')).map((item) => item.innerText).filter(Boolean).join('\\n')",
          browser.sessionId
        )
      );
      const errorLines = visibleText
        .split("\n")
        .filter((line) => /could not|not available|not enabled|failed|does not match|unsupported/i.test(line));
      if (errorLines.length) {
        registrationError = errorLines.slice(-4).join(" | ");
      }
      return visibleText.includes("Passkey added");
    }, "The browser passkey registration ceremony did not complete successfully.", 15_000);
  } catch {
    const credentials = await cdp.send(
      "WebAuthn.getCredentials",
      { authenticatorId: browser.authenticatorId },
      browser.sessionId
    );
    const webAuthnDebug = await evaluate(
      "window.__webauthnDebug || null",
      browser.sessionId
    );
    const requestStatuses = cdp.events
      .filter(
        (event) =>
          event.method === "Network.responseReceived" &&
          /passkey|webauthn|factor/i.test(event.params.response.url)
      )
      .map((event) => {
        const url = new URL(event.params.response.url);
        const request = cdp.events.find(
          (item) =>
            item.method === "Network.requestWillBeSent" &&
            item.params.requestId === event.params.requestId
        );
        return `${request?.params.request.method || "?"} ${url.pathname}:${event.params.response.status}`;
      });
    const requestErrors = [];
    for (const event of cdp.events.filter(
      (item) =>
        item.method === "Network.responseReceived" &&
        item.params.response.status >= 400 &&
        /\/auth\/v1\/(factors|passkeys)/.test(item.params.response.url)
    )) {
      try {
        const response = await cdp.send(
          "Network.getResponseBody",
          { requestId: event.params.requestId },
          browser.sessionId
        );
        const body = JSON.parse(response.body);
        if (typeof body.code === "string") requestErrors.push(body.code);
        else if (typeof body.error_code === "string") requestErrors.push(body.error_code);
        else if (typeof body.msg === "string") requestErrors.push(body.msg.slice(0, 100));
        else if (typeof body.message === "string") requestErrors.push(body.message.slice(0, 100));
      } catch {
        requestErrors.push("response_body_unavailable");
      }
    }
    const pageDiagnostics = await evaluate(
      "JSON.stringify({ publicKeyCredential: typeof window.PublicKeyCredential, credentialCreate: typeof navigator.credentials?.create, buttons: [...document.querySelectorAll('button')].map((button) => ({ text: button.innerText.trim(), disabled: button.disabled })).filter((button) => /passkey|authenticator/i.test(button.text)), notices: [...document.querySelectorAll('[role=\"status\"], [role=\"alert\"], [data-sonner-toast]')].map((item) => item.innerText).filter(Boolean), relevantText: document.body.innerText.split('\\n').filter((line) => /passkey|authenticator|verify|added|failed|fallback|not available|could not/i.test(line)).slice(-8) })",
      browser.sessionId
    );
    throw new Error(
      `Registration did not complete; virtual credential count=${credentials.credentials?.length || 0}; browser_create_calls=${webAuthnDebug?.createCalls || 0}; browser_error=${webAuthnDebug?.errorName || "none"}; rp_id=${webAuthnDebug?.rpId || "none"}; user_verification=${webAuthnDebug?.userVerification || "none"}; resident_key=${webAuthnDebug?.residentKey || "none"}; authenticator_attachment=${webAuthnDebug?.authenticatorAttachment || "none"}; requests=${requestStatuses.join(",") || "none"}; auth_codes=${requestErrors.join(",") || "none"}; page=${pageDiagnostics}; ${registrationError || "no visible provider error"}`
    );
  }

  const { data: registeredPasskeys, error: passkeyListError } =
    await userClient.auth.passkey.list();
  if (passkeyListError) failWithCode(passkeyListError);
  assert.ok(registeredPasskeys?.length, "Passkey was not registered for the local user");

  stage = "prepare passkey-first-factor login in the browser";
  await clearAuthCookies(browser.sessionId);
  await cdp.send("Page.navigate", { url: `${BASE_URL}/login` }, browser.sessionId);
  await waitFor(
    () => evaluate("Boolean(document.body?.innerText?.includes('Sign in with a passkey'))", browser.sessionId),
    "The local login form did not load."
  );
  await injectLocalCaptchaToken(browser.sessionId);
  await cdp.send(
    "WebAuthn.setAutomaticPresenceSimulation",
    { authenticatorId: browser.authenticatorId, enabled: true },
    browser.sessionId
  );
  await cdp.send(
    "WebAuthn.setUserVerified",
    { authenticatorId: browser.authenticatorId, isUserVerified: true },
    browser.sessionId
  );
  assert.equal(
    await clickButtonByText(browser.sessionId, "Sign in with a passkey"),
    true,
    "Passkey sign-in button was unavailable"
  );
  await waitFor(
    () => evaluate("Boolean(window.__webauthnDebug?.getCalls)", browser.sessionId),
    "The browser did not start a passkey assertion."
  );
  await cdp.send(
    "WebAuthn.setAutomaticPresenceSimulation",
    { authenticatorId: browser.authenticatorId, enabled: true },
    browser.sessionId
  );
  await cdp.send(
    "WebAuthn.setUserVerified",
    { authenticatorId: browser.authenticatorId, isUserVerified: true },
    browser.sessionId
  );
  stage = "require TOTP after passkey first factor";
  try {
    await waitFor(
      () => evaluate("Boolean(document.body?.innerText?.includes('Two-factor code required'))", browser.sessionId),
      "TOTP second-factor challenge did not appear after passkey sign-in.",
      20_000
    );
  } catch {
    const pageState = await evaluate(
      "(() => { const cookies = document.cookie.split('; ').map((item) => item.split('=')); const base = cookies.find(([name]) => name === 'sb-127-auth-token'); const chunks = cookies.filter(([name]) => /^sb-127-auth-token\\.\\d+$/.test(name)).sort(([a],[b]) => Number(a.split('.').at(-1)) - Number(b.split('.').at(-1))); let value = base?.[1] || chunks.map(([,part]) => part).join(''); let aal = 'unavailable'; try { value = decodeURIComponent(value); if (value.startsWith('base64-')) value = atob(value.slice(7).replace(/-/g,'+').replace(/_/g,'/')); const session = JSON.parse(value); aal = JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).aal; } catch {} return { path: location.pathname, aal, body: document.body?.innerText?.slice(-700) || '' }; })()",
      browser.sessionId
    );
    const safeBody = String(pageState?.body || "").replace(
      /closeflow-local-webauthn-[^\s]+@example\.invalid/gi,
      "[synthetic test user]"
    );
    const authRequests = cdp.events
      .filter((event) => event.method === "Network.responseReceived" && /\/auth\/v1\/(token|factors|passkeys)/.test(event.params.response.url))
      .map((event) => `${new URL(event.params.response.url).pathname}:${event.params.response.status}`);
    const webAuthnDebug = await evaluate("window.__webauthnDebug || null", browser.sessionId);
    const passkeyCredentials = await cdp.send(
      "WebAuthn.getCredentials",
      { authenticatorId: browser.authenticatorId },
      browser.sessionId
    );
    const authenticationOptionEvent = [...cdp.events].reverse().find(
      (event) =>
        event.method === "Network.responseReceived" &&
        event.params.response.status === 200 &&
        /\/auth\/v1\/passkeys\/authentication\/options$/.test(event.params.response.url)
    );
    let requestOptionsSummary = "unavailable";
    if (authenticationOptionEvent) {
      try {
        const response = await cdp.send(
          "Network.getResponseBody",
          { requestId: authenticationOptionEvent.params.requestId },
          browser.sessionId
        );
        const payload = JSON.parse(response.body);
        requestOptionsSummary = JSON.stringify({
          rpId: payload.options?.rpId,
          userVerification: payload.options?.userVerification,
          allowCredentialsCount: payload.options?.allowCredentials?.length || 0,
          hasAllowCredentials: Array.isArray(payload.options?.allowCredentials),
          challengePresent: Boolean(payload.options?.challenge),
        });
      } catch {
        requestOptionsSummary = "body-unavailable";
      }
    }
    const loginDiagnostics = await evaluate(
      "JSON.stringify({ alerts: [...document.querySelectorAll('[role=\"alert\"], [data-sonner-toast]')].map((item) => item.innerText).filter(Boolean), relevantText: document.body.innerText.split('\\n').filter((line) => /captcha|passkey|could not sign in|browser does not/i.test(line)).slice(-8), passkeyButton: [...document.querySelectorAll('button')].filter((button) => button.innerText.includes('Sign in with a passkey')).map((button) => ({ disabled: button.disabled, text: button.innerText })) })",
      browser.sessionId
    );
    throw new Error(
      `TOTP challenge did not appear after passkey sign-in; path=${pageState?.path}; cookie_aal=${pageState?.aal}; auth_requests=${authRequests.join(",") || "none"}; browser_get_calls=${webAuthnDebug?.getCalls || 0}; rp_id=${webAuthnDebug?.getRpId || "none"}; browser_error=${webAuthnDebug?.errorName || "none"}; virtual_credentials=${passkeyCredentials.credentials?.length || 0}; auth_options=${requestOptionsSummary}; login=${loginDiagnostics}; ${safeBody}`
    );
  }

  const aal1BillingStatus = await evaluate(
    `(async () => { const response = await fetch('/api/billing', { headers: { 'x-closeflow-workspace-id': ${JSON.stringify(workspaceId)} } }); return response.status; })()`,
    browser.sessionId
  );
  assert.equal(aal1BillingStatus, 403, "Passkey-only AAL1 session reached a privileged API");

  await fillInput(browser.sessionId, "input:not([type=password])", totpCode(totp.totp.secret));
  assert.equal(await clickButtonByText(browser.sessionId, "Verify code"), true, "TOTP verification button was unavailable");

  stage = "complete TOTP second-factor login";
  await waitFor(
    () => evaluate("location.pathname === '/dashboard'", browser.sessionId),
    "WebAuthn MFA did not complete the local login."
  );
  const finalAal = await evaluate(
    "(() => { const cookies = document.cookie.split('; ').map((item) => item.split('=')); const base = cookies.find(([name]) => name === 'sb-127-auth-token'); const chunks = cookies.filter(([name]) => /^sb-127-auth-token\\.\\d+$/.test(name)).sort(([a],[b]) => Number(a.split('.').at(-1)) - Number(b.split('.').at(-1))); let value = base?.[1] || chunks.map(([,part]) => part).join(''); if (!value) return null; value = decodeURIComponent(value); if (value.startsWith('base64-')) { value = atob(value.slice(7).replace(/-/g, '+').replace(/_/g, '/')); } const session = JSON.parse(value); const payload = JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return payload.aal; })()",
    browser.sessionId
  );
  assert.equal(finalAal, "aal2", "Passkey plus TOTP login did not produce an AAL2 session");
  const aal2BillingStatus = await evaluate(
    `(async () => { const response = await fetch('/api/billing', { headers: { 'x-closeflow-workspace-id': ${JSON.stringify(workspaceId)} } }); return response.status; })()`,
    browser.sessionId
  );
  assert.equal(aal2BillingStatus, 200, "Passkey plus TOTP AAL2 session could not access the privileged API");

  console.log("PASS local TOTP fallback reaches AAL2");
  console.log("PASS Chrome virtual authenticator registers a passkey first factor");
  console.log("PASS passkey sign-in requires the TOTP second-factor challenge");
  console.log("PASS passkey-only AAL1 is denied and passkey plus TOTP AAL2 reaches a privileged API");
}

try {
  await main();
} catch (error) {
  console.error(
    `Stage: ${stage}. ${error instanceof Error ? error.message : "Local WebAuthn test failed."}`
  );
  process.exitCode = 1;
} finally {
  cdp?.close();
  if (chrome) {
    if (process.platform === "win32" && chrome.pid) {
      const taskkill = spawn("taskkill.exe", ["/PID", String(chrome.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
      await new Promise((resolve) => taskkill.once("close", resolve));
    } else if (!chrome.killed) {
      chrome.kill();
    }
    if (chrome.exitCode === null) {
      await Promise.race([
        new Promise((resolve) => chrome.once("exit", resolve)),
        sleep(5_000),
      ]);
    }
  }
  if (profileDir) {
    const resolved = path.resolve(profileDir);
    const tempRoot = path.resolve(os.tmpdir());
    if (
      resolved.startsWith(`${tempRoot}${path.sep}`) &&
      path.basename(resolved).startsWith("closeflow-webauthn-")
    ) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          await rm(resolved, { recursive: true, force: true });
          break;
        } catch (error) {
          if (attempt === 4) throw error;
          await sleep(500);
        }
      }
    }
  }
  if (workspaceId) {
    const { error } = await localFixtures.from("workspaces").delete().eq("id", workspaceId);
    if (error) {
      console.error(`Synthetic local workspace cleanup failed (${error.code || error.name}).`);
      process.exitCode = 1;
    }
  }
  if (userId) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) {
      console.error(`Synthetic local Auth user cleanup failed (${error.code || error.name}).`);
      process.exitCode = 1;
    }
  }
}
