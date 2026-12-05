#requires -Version 5.1
param([Parameter(Mandatory)][string]$BackupDir)

$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $BackupDir -PathType Container)) {
    throw "Backup-Ordner nicht gefunden: $BackupDir"
}
if (-not (Test-Path -LiteralPath (Join-Path $BackupDir 'SHA256SUMS.txt') -PathType Leaf)) {
    throw 'SHA256SUMS.txt nicht gefunden; ACL-Schutz wird nur auf verifizierbare Backupordner angewandt.'
}
. (Join-Path $PSScriptRoot 'backup-access-policy.ps1')
Protect-BackupDirectoryAcl -Path $BackupDir
Write-Host 'Backup-ACL gesetzt und eingehend geprueft.'
