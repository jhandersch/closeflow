# Isolated certificate verification test using the already installed Postgres image.
# No host port, external connection, database password or image download is needed.
#requires -Version 5.1
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '../scripts/closeflow-db-tls.ps1')
$name = 'closeflow-tls-' + [guid]::NewGuid().ToString('N')
$directory = Join-Path ([System.IO.Path]::GetTempPath()) $name
$previousMode = $env:PGSSLMODE
$previousRoot = $env:PGSSLROOTCERT
$created = $false

function Invoke-CloseFlowTestDocker([string[]]$Arguments) {
    $result = & docker.exe @Arguments 2>$null
    if ($LASTEXITCODE -ne 0) { throw "Local Docker $($Arguments[0]) failed." }
    return ($result -join [Environment]::NewLine).Trim()
}

try {
    New-Item -ItemType Directory -Path $directory | Out-Null
    Invoke-CloseFlowTestDocker @('run','--detach','--pull=never','--network','none','--name',$name,
        '--env','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17') | Out-Null
    $created = $true
    $deadline = (Get-Date).AddSeconds(60)
    do {
        try { $ready = (Invoke-CloseFlowTestDocker @('exec',$name,'pg_isready','-U','postgres')) -match 'accepting' }
        catch { $ready = $false }
        if (-not $ready) { Start-Sleep -Milliseconds 500 }
    } until ($ready -or (Get-Date) -gt $deadline)
    if (-not $ready) { throw 'Local Postgres did not start.' }

    Invoke-CloseFlowTestDocker @('exec',$name,'openssl','req','-x509','-newkey','rsa:2048',
        '-nodes','-keyout','/tmp/closeflow-server.key','-out','/tmp/closeflow-server.crt',
        '-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost') | Out-Null
    Invoke-CloseFlowTestDocker @('exec',$name,'chown','postgres:postgres','/tmp/closeflow-server.key') | Out-Null
    Invoke-CloseFlowTestDocker @('exec',$name,'chmod','600','/tmp/closeflow-server.key') | Out-Null
    foreach ($sql in @("alter system set ssl_cert_file = '/tmp/closeflow-server.crt'",
        "alter system set ssl_key_file = '/tmp/closeflow-server.key'", 'alter system set ssl = on')) {
        Invoke-CloseFlowTestDocker @('exec',$name,'psql','-U','postgres','-v','ON_ERROR_STOP=1','-c',$sql) | Out-Null
    }
    Invoke-CloseFlowTestDocker @('restart',$name) | Out-Null
    $deadline = (Get-Date).AddSeconds(60)
    do {
        try { $ready = (Invoke-CloseFlowTestDocker @('exec',$name,'pg_isready','-U','postgres')) -match 'accepting' }
        catch { $ready = $false }
        if (-not $ready) { Start-Sleep -Milliseconds 500 }
    } until ($ready -or (Get-Date) -gt $deadline)
    if (-not $ready) { throw 'TLS Postgres did not start.' }
    $certificate = Join-Path $directory 'server.crt'
    Invoke-CloseFlowTestDocker @('cp',($name + ':/tmp/closeflow-server.crt'),$certificate) | Out-Null
    $mount = Set-CloseFlowDatabaseTls -DatabaseHost 'db.example.invalid' -RootCertificate $certificate
    $base = @('run','--rm','--pull=never','--network',"container:$name",
        '--env','PGSSLMODE','--env','PGSSLROOTCERT','--mount',$mount,'postgres:17','psql','-At','-v','ON_ERROR_STOP=1')
    $query = 'select ssl from pg_stat_ssl where pid=pg_backend_pid()'
    $good = Invoke-CloseFlowTestDocker ($base + @('-d','host=localhost port=5432 user=postgres dbname=postgres','-c',$query))
    if ($good -ne 't') { throw 'Verified TLS connection was not established.' }
    # Backup and restore use cmd.exe for binary redirection.
    $command = 'docker run --rm --pull=never --network container:{0} --env PGSSLMODE --env PGSSLROOTCERT --mount "{1}" postgres:17 psql -At -d "host=localhost port=5432 user=postgres dbname=postgres" -c "select 1"' -f $name, $mount
    $throughCmd = & cmd.exe /c $command
    if ($LASTEXITCODE -ne 0 -or ($throughCmd -join '').Trim() -ne '1') { throw 'TLS through cmd.exe failed.' }
    & docker.exe @base '-d' 'host=wrong.invalid hostaddr=127.0.0.1 port=5432 user=postgres dbname=postgres' '-c' $query 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { throw 'A mismatched hostname was accepted.' }
    $env:PGSSLROOTCERT = '/etc/ssl/certs/ca-certificates.crt'
    & docker.exe @base '-d' 'host=localhost port=5432 user=postgres dbname=postgres' '-c' $query 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { throw 'An untrusted certificate was accepted.' }
    Write-Output 'PASS verified TLS, hostname mismatch and untrusted CA rejection'
} finally {
    if ($created) { & docker.exe rm --force --volumes $name 2>$null | Out-Null }
    $env:PGSSLMODE = $previousMode
    $env:PGSSLROOTCERT = $previousRoot
    if (Test-Path -LiteralPath (Join-Path $directory 'server.crt')) {
        Remove-Item -LiteralPath (Join-Path $directory 'server.crt') -Force
    }
    if (Test-Path -LiteralPath $directory) { [System.IO.Directory]::Delete($directory) }
}
