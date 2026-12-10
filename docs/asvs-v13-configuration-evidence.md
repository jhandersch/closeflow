# ASVS V13 — Configuration Evidence

**Review date:** 2026-12-10  
**Scope:** OWASP ASVS 5.0.0 cumulative Level 1/2 requirements (13 IDs)  
**Result:** 13 Partial. Static/code and repository configuration evidence only; no V13 requirement is claimed Met.

## Requirement assessment

| ID | Project controls | Status | Evidence and remaining work |
|---|---|---|---|
| V13.1.1 | 02.02; 03.01 | Partial | [`security-architecture-inventory.md`](./security-architecture-inventory.md) records system/data-flow boundaries and [`api-route-inventory.md`](./api-route-inventory.md) maps API routes. The inventories do not yet provide an owner-approved, complete destination/protocol inventory for every provider, operator/monitoring path, and user-influenced network request. |
| V13.2.1 | 02.08; 02.12; 03.01 | Partial | Supabase user traffic uses provider-authenticated sessions/JWTs; Stripe webhooks are signature-checked; cron endpoints require a secret; Google integrations use OAuth tokens. Static privileged keys remain for provider access, and complete machine-to-machine identity/rotation review is open. |
| V13.2.2 | 02.08; 02.12; 03.01 | Partial | RLS, restricted grants and route-specific service-role paths are documented and tested in selected areas. A full least-privilege review of every backend identity, provider account, cron, migration, backup and service-role operation is not complete. |
| V13.2.3 | 02.12; 03.01 | Partial | No default credential files are tracked; local `.env*` files are ignored, and CI uses inert placeholder values. This cannot prove that every external provider credential and every deployed environment has no default or factory credential. |
| V13.2.4 | 02.02; 03.01 | Partial | Reviewed OAuth and external integration endpoints use fixed HTTPS provider URLs, and user redirects are constrained by `safeRedirect.ts`. No complete allowlist exists for all outbound services and user-influenced destinations; the V1 SSRF/sink review is also incomplete. |
| V13.2.5 | 02.02; 03.01 | Partial | Application-level calls predominantly target same-origin routes or fixed providers, but no Vercel/server egress allowlist or independent provider configuration evidence was established. No claim is made that infrastructure egress is restricted. |
| V13.3.1 | 02.12; 03.01 | Partial | Local environment files are ignored; Production service-role and integration-encryption variables are stored as Vercel Secret variables, with no production service-role secret in Preview according to the existing metadata-only review. Rotation, emergency replacement, OAuth-state secret provisioning and recovery-key lifecycle remain incomplete. |
| V13.3.2 | 02.12; 03.01 | Partial | Production-vs-Preview secret separation was previously confirmed by variable metadata, not values. Vercel/Supabase member, role, MFA, secret-reader and key-vault authorization review is still absent. |
| V13.4.1 | 03.01; 06.14 | Partial | `.git` is not part of tracked application source; CI builds from a Git checkout and creates a source archive using `git archive`. No fresh deployed-path probe verified that `.git` and other VCS metadata are inaccessible on all public hostnames. |
| V13.4.2 | 03.01; 06.07 | Partial | `next.config.ts` disables the powered-by header and enables HSTS only in production; CI runs a production build and passive ZAP scan. No current production runtime probe established debug settings or error behavior for all components. |
| V13.4.3 | 03.01; 06.07 | Partial | No custom directory-index server or route was identified in the application configuration. A live path/asset enumeration test is missing; platform defaults are not treated as verified evidence. |
| V13.4.4 | 03.01; 06.07 | Partial | No product route implements TRACE. The Vercel edge's current handling of TRACE was not live-tested, so production non-support is unverified. |
| V13.4.5 | 03.01; 06.07; 07.09 | Partial | No API documentation route was found in the tracked route inventory. `/api/health` is intentionally public for uptime monitoring and returns service/configuration status; the current exact public payload, all monitoring endpoints and access boundaries need a fresh deployed review. |

## Tests and observations

- Added `tests/configuration-exposure-contract.test.mjs`: 2/2 assertions passed for framework disclosure/security-header configuration, ignored local environment files, and inert CI build placeholders.
- Existing `tests/build-reproducibility-contract.test.mjs` and CI configuration provide build provenance checks; CI additionally runs TypeScript, the security test suite, dependency audit, license checks, SBOM generation and passive ZAP.
- A repository metadata scan found no tracked `.env*`, PEM, private-key, PKCS#12, or VCS-metadata files. `.gitignore` excludes local environment files. This scan does not inspect or reveal ignored local secret values.
- No local Next.js listener was active on ports 3000/3001. Production HTTP/TLS probes are blocked by the local proxy/Schannel issues recorded in [V12 evidence](./asvs-v12-secure-communication-evidence.md). Therefore TRACE, `.git`, directory-listing, debug/error, and monitoring-surface runtime checks remain outstanding.

## Required follow-up

1. Produce an owner-approved communication matrix with every external provider, endpoint class, transport, data class, credential type, retry/timeout behavior and user-controlled destination.
2. Verify Vercel egress and project secret access scopes; inventory Production, Preview and Development variables without exposing values. Define secret owners, rotation cadence and emergency rotation drills.
3. Complete backend identity and least-privilege review for database, service-role routes, cron, provider OAuth, build, migration, backup and monitoring actors.
4. From an approved live test path, probe `.git/HEAD`, known source/config artifacts, directory paths, TRACE, debug/error behavior, documentation endpoints and all health/monitoring routes on every public hostname. Record exact status, headers and redacted bodies.
5. Add live edge checks to release acceptance and repeat after any hosting/configuration change.

V13 remains **Partial**; a complete deployment-surface and provider-configuration test is required before release sign-off.

Source: [OWASP ASVS 5.0.0 release V13](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json).
