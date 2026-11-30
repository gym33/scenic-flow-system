# 一键启动（生产模式：单端口 8081）
# 流程：检查 Node/MongoDB -> 安装依赖 -> 构建前端 -> 初始化数据 -> 启动服务 -> 健康检查 -> 打开浏览器
param(
  [switch]$Rebuild,
  [switch]$Reset
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Ok($msg) { Write-Host "    OK  $msg" -ForegroundColor Green }
function Bad($msg) { Write-Host "    !!  $msg" -ForegroundColor Red }

# ---------- 1. Node ----------
Step '检查 Node.js'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
  foreach ($p in @('C:\Program Files\nodejs\node.exe', 'D:\nodejs\node.exe')) {
    if (Test-Path $p) { $node = $p; break }
  }
}
if (-not $node) { Bad '未检测到 Node.js，请安装 Node 18+ 后重试'; Read-Host '按回车退出'; exit 1 }
$nodeVer = & $node -v
Ok "Node $nodeVer ($node)"

$npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
if (-not $npm) {
  foreach ($p in @('C:\Program Files\nodejs\npm.cmd', 'D:\nodejs\npm.cmd')) {
    if (Test-Path $p) { $npm = $p; break }
  }
}
if (-not $npm) { Bad '未检测到 npm（通常随 Node.js 安装）'; Read-Host '按回车退出'; exit 1 }

# ---------- 2. MongoDB ----------
Step '检查 MongoDB（27017）'
$portOpen = Get-NetTCPConnection -State Listen -LocalPort 27017 -ErrorAction SilentlyContinue
if (-not $portOpen) {
  Write-Host '    27017 未监听，尝试启动 MongoDB 服务...' -ForegroundColor DarkGray
  try { Start-Service -Name MongoDB -ErrorAction Stop; Start-Sleep -Seconds 4 }
  catch {
    $mongod = @(
      'C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe',
      'C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe',
      'C:\Program Files\MongoDB\Server\6.0\bin\mongod.exe',
      'D:\MongoDB\Server\8.0\bin\mongod.exe'
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($mongod) {
      $dbPath = Join-Path $root 'mongo-data\db'
      $logPath = Join-Path $root 'mongo-data\mongod.log'
      New-Item -ItemType Directory -Force -Path $dbPath, (Split-Path -Parent $logPath) | Out-Null
      Write-Host "    直接启动 mongod：$mongod" -ForegroundColor DarkGray
      Start-Process -FilePath $mongod -ArgumentList @('--dbpath', "`"$dbPath`"", '--port', '27017', '--bind_ip', '127.0.0.1', '--logpath', "`"$logPath`"", '--logappend') -WindowStyle Hidden
      Start-Sleep -Seconds 6
    }
  }
  $portOpen = Get-NetTCPConnection -State Listen -LocalPort 27017 -ErrorAction SilentlyContinue
}
if (-not $portOpen) {
  Bad 'MongoDB 未启动。请安装 MongoDB Community Server（勾选 Install as a Service），或手动启动后重试'
  Read-Host '按回车退出'; exit 1
}
Ok 'MongoDB 已运行'

# ---------- 3. 后端依赖 ----------
Step '检查后端依赖'
if (-not (Test-Path (Join-Path $backend 'node_modules'))) {
  Push-Location $backend
  & $npm install --no-audit --no-fund --registry https://registry.npmmirror.com
  if ($LASTEXITCODE -ne 0) { Pop-Location; Bad '后端依赖安装失败'; Read-Host '按回车退出'; exit 1 }
  Pop-Location
}
Ok '后端依赖就绪'

# ---------- 4. 前端构建 ----------
Step '检查前端构建产物'
$dist = Join-Path $frontend 'dist'
if ($Rebuild -or -not (Test-Path (Join-Path $dist 'index.html'))) {
  if (-not (Test-Path (Join-Path $frontend 'node_modules'))) {
    Push-Location $frontend
    & $npm install --no-audit --no-fund --registry https://registry.npmmirror.com
    if ($LASTEXITCODE -ne 0) { Pop-Location; Bad '前端依赖安装失败'; Read-Host '按回车退出'; exit 1 }
    Pop-Location
  }
  Push-Location $frontend
  & $npm run build
  $buildCode = $LASTEXITCODE
  Pop-Location
  if ($buildCode -ne 0) { Bad '前端构建失败'; Read-Host '按回车退出'; exit 1 }
  Ok '前端已构建'
} else {
  Ok '使用已有 dist（需要重建请加 -Rebuild）'
}

# ---------- 5. 初始化数据（幂等：已有数据自动跳过） ----------
Step '检查示例数据'
Push-Location $backend
if ($Reset) { & $node 'src/seed/seed.js' --drop } else { & $node 'src/seed/seed.js' }
$seedCode = $LASTEXITCODE
Pop-Location
if ($seedCode -ne 0) { Bad '数据初始化失败'; Read-Host '按回车退出'; exit 1 }
Ok '数据就绪'

# ---------- 6. 启动服务 ----------
Step '启动服务（8081）'
$existing = Get-NetTCPConnection -State Listen -LocalPort 8081 -ErrorAction SilentlyContinue
if ($existing) {
  Write-Host '    8081 已被占用，先停止旧进程...' -ForegroundColor DarkYellow
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match 'server\.js' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2
}
$env:PORT = '8081'
$env:NODE_ENV = 'production'
$logOut = Join-Path $root 'server.log'
$proc = Start-Process -FilePath $node -ArgumentList @("`"$(Join-Path $backend 'src\server.js')`"") `
  -WorkingDirectory $backend -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput $logOut -RedirectStandardError (Join-Path $root 'server.err.log')
Write-Host "    进程 PID=$($proc.Id)，日志：$logOut" -ForegroundColor DarkGray

# ---------- 7. 健康检查 ----------
$healthy = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 1
  try {
    $h = Invoke-RestMethod "http://127.0.0.1:8081/api/health" -TimeoutSec 3
    if ($h.data.ping) { $healthy = $true; break }
  } catch { }
}
if (-not $healthy) {
  Bad '服务启动超时，请查看 server.err.log'
  Read-Host '按回车退出'; exit 1
}
Ok "服务正常（数据库 $($h.data.db)，MongoDB v$($h.data.mongoVersion)）"
Write-Host '    数据量：' -NoNewline
($h.data.counts.PSObject.Properties | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join '  ' | Write-Host

# ---------- 8. 打开浏览器 ----------
$url = 'http://localhost:8081'
Write-Host "`n启动完成：$url  （按 Ctrl+C 不会停止服务，请用 stop.bat）" -ForegroundColor Green
Start-Process $url
