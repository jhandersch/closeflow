# Tenant isolation and RLS evidence — controls 02.09 / 02.10

**Assessment date:** 2026-12-09
**Production project:** `itqzelpofshmzeajvmma` (Supabase, `eu-central-1`)
**Result:** Partial for both controls

## Current Production catalog

A read-only catalog query found 20 public base tables containing `workspace_id`. Row Level Security is enabled on all 20. Nineteen tables have one or more explicit policies; `workspace_import_locks` has no policy, so ordinary roles are denied by default. `FORCE ROW LEVEL SECURITY` is off on these tables; privileged owners and `service_role` can bypass RLS and therefore require separate application-path review.

The current policy catalog was read for all 19 policy-bearing tables, including command, role, `USING`, and `WITH CHECK`. The workspace-scoped policies generally call `is_workspace_member` for reads and `can_write_workspace` or `is_workspace_manager` for writes. `lead_automations` uses parent-lead ownership checks; that table relationship still needs its own complete CRUD and role-negative cases in the broad matrix.

`workspace_import_locks` deliberately has no direct table policies and revokes direct `anon`/`authenticated` access. Its `SECURITY DEFINER` RPCs are the supported path. Production initially allowed any member, including viewers, to acquire/release a lock. Migration `20261209224756_require_write_role_for_workspace_import_locks` now requires `can_write_workspace(workspace_id)` in both RPCs. The remote schema confirms the migration is recorded, the function bodies use the write-role helper, and `authenticated` retains RPC execution (the RPC itself enforces the role).

A read-only check as `authenticated` with a synthetic UUID that has no workspace membership returned zero visible rows for `leads`, `customers`, `activities`, `calendar_events`, and `tasks`.

## Production cross-tenant negative test

The test created only synthetic Auth users, workspaces, memberships, and leads with `example.invalid` addresses and `CLOSEFLOW-SEC-02-09-*` marker names inside one explicit transaction. Acting as the owner of workspace A, it asserted:

- the synthetic A lead was visible;
- the synthetic B lead was not visible;
- updating and deleting the B lead affected zero rows;
- inserting a lead into B using A's identity was rejected by RLS.

The transaction ended with `ROLLBACK`. A separate read-only follow-up found **0** matching synthetic Auth users, workspaces, and leads, confirming cleanup. No production migration, customer-row read, or durable test fixture was made. This test directly exercises all four CRUD policy paths on `leads`, so it is evidence for both tenant isolation (02.09) and RLS enforcement (02.10), but not for every workspace table or application route.

After the RPC migration, a second production transaction tested the lock boundary with a synthetic owner and viewer. Viewer calls to both acquire and release were denied; the owner acquired and released the lease successfully. Rollback plus a read-only follow-up found **0** matching test users, workspace, and lock rows. The migration contract passed 11/11 locally.

## Local regression evidence

On a fresh local 71-migration database (2026-12-06), `tests/rls-cross-tenant-matrix.mjs` passed 106/106 checks and `tests/rls-leak-check.mjs` passed 71/71. The transactions rolled back. These broad local tests cover read/insert/update/delete on seeded workspace tables and visibility for `anon` and an unrelated authenticated identity.

The current local retest did not complete: TCP connected to `127.0.0.1:54322`, but the Postgres handshake timed out; the RLS matrix then ended with `ECONNRESET`. The Docker Engine health command also hung. This is an environment failure, not a passing local retest.

## Remaining work

- Run the full current production cross-tenant matrix over all workspace tables and relevant API routes using disposable synthetic fixtures.
- Audit every `service_role`/privileged database call for explicit workspace scoping and test those paths.
- Repeat local RLS matrix and leak checks after the local Supabase/Postgres stack is healthy.
- Obtain an independent review of policy correctness and the test inventory.
- Run the broader post-migration release checks and confirm local/remote migration timestamp alignment before any later `supabase db push`.

Until those checks pass, controls 02.09 and 02.10 remain **Teilweise**.
