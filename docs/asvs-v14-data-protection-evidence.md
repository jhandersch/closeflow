# ASVS V14 — Data Protection Evidence

**Review date:** 2026-12-10  
**Scope:** OWASP ASVS 5.0.0 cumulative Level 1/2 requirements (9 IDs)  
**Result:** 8 Partial, 1 Open. No conformity is claimed.

## Requirement assessment

| ID | Project controls | Status | Evidence and remaining work |
|---|---|---|---|
| V14.1.1 | 02.11; 03.01; 09.01 | Partial | [`privacy-operations-draft.md`](./privacy-operations-draft.md) and [`sensitive-data-encryption-evidence.md`](./sensitive-data-encryption-evidence.md) identify several data stores and classes. The processing inventory, responsible roles, lawful purposes, retention and protection levels are still unapproved/incomplete. |
| V14.1.2 | 02.01; 02.11; 02.16; 09.10 | Partial | Supabase-managed at-rest encryption, AES-256-GCM for OAuth credentials, TLS, restricted table grants and a tested 12-month audit-log purge are documented. CRM field-level rules, full retention/deletion coverage, provider copies, legal holds, backup expiry and key recovery remain unapproved or untested. |
| V14.2.1 | 03.11; 03.13; 03.18 | Open | The callback route still reads Supabase `code` and `token_hash` from the URL query string (`src/app/auth/callback/route.ts`) before exchanging/verifying them. These short-lived, single-use credentials still enter the initial request URL. Callback success, error and recovery redirects set `Cache-Control: no-store` and `Referrer-Policy: no-referrer`, enforced both in the shared redirect helper and a path-specific Next.js header rule. A local no-credential HTTP error-path smoke returned 307 with both headers; the contract covers all callback redirect paths. This reduces caching and subsequent referrer exposure, but does not remove credentials from the incoming request URL or prove edge/provider access-log handling. A design that avoids sensitive query parameters, or a formally reviewed protocol exception with edge/provider log evidence, is still missing. The corresponding 182-control item 03.13 remains **Open**. |
| V14.2.2 | 03.11; 04.10 | Partial | API responses are configured `private, no-store`; the API-surface contract asserts that all discovered API routes carry that policy (3/3 passed). This does not establish no-store behavior for every authenticated page, redirect, error response, browser cache and provider/CDN layer. |
| V14.2.3 | 09.01; 09.03 | Partial | CRM/lead context is sent to Azure OpenAI for product features, and integrations/authentication use Supabase, Google, Microsoft, Resend, Stripe and hCaptcha. The privacy operations draft identifies these flows but has not finalized each provider's role, data minimization, region/transfer, retention or lawful basis. |
| V14.2.4 | 02.01; 02.11; 02.16; 09.10 | Partial | Existing encryption, access controls, safe logging and audit retention cover selected classes. They do not yet map every data class to an approved protection level and verify encryption, integrity, logs, retention, privacy controls and deletion against that matrix. |
| V14.3.1 | 03.18; 04.10 | Partial | Supabase sign-out and recovery flows revoke sessions in selected paths. Browser local storage still retains an active workspace UUID, per-user notification identifiers, preferences and cookie-notice acknowledgement; there is no complete browser DOM/storage clearing test on every logout, expiry, revocation and offline failure path. |
| V14.3.2 | 03.11; 04.10 | Partial | API responses are explicitly excluded from shared/browser caches and use a restrictive API CSP. Contracts passed 3/3. Production CDN and authenticated page/error/redirect responses are not comprehensively verified. |
| V14.3.3 | 03.18; 09.03 | Partial | Static review found browser local storage keys for theme/language, active workspace UUID, notification IDs/levels and cookie-notice acknowledgement; no CRM row contents or password were found in these application writes. Supabase session tokens are stored in cookies and are the ASVS exception. A full browser storage, service-worker/cache and logged-in/logout dynamic review remains outstanding. |

## Tests and observations

- `node --test-isolation=none tests/privacy-operations-contract.test.mjs`: **11/11 passed**. It preserves the Open status while query credentials remain and asserts no-store/no-referrer on every callback redirect path.
- `npx.cmd tsc --noEmit`: passed. Targeted ESLint returned no errors and two existing `no-explicit-any` warnings in `syncProfile`.
- Local Next.js HTTP smoke (no credential, `/auth/callback` without query): returned **307**, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`; passed. Only the missing-code error redirect was exercised over HTTP; the success/recovery paths are covered by the shared-helper contract, not live Auth credentials.
- Production/edge/provider access-log evidence remains outstanding; no production request with a real token or code was made.
- `tests/log-redaction.test.mjs`: 4/4 passed; errors, bearer/JWT tokens, query secrets, emails, provider/database errors and external URLs are redacted or omitted in tested log paths.
- `tests/audit-log-retention.test.mjs`: 6/6 passed; bounded purge, cutoff, service-role-only execution and schedule are covered. Read-only Production evidence recorded separately in [`data-retention-evidence.md`](./data-retention-evidence.md).
- `tests/api-auth-surface-contract.test.mjs`: 3/3 passed, including API no-store and CSP requirements.
- `tests/auth-session-security.test.mjs`: 4/4 passed for selected recovery/password-change/logout paths.
- Browser-only storage behavior, a real unauthenticated/authenticated cache probe and query-secret exposure in provider/edge logs were not tested in this run. The new contract is a regression guard for the known query-secret finding, not a remediation or live log test.

## Required follow-up

1. Approve an inventory of sensitive data, purpose, protection level, user groups, controller/processor role and required controls for each flow.
2. Resolve V14.2.1: assess the Supabase OTP/OAuth callback query credentials, verify edge/provider access-log and referrer behavior, and select an available alternative flow. Formally approve and evidence any unavoidable protocol deviation. The callback response headers are defense in depth and do not close this item.
3. Complete provider-by-provider data-minimization, residency, retention, transfer and deletion evidence for CRM context, authentication, payment, messaging, AI and telemetry flows.
4. Define and test browser storage removal after sign-out, session expiry, provider revocation, account deletion and offline conditions; keep only documented non-sensitive preferences/identifiers.
5. Capture production `Cache-Control`/`Set-Cookie`/redirect headers for pages, API routes, errors and callback endpoints, including CDN behavior.
6. Exercise a complete data-subject export/deletion and restore scenario across DB, Auth, Storage, logs, backups and provider copies using synthetic accounts.

V14.2.1 is an explicit release blocker until its sensitive query-credential handling is remediated or a reviewed exception is approved. Other V14 requirements remain Partial.

Source: [OWASP ASVS 5.0.0 release V14](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json).
