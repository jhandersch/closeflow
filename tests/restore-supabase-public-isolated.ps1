#requires -Version 5.1
<#
Runs the real public-schema restore script against a disposable PostgreSQL 17
container populated only with synthetic rows. It never connects to a configured
Supabase project or the persistent local Supabase stack.
#>
$ErrorActionPreference = 'Stop'
Import-Module Microsoft.PowerShell.Utility -ErrorAction Stop

$repoRoot = Split-Path -Parent $PSScriptRoot
$restoreScript = Join-Path $repoRoot 'scripts/restore-supabase-public.ps1'
$containerName = 'closeflow-restore-probe-' + [guid]::NewGuid().ToString('N').Substring(0, 12)
$tempRoot = [System.IO.Path]::GetFullPath($env:TEMP).TrimEnd([System.IO.Path]::DirectorySeparatorChar)
$workDir = [System.IO.Path]::GetFullPath((Join-Path $tempRoot ('closeflow-restore-probe-' + [guid]::NewGuid().ToString('N'))))
$backupDir = Join-Path $workDir 'backup'
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
$listener.Start()
$port = $listener.LocalEndpoint.Port
$listener.Stop()

if (-not $workDir.StartsWith($tempRoot + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'Temporary work directory escaped the system temp root.'
}
if ($workDir -match '\s') { throw 'System temp path contains whitespace; restore script would reject it.' }
if (-not (Test-Path -LiteralPath $restoreScript -PathType Leaf)) { throw 'Restore script missing.' }

function Invoke-TestSql([string]$Sql) {
    $result = & docker exec $containerName psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -At -c $Sql
    if ($LASTEXITCODE -ne 0) { throw 'Synthetic PostgreSQL query failed.' }
    return (($result | ForEach-Object { [string]$_ }) -join [System.Environment]::NewLine).Trim()
}

function Assert-RestoreProbeRls {
    $state = Invoke-TestSql "select c.relrowsecurity::text || '|' || (select count(*) from pg_policies where schemaname='public' and tablename='restore_probe' and policyname='restore_probe_read') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='restore_probe';"
    if ($state -ne 'true|1') { throw "Expected RLS enabled with one policy; received '$state'." }
}

function Assert-RestoreProbeVisibility {
    $result = Invoke-TestSql "set role restore_probe_reader; select 'VISIBLE=' || coalesce(string_agg(id::text, ',' order by id), '') from public.restore_probe; reset role;"
    $visibleLine = @($result -split "`r?`n" | Where-Object { $_ -like 'VISIBLE=*' } | Select-Object -First 1)
    $visibleIds = if ($visibleLine.Count -eq 1) { $visibleLine[0] -replace '^VISIBLE=', '' } else { '' }
    if ($visibleIds -ne '1') { throw "Expected the RLS reader to see only row 1; received '$visibleIds'." }
}

function Invoke-PublicRestore {
    $env:PGPASSWORD = 'postgres'
    & $restoreScript -DbHost 'host.docker.internal' -DbPort "$port" -DbUser 'postgres' -BackupDir $backupDir -ConfirmRef 'postgres'
}

try {
    New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

    & docker run --detach --rm --name $containerName --env 'POSTGRES_PASSWORD=postgres' --publish "$($port):5432" postgres:17 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not start disposable postgres:17 container.' }

    $ready = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        & docker exec $containerName pg_isready -q -U postgres -d postgres 2>$null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw 'Disposable PostgreSQL container did not become ready within 60 seconds.' }
    Start-Sleep -Seconds 2
    Invoke-TestSql 'select 1;' | Out-Null

    Invoke-TestSql "create role restore_probe_reader nologin; grant usage on schema public to restore_probe_reader; create table public.restore_probe (id integer primary key, payload text not null); alter table public.restore_probe enable row level security; create policy restore_probe_read on public.restore_probe for select to restore_probe_reader using (id = 1); grant select on public.restore_probe to restore_probe_reader; insert into public.restore_probe values (1,'synthetic-alpha'),(2,'synthetic-beta');" | Out-Null
    $dumpLines = & docker exec $containerName pg_dump -U postgres -d postgres --format=plain --no-owner --schema=public
    if ($LASTEXITCODE -ne 0) { throw 'Could not produce the synthetic public schema dump.' }
    [System.IO.File]::WriteAllLines((Join-Path $backupDir 'public.sql'), [string[]]$dumpLines, [System.Text.UTF8Encoding]::new($false))

    foreach ($name in @('auth-data.sql', 'storage-metadata.sql', 'migrations-ledger.sql')) {
        [System.IO.File]::WriteAllText((Join-Path $backupDir $name), ('-- Synthetic placeholder; not consumed by public-only restore.' + [System.Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))
    }
    $manifest = foreach ($name in @('public.sql', 'auth-data.sql', 'storage-metadata.sql', 'migrations-ledger.sql')) {
        $hash = (Get-FileHash -LiteralPath (Join-Path $backupDir $name) -Algorithm SHA256).Hash.ToLowerInvariant()
        "$hash  $name"
    }
    [System.IO.File]::WriteAllLines((Join-Path $backupDir 'SHA256SUMS.txt'), [string[]]$manifest, [System.Text.UTF8Encoding]::new($false))

    Invoke-TestSql "insert into public.restore_probe values (3,'synthetic-extra-after-backup');" | Out-Null
    Assert-RestoreProbeRls
    Assert-RestoreProbeVisibility
    $mismatchRejected = $false
    try {
        Invoke-PublicRestore
    } catch {
        if ($_.Exception.Message -notlike '*Live-Daten weichen vom Backup ab*') { throw }
        $mismatchRejected = $true
    }
    if (-not $mismatchRejected) { throw 'Restore did not reject the changed row count.' }
    if ((Invoke-TestSql 'select count(*) from public.restore_probe;') -ne '3') { throw 'Mismatch rejection changed the synthetic target.' }
    Assert-RestoreProbeRls
    Assert-RestoreProbeVisibility
    Write-Host 'PASS mismatched row counts are rejected without changing the target'

    Invoke-TestSql 'delete from public.restore_probe where id = 3;' | Out-Null
    Invoke-PublicRestore
    Assert-RestoreProbeRls
    Assert-RestoreProbeVisibility
    $rows = Invoke-TestSql "select id || '|' || payload from public.restore_probe order by id;"
    if ($rows -ne "1|synthetic-alpha$([System.Environment]::NewLine)2|synthetic-beta") { throw 'Restored synthetic rows do not match the backup.' }
    Write-Host 'PASS matching synthetic backup restores public schema, rows, RLS, and policy'
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    & docker stop $containerName *> $null
    Remove-Item -LiteralPath $workDir -Recurse -Force -ErrorAction SilentlyContinue
}
