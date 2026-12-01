<#
  start.ps1 - dung server VLS247 tren may Windows nay: mongod + API + web tinh.

    .\start.ps1                  # API 3110, dung mongod dang co (hoac bat mongod 7102)
    .\start.ps1 -Open            # nhu tren + mo browser
    .\start.ps1 -Test            # nhu tren + chay npm test voi env da set
    .\start.ps1 -Stop            # tat API (va mongod do script nay bat)
    .\start.ps1 -MongoUri 'mongodb://127.0.0.1:7102/vls2' -Port 3110

  Moi thu phu thuoc duoc do tu dong: mongod.exe, thu muc db, thu muc font.
  Override bang tham so hoac bien moi truong VLS_MONGOD / VLS_MONGO_DATA / VLS_FONTS_DIR.
#>
[CmdletBinding()]
param(
  [int]$Port = 3110,
  [int]$MongoPort = 7102,
  [string]$MongoUri = '',
  [string]$MongoDataDir = '',
  [string]$MongoExe = '',
  [string]$FontsDir = '',
  [string]$AdminEmail = '',
  [string]$AdminPassword = '',
  [switch]$NoMongo,
  [switch]$Open,
  [switch]$Stop,
  [switch]$Test
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$varDir = Join-Path $root 'var'
$logDir = Join-Path $varDir 'logs'
$null = New-Item -ItemType Directory -Force -Path $logDir
$stateFile = Join-Path $varDir 'started.json'

function Get-PidsOnPort([int]$p) {
  @(Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique)
}

function Test-Port([int]$p) { (Get-PidsOnPort $p).Count -gt 0 }

# Chay 1 lenh nen, tu do log. Dung .cmd + Start-Process (KHONG -RedirectStandard*)
# vi redirect cua PowerShell giu handle cua process con va lam script khong thoat
# khi duoc goi tu pipe/CI.
function Start-Detached([string]$name, [string]$cmdLine) {
  $bat = Join-Path $varDir "$name.cmd"
  Set-Content -Path $bat -Value "@echo off`r`n$cmdLine" -Encoding ASCII
  Start-Process -FilePath $bat -PassThru -WindowStyle Hidden -WorkingDirectory $root
}

if ($Stop) {
  foreach ($p in Get-PidsOnPort $Port) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue; "api: stopped pid $p" }
  if (Test-Path $stateFile) {
    $st = Get-Content $stateFile -Raw | ConvertFrom-Json
    if ($st.mongodPid -and (Get-Process -Id $st.mongodPid -ErrorAction SilentlyContinue)) {
      Stop-Process -Id $st.mongodPid -Force -ErrorAction SilentlyContinue
      "mongod: stopped pid $($st.mongodPid)"
    }
    Remove-Item $stateFile -Force
  }
  return
}

# --- engine bundle (dist/ khong commit duoc vi .gitignore)
$engineCjs = Join-Path $root 'packages\engine\dist\engine.cjs'
if (-not (Test-Path $engineCjs)) {
  "engine: build bundle..."
  & node (Join-Path $root 'packages\engine\build.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'engine build that bai' }
}

# --- mongod
$startedMongod = $null
if (-not $NoMongo) {
  if (Test-Port $MongoPort) {
    "mongod: da chay o $MongoPort"
  } else {
    if (-not $MongoExe) {
      $cands = @($env:VLS_MONGOD, (Join-Path $root 'vendor\mongod.exe'),
        'C:\Users\THHTP\Downloads\vlso247\x\VLSo247\bin\mongod.exe')
      $cmd = Get-Command mongod -ErrorAction SilentlyContinue
      if ($cmd) { $cands += $cmd.Source }
      $MongoExe = $cands | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
    }
    if (-not $MongoExe) { throw 'khong tim thay mongod.exe - truyen -MongoExe <path> hoac -NoMongo' }

    if (-not $MongoDataDir) {
      $cands = @($env:VLS_MONGO_DATA, 'C:\Users\THHTP\vls247\data')
      $MongoDataDir = $cands | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
      if (-not $MongoDataDir) { $MongoDataDir = Join-Path $varDir 'mongo' }
    }
    $null = New-Item -ItemType Directory -Force -Path $MongoDataDir

    Start-Detached 'run-mongod' ('"{0}" --dbpath "{1}" --port {2} --bind_ip 127.0.0.1 > "{3}" 2>&1 < NUL' -f `
      $MongoExe, $MongoDataDir, $MongoPort, (Join-Path $logDir 'mongod.log')) | Out-Null
    for ($i = 0; $i -lt 40 -and -not (Test-Port $MongoPort); $i++) { Start-Sleep -Milliseconds 250 }
    if (-not (Test-Port $MongoPort)) { throw "mongod khong mo duoc $MongoPort (xem var\logs\mongod.log)" }
    $startedMongod = (Get-PidsOnPort $MongoPort)[0]
    "mongod: started pid $startedMongod dbpath $MongoDataDir"
  }
}

# --- fonts (PDF 503 neu thieu)
if (-not $FontsDir) {
  $cands = @($env:VLS_FONTS_DIR, 'C:\Users\THHTP\Downloads\vlso247\x\VLSo247\fonts')
  $FontsDir = $cands | Where-Object {
    $_ -and (Test-Path $_) -and (Get-ChildItem $_ -Recurse -File -Include *.ttf, *.otf -ErrorAction SilentlyContinue)
  } | Select-Object -First 1
}
if (-not $FontsDir) { 'fonts: KHONG thay - PDF se tra 503 (truyen -FontsDir <path>)' }
else { "fonts: $FontsDir" }

# --- API (Start-Process ke thua bien moi truong cua process nay)
if (-not $MongoUri) { $MongoUri = "mongodb://127.0.0.1:$MongoPort/vls2" }
$env:VLS_PORT = "$Port"
$env:VLS_MONGO_URI = $MongoUri
$env:VLS_SKIP_ES = 'true'
if ($FontsDir) { $env:VLS_FONTS_DIR = $FontsDir }
if ($AdminEmail) { $env:VLS_ADMIN_EMAIL = $AdminEmail }
if ($AdminPassword) { $env:VLS_ADMIN_PASSWORD = $AdminPassword }
if ($env:VLS_DATA_DIR) { $null = New-Item -ItemType Directory -Force -Path $env:VLS_DATA_DIR }

foreach ($p in Get-PidsOnPort $Port) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue; "api: restart (killed pid $p)" }

Start-Detached 'run-api' ('"{0}" "packages\api\src\server.mjs" > "{1}" 2>&1 < NUL' -f `
  (Get-Command node).Source, (Join-Path $logDir 'api.log')) | Out-Null

$url = "http://127.0.0.1:$Port"
$ok = $false
for ($i = 0; $i -lt 120; $i++) {
  Start-Sleep -Milliseconds 500
  try { $h = Invoke-RestMethod "$url/health" -TimeoutSec 2; $ok = $true; break } catch { }
}
$apiPid = (Get-PidsOnPort $Port | Select-Object -First 1)
@{ port = $Port; apiPid = $apiPid; mongodPid = $startedMongod; uri = $MongoUri; at = (Get-Date).ToString('s') } |
  ConvertTo-Json | Set-Content -Path $stateFile -Encoding ASCII
if ($ok) { "api: started pid $apiPid" }

if (-not $ok) {
  "api: KHONG len duoc sau 60 s - xem var\logs\api.log" | Write-Error
  Get-Content (Join-Path $logDir 'api.log') -Tail 20 -ErrorAction SilentlyContinue | Write-Error
  exit 1
}

""
"OK  $url"
"    health : ok=$($h.ok) engine=$($h.engine) db=$($h.db)"
"    login  : $(if ($AdminEmail) { $AdminEmail } else { '<tai khoan da co trong DB>' })"
"    stop   : .\start.ps1 -Stop     logs: var\logs\"
"    test   : .\start.ps1 -Test     (chay full test suite voi env nay)"
if ($Open) { Start-Process $url }
if ($Test) {
  ""
  "test: npm test (env da set: VLS_MONGO_URI=$MongoUri, VLS_PORT=$Port)"
  & npm test
  exit $LASTEXITCODE
}
