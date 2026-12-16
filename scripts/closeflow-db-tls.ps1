# Configure libpq in the Docker client. Remote connections verify the
# certificate chain and hostname using the Supabase database CA.
function Set-CloseFlowDatabaseTls {
    param(
        [Parameter(Mandatory)][string]$DatabaseHost,
        [string]$RootCertificate
    )

    if ($DatabaseHost -in @('localhost', '127.0.0.1', 'host.docker.internal')) {
        $env:PGSSLMODE = 'disable'
        Remove-Item Env:PGSSLROOTCERT -ErrorAction SilentlyContinue
        return ''
    }

    if (-not $RootCertificate) { $RootCertificate = $env:CLOSEFLOW_DB_ROOT_CERT }
    if (-not $RootCertificate -or -not (Test-Path -LiteralPath $RootCertificate -PathType Leaf)) {
        throw 'Fuer entfernte Datenbanken -DbRootCertificate oder CLOSEFLOW_DB_ROOT_CERT mit dem Supabase-CA-Zertifikat angeben.'
    }
    $resolved = (Resolve-Path -LiteralPath $RootCertificate).ProviderPath
    # Docker --mount uses commas and the existing dump scripts use cmd.exe.
    if ($resolved -match '[,%"!&|<>^\r\n]') {
        throw 'Der Zertifikatspfad enthaelt fuer Docker ungeeignete Zeichen.'
    }
    if (-not [System.IO.File]::ReadAllText($resolved).Contains('-----BEGIN CERTIFICATE-----')) {
        throw 'Das Datenbank-CA-Zertifikat muss im PEM-Format vorliegen.'
    }
    $env:PGSSLMODE = 'verify-full'
    $env:PGSSLROOTCERT = '/run/closeflow-db-ca.crt'
    return ('type=bind,source={0},target=/run/closeflow-db-ca.crt,readonly' -f $resolved)
}
