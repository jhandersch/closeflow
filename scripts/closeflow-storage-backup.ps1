# Storage-Dateien muessen unter <Quellordner>/<Bucket>/<Objektname> vorliegen.
# Die Kopie erfolgt erst nach Pruefung aller Eintraege gegen das Live-Inventar.
function Copy-CloseFlowStorageBackup {
    param(
        [Parameter(Mandatory)][object[]]$Inventory,
        [Parameter(Mandatory)][string]$SourceDir,
        [Parameter(Mandatory)][string]$DestinationDir
    )

    $ErrorActionPreference = 'Stop'
    $sourceRoot = (Resolve-Path -LiteralPath $SourceDir).ProviderPath.TrimEnd('\')
    if (-not (Test-Path -LiteralPath $sourceRoot -PathType Container)) { throw 'Storage-Quellordner fehlt.' }
    if (((Get-Item -LiteralPath $sourceRoot -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Storage-Quellordner darf keine Verknuepfung sein.' }
    $sourcePrefix = $sourceRoot + '\'
    $seen = @{}
    $entries = @()

    foreach ($item in $Inventory) {
        $bucket = [string]$item.bucket
        $name = [string]$item.name
        if (-not $bucket -or -not $name -or $bucket.Contains('/') -or ($bucket + $name).Contains('\')) {
            throw 'Storage-Pfad ist fuer eine lokale Kopie ungeeignet.'
        }
        $segments = @($bucket) + @($name.Split('/'))
        foreach ($segment in $segments) {
            if (-not $segment -or $segment -in @('.', '..') -or $segment.IndexOfAny([System.IO.Path]::GetInvalidFileNameChars()) -ge 0 -or $segment -match '[. ]$') {
                throw 'Storage-Pfad ist fuer eine lokale Kopie ungeeignet.'
            }
        }
        $relative = $segments -join '\'
        $source = [System.IO.Path]::GetFullPath((Join-Path $sourceRoot $relative))
        if (-not $source.StartsWith($sourcePrefix, [StringComparison]::OrdinalIgnoreCase) -or $seen.ContainsKey($source)) {
            throw 'Storage-Pfad ist mehrdeutig oder liegt ausserhalb des Quellordners.'
        }
        $seen[$source] = $true
        if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw 'Eine Storage-Datei fehlt im Quellordner.' }
        $cursor = $source
        while ($cursor -and $cursor.StartsWith($sourcePrefix, [StringComparison]::OrdinalIgnoreCase)) {
            if (((Get-Item -LiteralPath $cursor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
                throw 'Verknuepfungen sind fuer Storage-Sicherungen nicht erlaubt.'
            }
            $cursor = [IO.Path]::GetDirectoryName($cursor)
        }
        if ($null -eq $item.size -or (Get-Item -LiteralPath $source).Length -ne [long]$item.size) {
            throw 'Storage-Dateigroesse stimmt nicht mit dem Live-Inventar ueberein.'
        }
        $entries += [pscustomobject]@{ Source = $source; Relative = $relative }
    }

    $manifest = @()
    foreach ($entry in $entries) {
        $destination = Join-Path $DestinationDir $entry.Relative
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($destination)) | Out-Null
        [IO.File]::Copy($entry.Source, $destination, $false)
        $hash = (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash.ToLowerInvariant()
        if ((Get-FileHash -LiteralPath $entry.Source -Algorithm SHA256).Hash.ToLowerInvariant() -ne $hash) {
            throw 'SHA-256 der Storage-Kopie stimmt nicht ueberein.'
        }
        $manifest += [pscustomobject]@{ path = $entry.Relative; sha256 = $hash }
    }
    ConvertTo-Json -InputObject @($manifest) -Depth 4 | Set-Content -LiteralPath (Join-Path (Split-Path -Parent $DestinationDir) 'storage-files-manifest.json') -Encoding UTF8
    Write-Host "Storage-Dateien geprueft und kopiert: $($entries.Count)"
}

function Test-CloseFlowStorageBackup {
    param([Parameter(Mandatory)][string]$BackupDir)
    $root = (Resolve-Path -LiteralPath (Join-Path $BackupDir 'storage-files')).ProviderPath.TrimEnd('\')
    $prefix = $root + '\'
    if (((Get-Item -LiteralPath $root -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Storage-Ordner ist eine Verknuepfung.' }
    $parsedManifest = Get-Content -LiteralPath (Join-Path $BackupDir 'storage-files-manifest.json') -Raw | ConvertFrom-Json
    $manifest = @($parsedManifest | ForEach-Object { $_ })
    if ($manifest.Count -eq 0) { throw 'Storage-Manifest ist leer.' }
    $seen = @{}
    foreach ($entry in $manifest) {
        $relative = [string]$entry.path
        if (-not $relative -or [IO.Path]::IsPathRooted($relative) -or $relative.Split('\') -contains '..' -or $relative.Split('\') -contains '.' -or $entry.sha256 -notmatch '^[0-9a-fA-F]{64}$') { throw 'Ungueltiger Storage-Manifest-Eintrag.' }
        $path = [IO.Path]::GetFullPath((Join-Path $root $relative))
        if (-not $path.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase) -or $seen.ContainsKey($path)) { throw 'Ungueltiger oder doppelter Storage-Pfad.' }
        $seen[$path] = $true
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw 'Storage-Sicherungsdatei fehlt.' }
        $cursor = $path
        while ($cursor -and $cursor.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
            if (((Get-Item -LiteralPath $cursor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Storage-Verknuepfung ist nicht erlaubt.' }
            $cursor = [IO.Path]::GetDirectoryName($cursor)
        }
        if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $entry.sha256) { throw 'Storage-Pruefsumme stimmt nicht ueberein.' }
    }
    Write-Host "OK  Storage-Dateien ($($manifest.Count))"
}
