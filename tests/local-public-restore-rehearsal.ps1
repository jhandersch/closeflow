# Exercise the real public restore script against a disposable Postgres container.
# The fixture contains only synthetic data. No images are downloaded.
#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$name = 'closeflow-restore-' + [guid]::NewGuid().ToString('N')
$directory = Join-Path ([System.IO.Path]::GetTempPath()) $name
$previousPassword = $env:PGPASSWORD
$previousMode = $env:PGSSLMODE
$previousRoot = $env:PGSSLROOTCERT
$created = $false

function Invoke-CloseFlowRestoreDocker([string[]]$Arguments) {
    $result = & docker.exe @Arguments 2>$null
    if ($LASTEXITCODE -ne 0) { throw "Local Docker $($Arguments[0]) failed." }
    return ($result -join [Environment]::NewLine).Trim()
}

function Export-CloseFlowFixtureDump([string]$Destination, [string[]]$Arguments) {
    $start = New-Object System.Diagnostics.ProcessStartInfo
    $start.FileName = 'docker.exe'
    $start.Arguments = ($Arguments -join ' ')
    $start.UseShellExecute = $false
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $process = [System.Diagnostics.Process]::Start($start)
    $file = [System.IO.File]::Create($Destination)
    try {
        $process.StandardOutput.BaseStream.CopyTo($file)
        $process.WaitForExit()
        if ($process.ExitCode -ne 0) { throw 'Fixture dump failed.' }
    } finally {
        $file.Dispose()
        $process.Dispose()
    }
}

try {
    New-Item -ItemType Directory -Path $directory | Out-Null
    Invoke-CloseFlowRestoreDocker @('run','--detach','--pull=never','--name',$name,
        '--publish','127.0.0.1::5432','--env','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17') | Out-Null
    $created = $true
    $deadline = (Get-Date).AddSeconds(60)
    do {
        try { $ready = (Invoke-CloseFlowRestoreDocker @('exec',$name,'pg_isready','-h','127.0.0.1','-U','postgres')) -match 'accepting' }
        catch { $ready = $false }
        if (-not $ready) { Start-Sleep -Milliseconds 500 }
    } until ($ready -or (Get-Date) -gt $deadline)
    if (-not $ready) { throw 'Local Postgres did not start.' }
    $binding = Invoke-CloseFlowRestoreDocker @('port',$name,'5432/tcp')
    if ($binding -notmatch '^127\.0\.0\.1:(\d+)$') { throw 'Postgres must bind to loopback.' }
    $port = $Matches[1]
    $fixture = @'
create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create table public.workspaces (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  label text not null
);
alter table public.workspaces enable row level security;
create policy workspace_owner on public.workspaces for select to authenticated using (owner_id = auth.uid());
grant usage on schema auth to authenticated;
grant select on public.workspaces to authenticated;
create function public.on_fixture_user() returns trigger language plpgsql as $$
begin return new; end;
$$;
create trigger fixture_user_created after insert on auth.users
for each row execute function public.on_fixture_user();
insert into auth.users values ('11111111-1111-4111-8111-111111111111');
insert into public.workspaces values
 ('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','synthetic');
'@
    $fixture | & docker.exe exec -i $name psql -U postgres -v ON_ERROR_STOP=1 -q 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not create synthetic fixture.' }
    Export-CloseFlowFixtureDump (Join-Path $directory 'public.sql') @('exec',$name,'pg_dump','-U','postgres',
        '--format=plain','--no-owner','--no-privileges','--schema=public')
    $env:PGPASSWORD = 'local-fixture'
    $timer = [System.Diagnostics.Stopwatch]::StartNew()
    $restoreArguments = @{ DbHost = 'host.docker.internal'; DbPort = $port; DbUser = 'postgres'; BackupDir = $directory; ConfirmRef = 'postgres' }
    & (Join-Path $PSScriptRoot '../scripts/restore-supabase-public.ps1') @restoreArguments
    $timer.Stop()
    $check = Invoke-CloseFlowRestoreDocker @('exec',$name,'psql','-U','postgres','-At','-v','ON_ERROR_STOP=1','-c',
        "select (select count(*) from public.workspaces)=1 and (select relrowsecurity from pg_class where oid='public.workspaces'::regclass) and has_table_privilege('authenticated','public.workspaces','select') and exists(select 1 from pg_trigger where tgname='fixture_user_created' and not tgisinternal)")
    if ($check -ne 't') { throw 'Restored rows, grants, RLS or auth trigger did not match.' }
    Write-Output ("PASS local public restore, rows, grants, RLS and trigger ({0:N2}s)" -f $timer.Elapsed.TotalSeconds)
} finally {
    if ($created) { & docker.exe rm --force --volumes $name 2>$null | Out-Null }
    $env:PGPASSWORD = $previousPassword
    $env:PGSSLMODE = $previousMode
    $env:PGSSLROOTCERT = $previousRoot
    foreach ($file in @('public.sql','pre-restore-public.sql','pre-restore-privileges.sql')) {
        $path = Join-Path $directory $file
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Force }
    }
    if (Test-Path -LiteralPath $directory) { [System.IO.Directory]::Delete($directory) }
}
