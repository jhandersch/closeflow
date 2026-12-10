# ASVS V15 — Secure Coding and Architecture Evidence

**Review date:** 2026-12-10  
**Scope:** OWASP ASVS 5.0.0 cumulative Level 1/2 requirements (13 IDs)  
**Result:** 13 Partial. Evidence here does not claim ASVS conformity or replace independent review.

## Requirement assessment

| ID | Project controls | Status | Evidence and remaining work |
|---|---|---|---|
| V15.1.1 | 06.18; 03.01 | Partial | `security-policy.md` defines seven-day review of dependency PRs and a seven-day target for critical/high production findings, plus monthly/quarterly reviews. A severity-based remediation SLA for medium/low findings, transitive/runtime coverage, owner assignment and overdue exception process are not fully verified. |
| V15.1.2 | 06.12; 06.18; 03.01 | Partial | CI generates CycloneDX full-build and production-runtime SBOMs; `package-lock.json`, npm audit, license checks, weekly Dependabot and Snyk checks are present. A current reviewed SBOM artifact, complete non-npm/provider component inventory, maintainer/trust evaluation and final-release archive still need operational evidence. |
| V15.1.3 | 04.03; 04.04; 03.01 | Partial | Request/body/file limits, per-user rate limits, AI quotas and asynchronous cron work mitigate selected expensive paths. The architecture/risk documentation does not enumerate every CPU-/memory-/network-expensive function with consumer timeouts, concurrency budgets, queueing and failure/retry behavior. |
| V15.2.1 | 06.18; 03.01 | Partial | CI runs high-severity production `npm audit`, Snyk PR checks and weekly Dependabot. The current lockfile's complete accepted findings/age/SLA status and every direct/transitive/runtime component are not established by this repository-only review. |
| V15.2.2 | 04.03; 04.04; 04.09; 03.01 | Partial | Static guards and tests cover request sizes, selected per-user limits, abuse-sensitive writes, AI costs, file sizes and bounded audit purges. Exhaustive resource-consumption coverage, load/concurrency tests across all routes, shared-provider limits and failure under exhausted capacity remain incomplete. |
| V15.2.3 | 06.14; 03.01 | Partial | CI performs a production Next build, TypeScript checks, source-archive reproducibility and a passive ZAP scan against the production-mode local server. No full deployed artifact inventory or live confirmation of absence of sample/test/debug functionality is available. |
| V15.3.1 | 02.03; 02.08; 03.15 | Partial | Route schemas, role guards and selected field-level validations exist. A complete response-field allowlist against each role/operation and a review of broad database selects/serialized objects across all route handlers is not complete. |
| V15.3.2 | 03.04; 03.01 | Partial | Reviewed outbound calls use configured or fixed provider endpoints; no user-controlled arbitrary server-fetch destination was found in the sampled code. Fetch redirects and SDK redirect handling have not been inventoried/tested at every external-call sink. |
| V15.3.3 | 02.08; 03.15 | Partial | Request schemas and dedicated write contracts test selected route fields, identifiers, lengths and object payloads. An action-by-action body-to-database field matrix across all create/update/import/admin endpoints has not been completed. |
| V15.3.4 | 04.03; 03.01 | Partial | The app reads forwarded client IP via `getClientIp`; Vercel documents that the forwarded header is set by its edge. No current deployed end-to-end spoofing test established the precise trusted proxy chain and rate-limit identity for all production paths. |
| V15.3.5 | 02.08; 03.01 | Partial | TypeScript `strict` compilation passes and targeted schema tests reject wrong types and malformed values. No complete source audit for coercive equality, loose comparators, unsafe casts or all type-confusion paths has been performed. |
| V15.3.6 | 03.05; 03.01 | Partial | No comprehensive project-wide review/test of prototype-pollution sinks, unsafe recursive object merges, `__proto__`, or pollution-resistant map construction is recorded. Ordinary schema validation mitigates selected inputs but does not establish this control. |
| V15.3.7 | 02.08; 03.13; 03.01 | Partial | Routes use typed `URLSearchParams`, explicit query reads and schema checks in selected endpoints. Duplicate-key behavior and conflicts between URL, body, cookie and header values have not been tested systematically across all API routes. |

## Tests and observations

The following focused tests were run directly on this Windows workspace; all **40/40 passed**:

- Dependency remediation/review policy 3/3; GitHub Actions pinning and CI security policy 12/12.
- Reproducible build/source archive 6/6; release signing workflow policy 3/3.
- Request schemas 1/1; request limits 7/7; calendar/time validation 2/2; critical field validation 1/1.
- Write-route field validation 1/1; remaining write-route validation 1/1; abuse limits 1/1; safe redirect 2/2.
- TypeScript `tsc --noEmit` succeeded.

The tests cover selected examples and regression contracts. They do not prove complete endpoint field minimization, all external redirect behavior, all forms of parameter pollution/prototype pollution, production proxy-chain behavior, or a full resource-exhaustion/load assessment.

A bounded text scan of tracked application TypeScript/TSX found zero literal `__proto__`, `Object.assign`, `URLSearchParams.getAll()` or `redirect: "manual"` patterns and 114 `fetch` call sites. Most fetch hits are browser requests to same-origin application routes; the count does not classify imported SDK behavior or dynamic URL/redirect semantics. It is not treated as proof that prototype pollution, HTTP parameter pollution or unsafe redirects are absent.

## Required follow-up

1. Define severity-specific update/remediation SLAs and a current component inventory, including provider/runtime components and exceptions past due.
2. Maintain and review a complete CycloneDX SBOM for each release; document direct/transitive package provenance and provider components.
3. Inventory costly endpoints and dependencies, set per-route request/response/time/concurrency/queue budgets, then run isolated load and failure tests.
4. Compare the deployed artifact and exposed route/file surface against an allowlist; remove or block test, sample and debug routes in Production.
5. Build per-route response-field and accepted-write-field matrices; add excess-field and unauthorized-field negative tests by role/tenant.
6. Test external fetch redirect behavior, trusted proxy/IP spoofing, duplicate query/body parameters, prototype-polluting keys, and strict type handling on the production build and approved staging environment.

V15 remains **Partial** until the route-wide and deployed-environment reviews are complete.

Source: [OWASP ASVS 5.0.0 release V15](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json).
