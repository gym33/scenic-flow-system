# 开发模式：后端 3000（热重载）+ 前端 5173（Vite HMR）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
$npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
if (-not $node -or -not $npm) { Write-Host '未检测到 Node.js / npm' -ForegroundColor Red; exit 1 }

if (-not (Test-Path (Join-Path $backend 'node_modules'))) {
  Push-Location $backend; & $npm install --no-audit --no-fund; Pop-Location
}
if (-not (Test-Path (Join-Path $frontend 'node_modules'))) {
  Push-Location $frontend; & $npm install --no-audit --no-fund; Pop-Location
}

Write-Host '启动后端 http://localhost:3000 ...' -ForegroundColor Cyan
Start-Process -FilePath $node -ArgumentList @('--watch', "`"$(Join-Path $backend 'src\server.js')`"") -WorkingDirectory $backend -WindowStyle Normal

Start-Sleep -Seconds 2
Write-Host '启动前端 http://localhost:5173 ...' -ForegroundColor Cyan
Start-Process -FilePath $npm -ArgumentList @('run', 'dev') -WorkingDirectory $frontend -WindowStyle Normal

Start-Sleep -Seconds 5
Write-Host '开发环境已启动：http://localhost:5173' -ForegroundColor Green
Start-Process 'http://localhost:5173'
