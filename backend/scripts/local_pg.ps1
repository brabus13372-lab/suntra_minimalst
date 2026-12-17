param(
    [ValidateSet('init', 'start', 'stop', 'status')]
    [string]$Action = 'status'
)

$ErrorActionPreference = 'Stop'

$PgBin = 'C:\Program Files\PostgreSQL\17\bin'
$InitDb = Join-Path $PgBin 'initdb.exe'
$PgCtl = Join-Path $PgBin 'pg_ctl.exe'
$CreateDb = Join-Path $PgBin 'createdb.exe'
$PgIsReady = Join-Path $PgBin 'pg_isready.exe'
$Psql = Join-Path $PgBin 'psql.exe'

$WorkspaceRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$DataDir = Join-Path $WorkspaceRoot '.local-pgdata'
$LogFile = Join-Path $DataDir 'postgres.log'
$Port = 55432
$PgUser = 'postgres'
$DbName = 'suntra'

function Assert-PgTools {
    foreach ($exe in @($InitDb, $PgCtl, $CreateDb, $PgIsReady, $Psql)) {
        if (-not (Test-Path $exe)) {
            throw "PostgreSQL 17 binary not found: $exe"
        }
    }
}

function Invoke-Init {
    $pgVersionFile = Join-Path $DataDir 'PG_VERSION'
    if (Test-Path $pgVersionFile) {
        Write-Host "Cluster already initialized at $DataDir"
        return
    }

    if (-not (Test-Path $DataDir)) {
        New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
    }

    Write-Host "Initializing PostgreSQL 17 cluster at $DataDir..."
    & $InitDb -D $DataDir -U $PgUser -A trust -E UTF8 --no-locale
    if ($LASTEXITCODE -ne 0) {
        throw "initdb failed with exit code $LASTEXITCODE"
    }

    $confPath = Join-Path $DataDir 'postgresql.conf'
    Add-Content -Path $confPath -Value @"

# Suntra local dev overrides
listen_addresses = '127.0.0.1'
port = $Port
unix_socket_directories = ''
"@
    Write-Host "PostgreSQL cluster initialized on port $Port."
}

function Ensure-Database {
    $exists = & $Psql -h 127.0.0.1 -p $Port -U $PgUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$DbName'"
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to query pg_database via psql (exit code $LASTEXITCODE)"
    }
    if (("$exists").Trim() -ne '1') {
        Write-Host "Creating database '$DbName'..."
        & $CreateDb -h 127.0.0.1 -p $Port -U $PgUser -E UTF8 $DbName
        if ($LASTEXITCODE -ne 0) {
            throw "createdb failed with exit code $LASTEXITCODE"
        }
    } else {
        Write-Host "Database '$DbName' already exists."
    }
}

function Invoke-Start {
    $pgVersionFile = Join-Path $DataDir 'PG_VERSION'
    if (-not (Test-Path $pgVersionFile)) {
        Invoke-Init
    }

    & $PgIsReady -h 127.0.0.1 -p $Port -U $PgUser -q
    if ($LASTEXITCODE -eq 0) {
        Write-Host "PostgreSQL is already running on 127.0.0.1:$Port"
        Ensure-Database
        return
    }

    Write-Host "Starting PostgreSQL on 127.0.0.1:$Port..."
    & $PgCtl -D $DataDir -l $LogFile -o "-p $Port" -w start
    if ($LASTEXITCODE -ne 0) {
        throw "pg_ctl start failed with exit code $LASTEXITCODE"
    }

    Ensure-Database
    Write-Host "PostgreSQL is running on 127.0.0.1:$Port (database: $DbName)."
}

function Invoke-Stop {
    $pgVersionFile = Join-Path $DataDir 'PG_VERSION'
    if (-not (Test-Path $pgVersionFile)) {
        Write-Host "No cluster found at $DataDir"
        return
    }

    & $PgCtl -D $DataDir -m fast -w stop
    if ($LASTEXITCODE -ne 0) {
        Write-Host "pg_ctl stop returned exit code $LASTEXITCODE (cluster may already be stopped)."
    } else {
        Write-Host "PostgreSQL stopped."
    }
}

function Invoke-Status {
    $pgVersionFile = Join-Path $DataDir 'PG_VERSION'
    if (-not (Test-Path $pgVersionFile)) {
        Write-Host "Uninitialized: $DataDir"
        exit 1
    }

    & $PgCtl -D $DataDir status
    $ctlExit = $LASTEXITCODE
    & $PgIsReady -h 127.0.0.1 -p $Port -U $PgUser
    if ($ctlExit -ne 0 -or $LASTEXITCODE -ne 0) {
        exit 1
    }
}

Assert-PgTools

switch ($Action) {
    'init' { Invoke-Init }
    'start' { Invoke-Start }
    'stop' { Invoke-Stop }
    'status' { Invoke-Status }
}
