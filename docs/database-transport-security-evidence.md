# Database Connection TLS Evidence — 02.02

**Review date:** 2026-12-09  
**Result:** Partial; SSL enforcement is still disabled.

## Provider behavior

Supabase's current security documentation states that project HTTP APIs (Auth, Data API, Storage, Realtime, and Edge Functions) accept HTTPS only using TLS 1.2 or TLS 1.3. Direct PostgreSQL and shared/dedicated pooler SSL enforcement are separate, configurable controls. For the shared pooler, the setting governs both client-to-pooler and pooler-to-Postgres legs. Supabase recommends `sslmode=verify-full` for Postgres clients where supported; `require` encrypts but does not authenticate the server hostname.

References:

- [Supabase SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement)
- [Supabase TLS for project APIs](https://supabase.com/docs/guides/security/tls)
- [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Live production evidence

The Supabase Dashboard for project `closeflow` → Database Settings → SSL Configuration showed **Enforce SSL on incoming connections: off**. The project is on the Free organization plan. The dashboard offered the enforcement toggle, but after the confirmation step it returned **“SSL enforcement was not updated successfully”** and the switch remained off. This is a failed attempt, not a production change; no database setting was changed successfully.

Read-only SQL checks returned `current_setting('ssl') = on` and the MCP SQL connection reported `pg_stat_ssl.ssl = true`. Those values show that SSL is available and the checking connection is encrypted; they do not prove the incoming-connection enforcement policy is active. A read-only session inventory showed the unnamed/MCP session and three `postgrest` sessions using SSL, and one `postgres_exporter` session without SSL. Supabase manages that exporter path; its exact internal transport scope was not independently established. The provider dashboard remains the authoritative customer control and currently shows enforcement disabled.

The repository scan found no tracked application `DATABASE_URL`/`SUPABASE_DB_URL`, `pg.Pool`, or direct Postgres client use. The normal application path uses Supabase project APIs over HTTPS. This does not cover ad hoc operator, migration, backup, or future direct-Postgres clients.

## Required follow-up

1. Supabase owner must resolve why the SSL-enforcement update fails (provider status/support or supported CLI/Management API route).
2. Before retrying, inventory direct PostgreSQL/pooler clients and confirm they use TLS; configure certificate and hostname verification (`verify-full`) wherever supported.
3. Enable SSL enforcement, verify the Dashboard state is on, and confirm pooler clients reconnect after the documented session reset.
4. Re-run a TLS connection check through each actual client path and confirm non-SSL client access is rejected without sending any production credential over plaintext.

Control 02.02 remains **Partial** until the enforcement switch is on and verified, provider-internal non-SSL paths are understood, and every administrative/backup client path is inventoried and tested.
