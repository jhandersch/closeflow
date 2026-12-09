# Tenant isolation evidence — control 02.09

**Assessment date:** 2026-12-09
**Production project:** `itqzelpofshmzeajvmma` (Supabase, `eu-central-1`)
**Result:** Partial

## Current Production catalog

A read-only catalog query found 20 public base tables containing `workspace_id`. Row Level Security is enabled on all 20. Nineteen tables have one or more explicit policies; `workspace_import_locks` has no policy, so ordinary roles are denied by default. `FORCE ROW LEVEL SECURITY` is off on these tables; privileged owners and `service_role` can bypass RLS and therefore require separate application-path review.

A read-only check as `authenticated` with a synthetic UUID that has no workspace membership returned zero visible rows for `leads`, `customers`, `activities`, `calendar_events`, and `tasks`.

## Production cross-tenant negative test

The test created only synthetic Auth users, workspaces, memberships, and leads with `example.invalid` addresses and `CLOSEFLOW-SEC-02-09-*` marker names inside one explicit transaction. Acting as the owner of workspace A, it asserted:

- the synthetic A lead was visible;
- the synthetic B lead was not visible;
- updating and deleting the B lead affected zero rows;
- inserting a lead into B using A's identity was rejected by RLS.

The transaction ended with `ROLLBACK`. A separate read-only follow-up found **0** matching synthetic Auth users, workspaces, and leads, confirming cleanup. No production migration, customer-row read, or durable test fixture was made.

## Local regression evidence

On a fresh local 71-migration database (2026-12-06), `tests/rls-cross-tenant-matrix.mjs` passed 106/106 checks and `tests/rls-leak-check.mjs` passed 71/71. The transactions rolled back. These broad local tests cover read/insert/update/delete on seeded workspace tables and visibility for `anon` and an unrelated authenticated identity.

The current local retest did not complete: TCP connected to `127.0.0.1:54322`, but the Postgres handshake timed out; the RLS matrix then ended with `ECONNRESET`. The Docker Engine health command also hung. This is an environment failure, not a passing local retest.

## Remaining work

- Run the full current production cross-tenant matrix over all workspace tables and relevant API routes using disposable synthetic fixtures.
- Audit every `service_role`/privileged database call for explicit workspace scoping and test those paths.
- Repeat local RLS matrix and leak checks after the local Supabase/Postgres stack is healthy.
- Obtain an independent review of policy correctness and the test inventory.

Until those checks pass, control 02.09 remains **Teilweise**.
