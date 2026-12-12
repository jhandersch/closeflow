# ASVS V12 — Secure Communication Evidence

**Review date:** 2026-12-10  
**Scope:** OWASP ASVS 5.0.0 cumulative Level 1/2 requirements (9 IDs)  
**Result:** 1 N/A, 7 Partial, 1 Open. This is an evidence assessment, not a certification.

## Requirement assessment

| ID | Project controls | Status | Evidence and remaining work |
|---|---|---|---|
| V12.1.1 | 02.02; 03.01 | Partial | Supabase documents HTTPS APIs with TLS 1.2/1.3. Production database SSL enforcement is off; direct DB/pooler and provider-internal paths are not fully inventoried. No live TLS-version negotiation probe could run in this environment. |
| V12.1.2 | 02.02; 03.01 | Partial | Provider-managed cipher configuration was not inspected or independently verified. TLS availability alone does not establish approved cipher suites. |
| V12.1.3 | 02.02; 03.01 | N/A | CloseFlow does not configure mutual TLS client certificates for its application service connections. Reassess if mTLS is introduced. |
| V12.2.1 | 02.02; 03.01 | Open | A prior read-only Production probe found `http://www.closeflowapp.de/api/health` returns 308 to HTTPS. This does not reject the insecure API request at the first edge, and V4.1.2 records the same release blocker. The current probe could not be repeated: the shell's proxy points to unreachable `127.0.0.1:9`. |
| V12.2.2 | 02.02; 03.01 | Partial | Public HTTPS is configured, but a full externally-facing hostname/certificate-chain and renewal inventory has not been captured. This environment could not complete a fresh TLS handshake. |
| V12.3.1 | 02.02; 03.01 | Partial | The normal application database/API path is Supabase over HTTPS; the app has no tracked direct PostgreSQL client. Operator, migration, backup and provider-managed paths are not comprehensively evidenced, and database SSL enforcement remains off. |
| V12.3.2 | 02.02; 03.01 | Partial | Node's normal HTTPS clients validate certificates by default. Four direct-Postgres test clients previously disabled verification; they now explicitly set `rejectUnauthorized: true`. A new contract test rejects reintroduction of `rejectUnauthorized: false`. All real clients and provider paths still need positive and negative TLS verification. |
| V12.3.3 | 02.02; 03.01 | Partial | No application-owned internal HTTP microservice path was found in the reviewed implementation; managed platform internals are outside repository visibility and not independently evidenced. |
| V12.3.4 | 02.02; 03.01 | Partial | Trust and certificate configuration for internal managed services was not available for inspection. No internal-service exemption is claimed. |

## Tests and observations

- `node tests/database-network-exposure-contract.test.mjs` — 2/2 passed. The added assertion scans JavaScript/TypeScript test scripts under `tests/` and fails if any disables TLS certificate validation.
- Updated `tests/automation-run-idempotency.mjs`, `tests/rls-cross-tenant-matrix.mjs`, `tests/rls-leak-check.mjs`, and `tests/workspace-seat-concurrency-production.mjs` to require certificate validation.
- Attempted fresh read-only `curl.exe` probes against Production HTTP and HTTPS. Both were blocked before connecting because the local proxy target `127.0.0.1:9` refused the connection. No successful live TLS handshake or fresh Production response is claimed.
- Prior provider-dashboard evidence in [`database-transport-security-evidence.md`](./database-transport-security-evidence.md) shows Supabase Production SSL enforcement is off; an attempt to enable it failed and left it off. This review made no Production configuration changes.

## Release follow-up

1. Repair or bypass the broken local proxy for a read-only public TLS probe; record certificate chain, hostname, protocol and HTTP behavior for every public hostname.
2. Resolve Supabase SSL-enforcement failure with the provider and enable incoming-connection enforcement only after all supported clients have been confirmed to use TLS.
3. Inventory and test every operator, migration, backup and pooler connection with hostname/certificate validation; prove plaintext connections are rejected in an approved test environment.
4. Configure the Production edge to reject insecure API requests at the first edge (no redirect) and repeat V4.1.2/V12.2.1 negative probes.
5. Obtain provider evidence for cipher suites and managed internal service transport; keep those requirements Partial until verified.

V12 remains incomplete and blocks an ASVS Level-2 release decision through V12.2.1 and the unresolved database transport controls.

Sources: [OWASP ASVS 5.0.0 release](https://github.com/OWASP/ASVS/tree/v5.0.0_release/5.0); [Supabase SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement); [Supabase TLS for project APIs](https://supabase.com/docs/guides/security/tls); [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres).
