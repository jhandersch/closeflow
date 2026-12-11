# Database key management evidence — control 02.12

**Assessment date:** 2026-12-11
**Result:** Partial

## Secret inventory observed

The Vercel project `closeflow` environment inventory was read with decryption disabled. The current read returned 31 environment-variable records. Only names, types, visibility classifications, and environment targets were inspected; no variable payload was copied into this evidence. Production and Preview contain separate entries for some public configuration. `SUPABASE_SERVICE_ROLE_KEY` and `INTEGRATIONS_ENCRYPTION_KEY` are still classified as sensitive Production Secrets, and the separate OAuth-state key is absent. The service-role key has no Preview target.

| Variable | Vercel classification/scope observed | Purpose | Evidence gap |
|---|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Secret; Production target | Server-side Supabase admin client; bypasses RLS | Rotation cadence, authorized-reader review, and emergency replacement/rollback drill |
| `INTEGRATIONS_ENCRYPTION_KEY` | Secret; Production target | Application AES-256-GCM key for OAuth credentials | No key versioning or credential re-encryption/restore drill |
| `INTEGRATIONS_STATE_HMAC_KEY` | Not configured | Separate OAuth-state signing key supported by the current code | A generated Production value was not created or transferred because automatic approval review rejected this concrete secret payload as not explicitly authorized |

The service-role key is not configured for Preview. Preview uses an empty Supabase URL placeholder and no production Service Role, reducing accidental preview access to the production database. The inventory comment marks the Preview URL as a nonfunctional placeholder. Current Vercel metadata should be rechecked at each release because targets can change.

## Key access and lifecycle gaps

- No documented owner/approver for each key, access-review cadence, or offboarding checklist tied to Vercel/Supabase permissions.
- No scheduled rotation policy and no verified emergency rotation/rollback test for the Supabase Service Role key.
- No key identifier and backward-compatible re-encryption job for stored Google credentials.
- No tested restore package linking database backups to the exact decryption keys needed for retained ciphertext.
- The separate OAuth-state key is implemented but must be configured as a Production Secret. Changing it can invalidate state tokens issued within the previous 10-minute lifetime; coordinate with OAuth maintenance window/deployment.

## Required operating procedure

1. Assign an owner and approver for every production secret; enforce MFA and least-privilege Vercel/Supabase project access.
2. Keep Production secrets scoped to Production. Use distinct Development/Preview values and never copy Production keys into local files or Preview.
3. Record key identifiers, creation/rotation dates, purpose, scope, and approver, never the secret value.
4. For Supabase Service Role rotation, follow the current provider-supported key rotation process; deploy the new key, verify authenticated server-only admin paths, then revoke the old key and confirm recovery.
5. For `INTEGRATIONS_ENCRYPTION_KEY`, first deploy key-versioned ciphertext plus an idempotent re-encryption process; preserve decrypt-only old keys until every retained backup requiring them expires or is re-encrypted.
6. Exercise a recovery from a database backup using the documented keys and verify credential decryption without exposing plaintext in logs.

Control 02.12 remains **Partial** until the access review, rotation exercise, secret recovery process, and separate OAuth-state Production secret are completed and audited. This metadata check does not prove which people or integrations can read the secret values, nor does it test credential rotation or rollback.
