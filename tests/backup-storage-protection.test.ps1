#requires -Version 5.1
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\scripts\backup-storage-protection.ps1')

$script:MockVolume = [pscustomobject]@{
    VolumeStatus = 'FullyEncrypted'
    ProtectionStatus = 'On'
}
function Get-BitLockerVolume {
    param([string]$MountPoint)
    if (-not $MountPoint) { throw 'MountPoint was empty.' }
    $script:MockVolume
}
function Assert-Throws {
    param([scriptblock]$Action, [string]$ExpectedMessage)
    $didThrow = $false
    try { & $Action } catch {
        $didThrow = $true
        if ($_.Exception.Message -notlike "*$ExpectedMessage*") { throw }
    }
    if (-not $didThrow) { throw "Expected exception containing: $ExpectedMessage" }
}

$tempPath = Join-Path $env:TEMP "closeflow-backup-policy-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path $tempPath | Out-Null
try {
    Assert-BackupVolumeEncrypted -Path $tempPath
    Write-Output 'PASS encrypted and protected target accepted'

    $script:MockVolume.VolumeStatus = 'EncryptionInProgress'
    Assert-Throws { Assert-BackupVolumeEncrypted -Path $tempPath } 'nicht vollstaendig verschluesselt'
    Write-Output 'PASS incomplete encryption rejected'

    $script:MockVolume.VolumeStatus = 'FullyEncrypted'
    $script:MockVolume.ProtectionStatus = 'Off'
    Assert-Throws { Assert-BackupVolumeEncrypted -Path $tempPath } 'Schutz ist aus'
    Write-Output 'PASS suspended protection rejected'
} finally {
    Remove-Item -LiteralPath $tempPath -Recurse -Force -ErrorAction SilentlyContinue
}
