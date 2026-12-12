import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

test("backup and restore scripts keep destructive operations guarded", async () => {
  const [backup, protection, accessPolicy, protectCommand, verify, fresh, publicRestore, isolatedRestore, packageJson] = await Promise.all([
    readFile(new URL("../scripts/backup-supabase.ps1", import.meta.url), "utf8"),
    readFile(new URL("../scripts/backup-storage-protection.ps1", import.meta.url), "utf8"),
    readFile(new URL("../scripts/backup-access-policy.ps1", import.meta.url), "utf8"),
    readFile(new URL("../scripts/protect-backup-directory.ps1", import.meta.url), "utf8"),
    readFile(new URL("../scripts/verify-supabase-backup.ps1", import.meta.url), "utf8"),
    readFile(new URL("../scripts/restore-supabase-fresh.ps1", import.meta.url), "utf8"),
    readFile(new URL("../scripts/restore-supabase-public.ps1", import.meta.url), "utf8"),
    readFile(new URL("./restore-supabase-public-isolated.ps1", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  assert.match(backup, /Remove-Item Env:PGPASSWORD/);
  assert.match(backup, /SHA256SUMS\.txt/);
  assert.match(backup, /Storage enthaelt/);
  assert.match(backup, /Assert-BackupFilesystemSupportsAcl/);
  assert.ok(backup.indexOf("Assert-BackupFilesystemSupportsAcl") < backup.indexOf("Assert-BackupVolumeEncrypted"));
  assert.ok(backup.indexOf("Assert-BackupVolumeEncrypted") < backup.indexOf("docker info"));
  assert.ok(backup.indexOf("docker info") < backup.indexOf("New-Item -ItemType Directory -Path \$runDir"));
  assert.match(backup, /Assert-BackupVolumeEncrypted/);
  assert.match(backup, /Protect-BackupDirectoryAcl/);
  assert.match(protection, /Get-BitLockerVolume/);
  assert.match(protection, /Assert-BackupFilesystemSupportsAcl/);
  assert.match(protection, /DriveInfo/);
  assert.match(protection, /DriveFormat -notin @\('NTFS', 'ReFS'\)/);
  assert.match(protection, /es wurden keine Backupdaten geschrieben/);
  assert.match(protection, /VolumeStatus -ne 'FullyEncrypted'/);
  assert.match(protection, /ProtectionStatus -ne 'On'/);
  assert.match(accessPolicy, /SetAccessRuleProtection\(\$true, \$false\)/);
  assert.match(accessPolicy, /S-1-5-18/);
  assert.match(accessPolicy, /S-1-5-32-544/);
  assert.match(protectCommand, /Protect-BackupDirectoryAcl/);
  assert.match(protectCommand, /SHA256SUMS\.txt/);
  assert.match(verify, /Get-FileHash.*SHA256/);
  assert.match(fresh, /verify-supabase-backup\.ps1/);
  assert.match(publicRestore, /verify-supabase-backup\.ps1/);
  assert.match(fresh, /Das ist das Production-Projekt/);
  assert.match(fresh, /Ziel ist nicht leer/);
  assert.doesNotMatch(fresh, /ShowPassword|sichtbar\)/);
  assert.match(publicRestore, /pre-restore-public\.sql/);
  assert.match(publicRestore, /single-transaction/);
  assert.match(publicRestore, /if \(\$null -eq \$postLines\)/);
  assert.match(isolatedRestore, /postgres:17/);
  assert.match(isolatedRestore, /host\.docker\.internal/);
  assert.match(isolatedRestore, /mismatched row counts are rejected/);
  assert.match(isolatedRestore, /restore_probe_read/);
  assert.match(isolatedRestore, /restore_probe_reader/);
  assert.match(isolatedRestore, /relrowsecurity/);
  assert.match(isolatedRestore, /Assert-RestoreProbeVisibility/);
  assert.match(isolatedRestore, /matching synthetic backup restores public schema, rows, RLS, and policy/);
  assert.match(isolatedRestore, /persistent local Supabase stack/);
  assert.equal(
    JSON.parse(packageJson).scripts["test:local-public-restore"],
    "powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/restore-supabase-public-isolated.ps1",
  );
});

test("disaster recovery distinguishes Vercel traffic rollback from database restore", async () => {
  const recovery = await readFile(new URL("../docs/disaster-recovery.md", import.meta.url), "utf8");

  assert.match(recovery, /unmittelbar vorherige Production-Deployment/);
  assert.match(recovery, /vercel rollback status/);
  assert.match(recovery, /macht keine Datenbankmigration rückgängig/);
  assert.match(recovery, /Custom-Domain-Aliase/);
  assert.match(recovery, /Kein Vercel-Rollback wurde ausgelöst/);
  assert.match(recovery, /PITR ist ein separates Add-on/);
  assert.match(recovery, /mindestens vierteljährlich/);
  assert.match(recovery, /Storage-Dateiobjekte nicht im Datenbankbackup enthalten/);
  assert.match(recovery, /isoliertes Supabase-Projekt wiederherstellen/);
  assert.match(recovery, /gemessene RPO\/RTO/);
});
