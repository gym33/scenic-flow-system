# 数据初始化：默认幂等（已有数据跳过），-Reset 清库重灌
param([switch]$Reset)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { Write-Host '未检测到 Node.js' -ForegroundColor Red; exit 1 }

Push-Location $backend
if ($Reset) { & $node 'src/seed/seed.js' --drop } else { & $node 'src/seed/seed.js' }
Pop-Location
