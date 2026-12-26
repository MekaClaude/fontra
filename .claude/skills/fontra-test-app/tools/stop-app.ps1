# Stop the app that start-app.ps1 started in this -Out folder, and nothing else.
param([Parameter(Mandatory)][string]$Out)
$run = Get-Content "$Out\run.json" -Raw | ConvertFrom-Json
'exit' | Out-File -Encoding ascii "$Out\cmd.txt"
$app = Get-Process -Id $run.pid -ErrorAction SilentlyContinue
if (-not $app) { 'already closed'; return }
if ($app.Path -ne $run.exe) { "process $($run.pid) is something else now, left alone"; return }
# Children first: the font server is one
Get-CimInstance Win32_Process -Filter "ParentProcessId=$($run.pid)" |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Stop-Process -Id $run.pid -Force
"stopped $($run.pid)"
