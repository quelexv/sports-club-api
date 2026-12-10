[CmdletBinding()]
param([switch]$OpenBrowser)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$postgresBin = if ($env:POSTGRES_BIN) { $env:POSTGRES_BIN } else { 'C:\Program Files\PostgreSQL\19\bin' }
$initdb = Join-Path $postgresBin 'initdb.exe'
$pgctl = Join-Path $postgresBin 'pg_ctl.exe'
$pgIsReady = Join-Path $postgresBin 'pg_isready.exe'
$psql = Join-Path $postgresBin 'psql.exe'
$createdb = Join-Path $postgresBin 'createdb.exe'
$data = Join-Path $project '.local-postgres'
$envFile = Join-Path $project '.env'
$pgLog = Join-Path $project '.local-postgres.log'
$setupMarker = Join-Path $project '.local-setup-complete'

foreach ($file in @($initdb, $pgctl, $pgIsReady, $psql, $createdb)) {
  if (-not (Test-Path -LiteralPath $file)) { throw "PostgreSQL not found: $file. Install PostgreSQL 19 or set POSTGRES_BIN." }
}
Set-Location -LiteralPath $project

try {
  $existingSite = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/' -TimeoutSec 2
  if ($existingSite.StatusCode -eq 200 -and $existingSite.Content -match 'Sports Clubs') {
    Write-Host 'Site is already running at http://localhost:3000'
    if ($OpenBrowser) { Start-Process 'http://localhost:3000' }
    exit 0
  }
  throw 'Port 3000 is used by another program. Close it and try again.'
} catch [System.Net.WebException] {
  if ($_.Exception.Response) { throw 'Port 3000 is used by another program. Close it and try again.' }
}

if (-not (Test-Path -LiteralPath (Join-Path $data 'PG_VERSION'))) {
  Write-Host 'Creating a local PostgreSQL cluster for the demo...'
  & $initdb -D $data -U postgres -E UTF8 --auth-local=trust --auth-host=trust | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'Could not create local PostgreSQL cluster.' }
  Add-Content -LiteralPath (Join-Path $data 'postgresql.conf') -Value "`nlisten_addresses = '127.0.0.1'`nport = 5433`n"
}

& $pgctl -D $data status *> $null
if ($LASTEXITCODE -ne 0) {
  & $pgIsReady -h 127.0.0.1 -p 5433 -q
  if ($LASTEXITCODE -eq 0) {
    throw 'PostgreSQL from another project folder already uses port 5433. Start the site from that folder instead.'
  }
  Write-Host 'Starting PostgreSQL on 127.0.0.1:5433...'
  Start-Process -FilePath $pgctl -ArgumentList "-D `"$data`" -l `"$pgLog`" -w start" -WindowStyle Hidden | Out-Null
  $ready = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    & $pgIsReady -h 127.0.0.1 -p 5433 -q
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $ready) { throw "Could not start PostgreSQL. Check $pgLog" }
}

$databaseExists = & $psql -h 127.0.0.1 -p 5433 -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'sports_clubs'"
if ($LASTEXITCODE -ne 0) { throw 'Could not connect to local PostgreSQL.' }
if ([string]$databaseExists -ne '1') {
  & $createdb -h 127.0.0.1 -p 5433 -U postgres sports_clubs
  if ($LASTEXITCODE -ne 0) { throw 'Could not create the sports_clubs database.' }
}

if (-not (Test-Path -LiteralPath $envFile)) {
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $secretBytes = New-Object byte[] 32
  $passwordBytes = New-Object byte[] 16
  $rng.GetBytes($secretBytes)
  $rng.GetBytes($passwordBytes)
  $secret = -join ($secretBytes | ForEach-Object { $_.ToString('x2') })
  $adminPassword = -join ($passwordBytes | ForEach-Object { $_.ToString('x2') })
  $rng.Dispose()
  @"
DATABASE_URL="postgresql://postgres@127.0.0.1:5433/sports_clubs?schema=public"
JWT_SECRET="$secret"
PORT=3000
SEED_ADMIN_EMAIL="admin@example.test"
SEED_ADMIN_PASSWORD="$adminPassword"
"@ | Set-Content -LiteralPath $envFile -Encoding ascii
  Write-Host 'Created .env with a unique admin password. This file is ignored by Git.'
}

$dependenciesReady = (Test-Path -LiteralPath (Join-Path $project 'node_modules\express\index.js')) -and
  (Test-Path -LiteralPath (Join-Path $project 'node_modules\@prisma\client\package.json'))
if (-not (Test-Path -LiteralPath $setupMarker) -or -not $dependenciesReady) {
  if (-not $dependenciesReady) {
    Write-Host 'Installing missing Node.js dependencies...'
    npm install
    if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
  }
  npm run db:generate
  if ($LASTEXITCODE -ne 0) { throw 'Prisma generation failed.' }
  npx prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { throw 'Database migration failed.' }
  npm run db:seed
  if ($LASTEXITCODE -ne 0) { throw 'Admin seed failed.' }
  npm run db:demo
  if ($LASTEXITCODE -ne 0) { throw 'Demo seed failed.' }
  Set-Content -LiteralPath $setupMarker -Value 'Ready' -Encoding ascii
}
Write-Host ''
Write-Host 'Site: http://localhost:3000'
Write-Host 'Admin: admin@example.test. The password is in .env.'
Write-Host 'To stop the server, press Ctrl+C. To restart later, open start-site.cmd.'
if ($OpenBrowser) {
  $browserHelper = Join-Path $PSScriptRoot 'open-browser.ps1'
  Start-Process -FilePath 'powershell.exe' -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$browserHelper`"" -WindowStyle Hidden | Out-Null
}
npm start
if ($LASTEXITCODE -ne 0) { throw "Server exited with code $LASTEXITCODE. Read the error above." }
