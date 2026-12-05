#requires -Version 5.1
function Assert-BackupVolumeEncrypted {
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$Path)

    $resolvedPath = (Resolve-Path -LiteralPath $Path -ErrorAction Stop).Path
    $volumeRoot = [System.IO.Path]::GetPathRoot($resolvedPath)
    if (-not $volumeRoot -or $volumeRoot.StartsWith('\\')) {
        throw 'Backup-Ziel muss auf einem lokalen, BitLocker-geschuetzten Laufwerk liegen.'
    }
    if (-not (Get-Command Get-BitLockerVolume -ErrorAction SilentlyContinue)) {
        throw 'BitLocker-Status kann nicht geprueft werden. Backup abgebrochen.'
    }

    $volume = Get-BitLockerVolume -MountPoint ($volumeRoot.TrimEnd('\')) -ErrorAction Stop
    if (@($volume).Count -ne 1 -or $volume.VolumeStatus -ne 'FullyEncrypted' -or $volume.ProtectionStatus -ne 'On') {
        throw 'Backup-Ziel ist nicht vollstaendig verschluesselt oder BitLocker-Schutz ist aus. Backup abgebrochen.'
    }
}
