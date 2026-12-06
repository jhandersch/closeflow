#requires -Version 5.1
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\scripts\backup-storage-protection.ps1')
. (Join-Path $PSScriptRoot '..\scripts\backup-access-policy.ps1')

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

    Protect-BackupDirectoryAcl -Path $tempPath
    $acl = Get-Acl -LiteralPath $tempPath
    if (-not $acl.AreAccessRulesProtected) { throw 'Backup ACL still inherits access rules.' }
    $allowedSids = @(
        [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value,
        'S-1-5-18',
        'S-1-5-32-544'
    ) | Select-Object -Unique
    $actualSids = @($acl.Access | ForEach-Object { $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value } | Select-Object -Unique)
    if (@($actualSids | Where-Object { $_ -notin $allowedSids }).Count -gt 0) { throw 'Unexpected principal can access the backup directory.' }
    if (@($allowedSids | Where-Object { $_ -notin $actualSids }).Count -gt 0) { throw 'Required backup principal is missing.' }
    Write-Output 'PASS backup ACL excludes inherited and unrelated principals'
} finally {
    Remove-Item -LiteralPath $tempPath -Recurse -Force -ErrorAction SilentlyContinue
}
