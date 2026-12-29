# Disposable, offline Docker harness for the recovery limits HTTP test.
$ErrorActionPreference = 'Stop'
function New-TestHex([int]$Bytes) {
  [Convert]::ToHexString([System.Security.Cryptography.RandomNumberGenerator]::GetBytes($Bytes)).ToLowerInvariant()
}
function Invoke-TestDocker([string[]]$Arguments) {
  $result = & docker.exe @Arguments 2>$null
  if ($LASTEXITCODE -ne 0) { throw "Local Docker $($Arguments[0]) failed." }
  ($result -join "`n").Trim()
}
$suffix = New-TestHex 6
$network = "closeflow-recovery-$suffix"
$dbName = "$network-db"
$authName = "$network-auth"
$dbPassword = New-TestHex 24
$authPassword = New-TestHex 24
$jwtSecret = New-TestHex 32
$networkCreated = $false
$dbCreated = $false
$authCreated = $false
try {
  Invoke-TestDocker @('network','create',$network) | Out-Null
  $networkCreated = $true
  $dbCreated = $true
  Invoke-TestDocker @('run','--detach','--pull=never','--name',$dbName,'--network',$network,
    '--env',"POSTGRES_PASSWORD=$dbPassword",'--env','POSTGRES_DB=postgres','postgres:17') | Out-Null
  $deadline = (Get-Date).AddSeconds(60)
  do {
    try { $ready = (Invoke-TestDocker @('exec',$dbName,'pg_isready','-U','postgres')) -match 'accepting' } catch { $ready = $false }
    if (!$ready) { Start-Sleep -Milliseconds 500 }
  } until ($ready -or (Get-Date) -gt $deadline)
  if (!$ready) { throw 'Local Postgres did not start.' }
  $sql = "CREATE ROLE supabase_admin NOLOGIN CREATEROLE; CREATE ROLE supabase_auth_admin LOGIN PASSWORD '$authPassword' CREATEROLE NOINHERIT; CREATE ROLE authenticator LOGIN PASSWORD '$(New-TestHex 24)' NOINHERIT; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; GRANT anon, authenticated, service_role TO authenticator; CREATE SCHEMA auth AUTHORIZATION supabase_admin; ALTER ROLE supabase_auth_admin SET search_path TO auth; GRANT ALL ON SCHEMA auth TO supabase_auth_admin; GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role; GRANT CREATE ON SCHEMA public TO supabase_auth_admin;"
  Invoke-TestDocker @('exec',$dbName,'psql','-U','postgres','-d','postgres','-c',$sql) | Out-Null
  $authCreated = $true
  Invoke-TestDocker @('run','--detach','--pull=never','--name',$authName,'--network',$network,
    '--publish','127.0.0.1::9999','--env','GOTRUE_API_HOST=0.0.0.0','--env','GOTRUE_API_PORT=9999',
    '--env','API_EXTERNAL_URL=http://127.0.0.1:9999','--env','GOTRUE_DB_DRIVER=postgres',
    '--env',"GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:${authPassword}@${dbName}:5432/postgres?sslmode=disable",
    '--env','GOTRUE_DB_DB_NAMESPACE=auth','--env',"GOTRUE_JWT_SECRET=$jwtSecret",'--env','GOTRUE_JWT_ADMIN_ROLES=service_role',
    '--env','GOTRUE_JWT_AUD=authenticated','--env','GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated','--env','GOTRUE_JWT_EXP=3600',
    '--env','GOTRUE_SITE_URL=http://127.0.0.1:3000','--env','GOTRUE_EXTERNAL_EMAIL_ENABLED=true','--env','GOTRUE_EXTERNAL_PHONE_ENABLED=false',
    '--env','GOTRUE_MAILER_AUTOCONFIRM=true','--env','GOTRUE_MAILER_OTP_EXP=2','--env','GOTRUE_RATE_LIMIT_HEADER=X-Forwarded-For',
    '--env','GOTRUE_RATE_LIMIT_EMAIL_SENT=1000','public.ecr.aws/supabase/gotrue:v2.199.0') | Out-Null
  $binding = Invoke-TestDocker @('port',$authName,'9999/tcp')
  if ($binding -notmatch '^127\.0\.0\.1:(\d+)$') { throw 'Auth must bind only to loopback.' }
  $port = $Matches[1]
  $url = "http://127.0.0.1:$port"
  $deadline = (Get-Date).AddSeconds(60)
  do {
    try { $ready = (Invoke-WebRequest -Uri "$url/health" -TimeoutSec 2).StatusCode -eq 200 } catch { $ready = $false }
    if (!$ready) { Start-Sleep -Milliseconds 500 }
  } until ($ready -or (Get-Date) -gt $deadline)
  if (!$ready) { throw 'Local GoTrue did not start.' }
  $env:CLOSEFLOW_LOCAL_AUTH_ISOLATED = '1'
  $env:CLOSEFLOW_ISOLATED_AUTH_URL = $url
  $env:CLOSEFLOW_ISOLATED_AUTH_JWT_SECRET = $jwtSecret
  & node.exe (Join-Path $PSScriptRoot 'local-auth-recovery-limits.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'Local Auth recovery checks failed.' }
} catch {
  if ($authCreated) {
    $state = & docker.exe inspect --format '{{.State.Status}} exit={{.State.ExitCode}}' $authName 2>$null
    Write-Output "Auth container state: $state"
    $diagnostics = (& docker.exe logs --tail 30 $authName 2>&1 | ForEach-Object { "$_" }) -join "`n"
    $diagnostics = $diagnostics -replace '(?i)postgres(?:ql)?://[^\s"'']+', 'postgres://[redacted]'
    $diagnostics = $diagnostics -replace '\b[0-9a-fA-F]{24,}\b', '[redacted]'
    $diagnostics = $diagnostics -replace '\beyJ[A-Za-z0-9_.-]+', '[redacted]'
    $diagnostics -split "`n" | Where-Object { $_ -match '(?i)error|fatal|panic|invalid|failed' } | Select-Object -Last 4 | ForEach-Object { Write-Output ("Auth diagnostic: " + $_.Substring(0, [Math]::Min(250, $_.Length))) }
  }
  throw
} finally {
  Remove-Item Env:CLOSEFLOW_LOCAL_AUTH_ISOLATED,Env:CLOSEFLOW_ISOLATED_AUTH_URL,Env:CLOSEFLOW_ISOLATED_AUTH_JWT_SECRET -ErrorAction SilentlyContinue
  if ($authCreated) { & docker.exe rm --force --volumes $authName 2>$null | Out-Null }
  if ($dbCreated) { & docker.exe rm --force --volumes $dbName 2>$null | Out-Null }
  if ($networkCreated) { & docker.exe network rm $network 2>$null | Out-Null }
}
