# 停止后台服务（只停本项目的 node 进程，不影响 MongoDB 服务）
$killed = 0
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -match 'scenic-flow-system' -or $_.CommandLine -match 'server\.js' } |
  ForEach-Object {
    Write-Host "停止 PID=$($_.ProcessId)" -ForegroundColor Yellow
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    $killed++
  }
if ($killed -eq 0) { Write-Host '没有正在运行的项目进程' -ForegroundColor Gray }
else { Write-Host "已停止 $killed 个进程" -ForegroundColor Green }
