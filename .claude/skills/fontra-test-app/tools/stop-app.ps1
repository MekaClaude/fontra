# Stop the app that start-app.ps1 started in this -Out folder, and nothing else.
param([Parameter(Mandatory)][string]$Out)
$run = Get-Content "$Out\run.json" -Raw | ConvertFrom-Json
'exit' | Out-File -Encoding ascii "$Out\cmd.txt"

# The app and the processes it started, such as the font server. They are recognized by
# id and by path, because Windows gives the id of a closed process to a new one.
function Get-Mine {
  Get-CimInstance Win32_Process -Filter "ProcessId=$($run.pid) OR ParentProcessId=$($run.pid)" |
    Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith((Split-Path $run.exe)) }
}
$mine = @(Get-Mine)
if (-not $mine.Count) { 'already closed'; return }
$mine | Sort-Object { $_.ProcessId -eq $run.pid } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
# A closed app stays in the list for a while, and a new test refuses to start then
for ($i = 0; $i -lt 200 -and @(Get-Mine).Count; $i++) { Start-Sleep -Milliseconds 200 }
if (@(Get-Mine).Count) { "not gone after 40 seconds: $(@(Get-Mine).ProcessId)" } else { "stopped $($run.pid)" }
