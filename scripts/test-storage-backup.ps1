#requires -Version 5.1
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'closeflow-storage-backup.ps1')

$temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
$root = Join-Path $temp ('closeflow-storage-test-' + [guid]::NewGuid().ToString('N'))
$source = Join-Path $root 'source'
$backup = Join-Path $root 'backup'
try {
    New-Item -ItemType Directory -Path (Join-Path $source 'bucket\nested'), $backup -Force | Out-Null
    [IO.File]::WriteAllText((Join-Path $source 'bucket\nested\sample.txt'), 'test')
    [IO.File]::WriteAllText((Join-Path $source 'bucket\nested\second.txt'), 'data')
    $inventoryJson = '[{"bucket":"bucket","name":"nested/sample.txt","size":4},{"bucket":"bucket","name":"nested/second.txt","size":4}]'
    $parsedInventory = ConvertFrom-Json -InputObject $inventoryJson
    $inventory = @($parsedInventory | ForEach-Object { $_ })
    if ($inventory.Count -ne 2) { throw 'JSON-Inventar wurde falsch gezaehlt.' }
    Copy-CloseFlowStorageBackup -Inventory $inventory -SourceDir $source -DestinationDir (Join-Path $backup 'storage-files')
    Test-CloseFlowStorageBackup -BackupDir $backup
    [IO.File]::WriteAllText((Join-Path $backup 'storage-files\bucket\nested\second.txt'), 'oops')
    $tamperDetected = $false
    try { Test-CloseFlowStorageBackup -BackupDir $backup } catch { $tamperDetected = $true }
    if (-not $tamperDetected) { throw 'Geaenderte Datei wurde nicht erkannt.' }

    $traversalDetected = $false
    try {
        Copy-CloseFlowStorageBackup -Inventory @([pscustomobject]@{ bucket = 'bucket'; name = '../sample.txt'; size = 4 }) -SourceDir $source -DestinationDir (Join-Path $root 'invalid')
    } catch { $traversalDetected = $true }
    if (-not $traversalDetected) { throw 'Ungueltiger Pfad wurde nicht erkannt.' }
    Write-Host 'Storage-Sicherungstests erfolgreich.'
}
finally {
    $resolved = [IO.Path]::GetFullPath($root)
    if ($resolved.StartsWith($temp, [StringComparison]::OrdinalIgnoreCase) -and (Split-Path -Leaf $resolved) -match '^closeflow-storage-test-[0-9a-f]{32}$' -and (Test-Path -LiteralPath $resolved)) {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
