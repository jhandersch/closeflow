# Encryption at Rest Evidence — 02.01

**Review date:** 2026-12-09  
**Result:** Partial; no provider or production setting was changed.

## Verified Supabase scope

The authenticated Supabase account lists the `closeflow` project as `ACTIVE_HEALTHY`, region `eu-central-1`, PostgreSQL 17.6.1.121. Its organization is on the Free plan. Supabase's current security statement says customer data is encrypted at rest with AES-256. Its data residency FAQ specifies that database data and backups use AES-256, with per-project encryption keys protected by FIPS 140-2 compliant HSMs. Supabase's current product documentation also states that Supabase Storage files are encrypted at rest with AES-256. These are provider-level attestations covering the managed project; the underlying disks and key service are not customer-inspectable, and this review did not independently test cryptographic hardware.

Sources:

- [Supabase Security — Data Encryption](https://supabase.com/security)
- [Supabase Data Residency and Transfers FAQ — Technical Safeguards](https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq)
- [Supabase Storage — Encryption](https://supabase.com/docs/guides/storage)

The project is in an EU region, which establishes the configured primary region only; it is not a complete subprocessor or international-transfer assessment.

## Backups and exported copies

Encryption at rest and backup availability are separate controls. The organization currently has the Supabase Free plan. Supabase's [Free plan backup FAQ](https://supabase.com/kb/faqs/platform/free-plan-backups) states that Free projects do not receive automatic backups. Its [backup guide](https://supabase.com/docs/guides/platform/backups) recommends manual `supabase db dump` exports and an off-site copy for Free projects; Pro and higher tiers have scheduled database backups. No automatic backup or PITR capability is claimed for this project.

The 2026-12-08 local backup evidence records a partial export and Storage-object archive on `D:`. The owner reported that the volume was fully BitLocker-encrypted with AES-128; the repository audit notes that the exFAT volume does not provide NTFS ACLs. This establishes only the reported at-rest protection of that copy, not a complete database/Auth/Storage recovery set, independent key recovery, or a tested second encrypted copy. The separate FAT32 backup stick was not used. Do not copy any credential or customer data into this evidence file.

## Remaining scope and acceptance

- Supabase managed database and Storage encryption are supported by current provider documentation; the customer cannot inspect provider disks or per-project data-encryption settings directly.
- Supabase managed backup copies are documented as encrypted, but the Free-plan project has no included automatic backup service. A manually exported copy must therefore be encrypted and access-restricted separately.
- Vercel build/deployment artifacts, environment-variable storage, local developer machines, removable media, and any future backup provider have not been independently mapped to current encryption-at-rest and key-custody evidence.
- The existing partial local export is not a disaster-recovery backup. A complete encrypted copy, verifiable key/recovery procedure, and measured restore remain tracked under control 12.07.

Control 02.01 remains **Partial** until all production data and artifact providers are inventoried, every operator-controlled copy has verified encryption and key custody, and backup coverage is separated from the encryption claim.
