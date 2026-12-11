# Sensitive data encryption evidence — control 02.11

**Assessment date:** 2026-12-11
**Result:** Partial

## Inventory and current protection

| Data | Location | Protection observed | Remaining gap |
|---|---|---|---|
| Google OAuth access/refresh credentials | `public.user_integrations.encrypted_credentials` | AES-256-GCM in the application, random 12-byte IV and authentication tag; table privileges are revoked from `anon` and `authenticated`, server Service Role only | Single unversioned key; no re-encryption/rotation procedure or live decrypt/restore drill |
| CRM contact and deal fields | `leads`, `customers`, `activities`, related workspace tables | Supabase platform states database and backups use AES-256 at rest and APIs use TLS; workspace RLS and application authorization apply | Not field-encrypted in application; document retention/legal purpose and whether any field warrants additional encryption. Field encryption would affect search, filtering, exports, and migrations |
| Passwords and Auth sessions | Supabase Auth | Managed by Supabase Auth | Project-specific recovery, signing-key rotation, and provider operational controls are separate controls |
| API, Stripe, Google OAuth client, Resend, and cron secrets | Vercel/server environment and provider consoles | Server-only environment configuration; not persisted in CRM rows | Secret inventory, rotation, access audit, and recovery evidence are covered under control 02.12 |

The provider's encryption statement is a provider control, not a substitute for application encryption of credentials. The app encrypts OAuth credentials before writing them. The `INTEGRATIONS_ENCRYPTION_KEY` is a base64-encoded 32-byte value and remains the OAuth-state HMAC key in Production until a separate `INTEGRATIONS_STATE_HMAC_KEY` is provisioned. Vercel's environment inventory currently shows the encryption key as a Production Secret and no separate state key. The attempt to provision a new secret was rejected by the automatic approval review because transferring a generated value to Vercel Production was not explicitly authorized; no key was generated or sent.

Supabase documents AES-256 encryption for stored customer data and TLS in transit in its [security statement](https://supabase.com/security). This is provider documentation; the project-level table, RLS, and application-encryption checks are recorded separately above.

## Code and tests

`src/lib/integrations/crypto.ts` uses AES-256-GCM with a fresh 12-byte IV and stores IV, authentication tag, and ciphertext as base64 components. Decryption authenticates before returning JSON. `src/lib/integrations/store.ts` encrypts before Service Role upsert and selects credentials using both `user_id` and provider.

OAuth state now supports a distinct `INTEGRATIONS_STATE_HMAC_KEY`, validated as a base64 32-byte key. Existing installations retain compatibility through fallback to `INTEGRATIONS_ENCRYPTION_KEY`; explicit keys passed by tests/callers remain supported. This avoids changing the current live OAuth configuration until the new Vercel secret is provisioned. The existing integration test covers authenticated-encryption tampering and wrong keys; the added test covers key separation, independent encryption, and legacy fallback.

## Code hardening and regression tests (2026-12-11)

The cryptography module now imports Next.js `server-only`, so accidental inclusion from a Client Component graph fails closed. Base64 key parsing now accepts only canonical padded Base64 encoding of exactly 32 bytes. Encrypted payload parsing requires exactly three components, a 12-byte IV, a 16-byte GCM tag, and non-empty canonical ciphertext before attempting authenticated decryption. OAuth-state verification rejects non-canonical Base64URL and signatures that are not exactly 64 lowercase hex characters before the constant-time comparison.

The integration suite now has 9 tests, including the server-only boundary, malformed/non-canonical keys and payloads, extra envelope components, tampering, wrong keys, and malformed OAuth-state signatures. Direct test invocation with the project alias loader passed 9/9; `tsc --noEmit`, targeted ESLint, and `git diff --check` passed. This does not add a ciphertext key identifier or re-encryption/restore process; rotation remains unsafe until that lifecycle work is implemented and tested.

## Required rotation and restore procedure

The current ciphertext has no key identifier, so do **not** replace `INTEGRATIONS_ENCRYPTION_KEY` directly. Before rotating it:

1. Add key IDs to the stored envelope while retaining a decrypt path for the existing three-part format.
2. Provision the new active encryption key and keep the old key decrypt-only in the server secret store.
3. Re-encrypt every `user_integrations` row in an idempotent, audited job. Never log plaintext credentials or key material.
4. Verify row counts and decryptability with the new key; verify OAuth connect/disconnect and provider revocation using a synthetic account.
5. Retain the old key until all retained database backups containing old ciphertext have expired or have been re-encrypted. Exercise restoration with both data and required decryption keys.
6. Remove the old key only after restore verification; record approver, date, and key identifier, never the secret value.

The OAuth-state HMAC key can rotate independently. Because state expires after 10 minutes and is not encrypted data, changing it may invalidate OAuth handshakes already in progress but does not require database re-encryption.

Until Vercel has a separate state HMAC secret and the application encryption rotation/restore procedure is implemented and tested, control 02.11 remains **Partial**.
