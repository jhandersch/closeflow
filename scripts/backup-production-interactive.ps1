#requires -Version 5.1
param(
    [string]$BackupRoot = 'D:\CloseFlow-Backups',
    [string]$StorageExport = 'D:\CloseFlow-Storage-Export',
    [string]$DatabaseCA = 'D:\supabase-ca.crt'
)

$ErrorActionPreference = 'Stop'
$localCA = Join-Path (Split-Path -Parent $PSScriptRoot) '.local-supabase-ca.crt'
$createdLocalCA = $false
try {
    $volume = Get-BitLockerVolume -MountPoint 'D:' -ErrorAction Stop
    if ($volume.ProtectionStatus -ne 'On' -or $volume.LockStatus -ne 'Unlocked' -or $volume.EncryptionPercentage -ne 100) {
        throw 'D: muss vollstaendig verschluesselt, entsperrt und geschuetzt sein.'
    }
    if (-not (Test-Path -LiteralPath $BackupRoot -PathType Container)) { throw 'Backup-Zielordner fehlt.' }
    if (-not (Test-Path -LiteralPath $StorageExport -PathType Container)) { throw 'Storage-Export fehlt.' }
    if (-not (Test-Path -LiteralPath $DatabaseCA -PathType Leaf)) { throw 'Supabase-CA fehlt.' }
    if (-not (Test-Path -LiteralPath $localCA)) {
        [IO.File]::Copy((Resolve-Path -LiteralPath $DatabaseCA).ProviderPath, $localCA, $false)
        $createdLocalCA = $true
    }
    if ((Get-FileHash -LiteralPath $DatabaseCA -Algorithm SHA256).Hash -ne (Get-FileHash -LiteralPath $localCA -Algorithm SHA256).Hash) {
        throw 'Lokale CA stimmt nicht mit der angegebenen CA ueberein.'
    }
    $before = @(Get-ChildItem -LiteralPath $BackupRoot -Directory -Filter 'backup-*' | ForEach-Object Name)
    Write-Host 'D: ist durch BitLocker geschuetzt. Bitte das Supabase-Datenbankpasswort verdeckt eingeben.'
    & (Join-Path $PSScriptRoot 'backup-supabase.ps1') -DbHost 'aws-1-eu-central-1.pooler.supabase.com' -DbUser 'postgres.itqzelpofshmzeajvmma' -DbRootCertificate $localCA -OutDir $BackupRoot -StorageBackupDir $StorageExport
    $new = @(Get-ChildItem -LiteralPath $BackupRoot -Directory -Filter 'backup-*' | Where-Object { $_.Name -notin $before })
    if ($new.Count -ne 1) { throw 'Neuer Backup-Ordner ist nicht eindeutig.' }
    & (Join-Path $PSScriptRoot 'verify-supabase-backup.ps1') -BackupDir $new[0].FullName
    Write-Host "PRODUKTIONSBACKUP GEPRUEFT: $($new[0].Name)" -ForegroundColor Green
}
catch {
    Write-Host ('Backup abgebrochen: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
finally {
    if ($createdLocalCA) { Remove-Item -LiteralPath $localCA -Force -ErrorAction SilentlyContinue }
}
