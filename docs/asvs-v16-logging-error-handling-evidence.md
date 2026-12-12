# ASVS V16 — Security Logging and Error Handling Evidence

**Review date:** 2026-12-10  
**Scope:** OWASP ASVS 5.0.0 cumulative Level 1/2 requirements (16 IDs)  
**Result:** 14 Partial, 2 Open. This repository/provider review is not an ASVS certification or independent audit.

## Requirement assessment

| ID | Project controls | Status | Evidence and remaining work |
|---|---|---|---|
| V16.1.1 | 07.01; 07.02; 07.12; 07.14 | Partial | `security-control-register.md` inventories application audit logs, Supabase/Vercel provider logs, access and selected retention. Vercel has no Log Drain; `security_events` is not yet in Production. Complete per-layer formats, owners, use, access and retention inventory remains outstanding. |
| V16.2.1 | 07.02; 07.05; 07.06; 07.10 | Partial | Audit events use typed event names, actor IDs and bounded/minimal metadata; selected role/admin routes are contract-tested. The metadata is not standardized across every log source and route. |
| V16.2.2 | 07.12; 07.14 | Partial | Production Postgres reported `TimeZone=UTC`; application audit timestamps use database timestamps. This does not verify absolute provider clock drift or NTP synchronization across Vercel, Supabase and external services. |
| V16.2.3 | 07.01; 07.10; 07.13 | Partial | Source review identified app audit/error rows and framework/provider log sinks; dynamic console output is routed through `safeLog`. A complete runtime sink inventory and provider-log verification are missing. |
| V16.2.4 | 07.01; 07.02; 07.10 | Partial | App audit/error records are structured database rows and selected UI/API read paths are tested. No production log processor/correlation workflow is configured or verified. |
| V16.2.5 | 07.13; 02.08 | Partial | `logRedaction.ts` redacts credentials, tokens and email addresses, bounds strings, rejects arbitrary objects and now encodes CR/LF and other control characters. Redaction tests: 5/5; console-boundary tests: 3/3. Provider/browser/framework sinks still require review. |
| V16.3.1 | 07.03; 07.04 | Partial | Successful app login/logout events are allowlisted and tested; Supabase Auth logs are the documented source for failed attempts. Production security-event table is not deployed, and full success/failure/factor coverage plus alert delivery is not verified. |
| V16.3.2 | 07.03; 07.04; 02.03 | Open | No complete, verified event path logs every failed authorization attempt across app/API/database controls. The available route and RLS tests establish selected denials, not durable event capture and alerting. |
| V16.3.3 | 07.07; 04.03; 07.11 | Partial | Shared rate-limit threshold events and selected aggregate alerts exist in branch code. The event migration is not deployed to Production, and validation, business-rule and anti-automation bypass attempts are not exhaustively logged. |
| V16.3.4 | 07.10; 07.11; 02.02 | Partial | Error-monitoring and alerting code exists; selected API/provider failures are redacted and tested. Provider TLS/control failures, log-delivery failure coverage, live alert delivery and complete exception capture remain unverified. |
| V16.4.1 | 07.13; 03.05 | Partial | The sanitizer encodes C0/C1 controls and Unicode line/paragraph separators; the regression test exercises CR, LF, tab, NUL and U+2028 as literal `\uXXXX` sequences. This covers the application logging boundary only, not every provider or framework logger. |
| V16.4.2 | 07.02; 07.06; 07.14 | Partial | Branch migrations define restricted audit-table grants and a service-role retention path; admin reads are audited and withheld on audit-write failure. The privilege migration is not on Production, and external immutability/WORM plus provider access controls are not proven. |
| V16.4.3 | 07.01; 07.11 | Open | The Vercel project has no Log Drain or separate, independently controlled analysis/alerting sink. Supabase/Vercel provider logs alone do not establish secure transfer to a separate system; no target endpoint is configured. |
| V16.5.1 | 07.10; 03.15 | Partial | Selected error contracts return generic client messages and prevent raw email/provider exception details from reaching callers or runtime logs. This has not been exhaustively verified across all routes, server components and production responses. |
| V16.5.2 | 07.10; 07.11; 04.03 | Partial | Selected rate-limit, monitoring and alert-delivery failures fail visibly or safely; several provider-dependent features have bounded error paths. A complete external-dependency failure matrix, retry/circuit-breaker policy and live outage exercise are missing. |
| V16.5.3 | 03.15; 02.08; 07.06 | Partial | Selected validation, privileged admin audit and write-route contracts establish fail-closed behavior on important paths. Exceptions and validation failures have not been systematically fault-injected across every transaction and side effect. |

## Tests and code change

The focused V16 checks passed **34/34 test cases** across audit-log sanitization/access, admin and role audit coverage, auth session-event handling, alerting, monitoring/error contracts, generic error responses, audit presentation, bounded retention, cron security, log redaction and the console boundary. `tsc --noEmit`, targeted ESLint and `git diff --check` also passed.

`redactLogText` now encodes C0/C1 controls, Unicode line/paragraph separators and tabs as visible `\uXXXX` sequences after secret/PII redaction and before truncation. This prevents untrusted multiline values from forging separate runtime log records. The test injects CRLF, a Unicode line separator, tab and NUL and confirms no raw line separator remains.

These are focused contracts and code checks. They do not prove complete production logger coverage, provider-level access/retention, authorization-denial event completeness, log forwarding, NTP drift, or every route's generic/fail-closed behavior. No Production database, provider setting, or deployment was changed in this review.

## Required follow-up

1. Select and configure an independently controlled log analysis destination; document filtering, access, retention, alert ownership and delivery failure handling before enabling a provider drain.
2. Deploy and verify the pending `security_events`/audit migrations in an approved environment, then test successful and failed authentication, authorization, security-control bypass and alert delivery with synthetic accounts.
3. Inventory every app/framework/provider log sink and verify structured fields, UTC timestamps, secret/PII policy, reader permissions and retention against that inventory.
4. Add end-to-end log-injection, redaction, generic-error and dependency-failure tests to an isolated local/staging deployment; include provider log/clock evidence and alert receipts.

Source: [OWASP ASVS 5.0.0 release V16](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json).
