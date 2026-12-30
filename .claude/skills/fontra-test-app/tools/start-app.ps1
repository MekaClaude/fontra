# Start a built Fontra Pak Desktop on a hidden Windows desktop, for testing.
#
#   start-app.ps1 -Out D:\tmp\run1 [-Font font.fontra] [-Exe "...\Fontra Pak Desktop.exe"] [-Port 9377] [-NoFont]
#
# The font is copied into -Out first, so the original is never changed.
# -Out then holds run.json (what was started) and everything the tests write.
# Stop the app with stop-app.ps1 -Out <the same folder>.
param(
  [Parameter(Mandatory)][string]$Out,
  [string]$Font,
  [string]$Exe,
  [int]$Port = 9377,
  [switch]$NoFont,
  [switch]$SharedSettings
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path "$PSScriptRoot\..\..\..\..").Path
if (-not $Exe) { $Exe = "$repo\fontra-pak\dist\Fontra Pak Desktop\Fontra Pak Desktop.exe" }
if (-not $Font) { $Font = "$repo\test-common\fonts\MutatorSans.fontra" }
if (-not (Test-Path $Exe)) { throw "No app at $Exe. Build it first, or pass -Exe." }
if (-not (Test-Path $Font)) { throw "No font at $Font" }
$Exe = (Resolve-Path $Exe).Path

if (Get-Process | Where-Object { $_.Path -eq $Exe }) {
  throw "This app is already running: $Exe. It may be someone's work, or another test."
}
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
  throw "Port $Port is in use, probably by another test. Pass another -Port."
}

Add-Type @'
using System; using System.Runtime.InteropServices;
public class HiddenDesktop {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct StartupInfo { public int cb; public string reserved, desktop, title; public int x, y, w, h, cw, ch, fill, flags; public short show, cb2; public IntPtr r2, i, o, e; }
  [StructLayout(LayoutKind.Sequential)]
  struct ProcessInfo { public IntPtr process, thread; public int pid, tid; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern IntPtr CreateDesktop(string name, IntPtr a, IntPtr b, int flags, uint access, IntPtr s);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CreateProcess(string app, string cmd, IntPtr p, IntPtr t, bool inherit, uint flags, IntPtr env, string dir, ref StartupInfo s, out ProcessInfo o);
  public static int Run(string desktop, string cmd, string dir) {
    var s = new StartupInfo(); s.cb = Marshal.SizeOf(s); s.desktop = desktop; ProcessInfo o;
    if (!CreateProcess(null, cmd, IntPtr.Zero, IntPtr.Zero, false, 0x08000000, IntPtr.Zero, dir, ref s, out o))
      throw new Exception("CreateProcess error " + Marshal.GetLastWin32Error());
    return o.pid;
  }
}
'@

# Programs started from the Claude desktop app get a private copy of %APPDATA% and the
# registry, so a test can't touch the settings of the installed app. Elsewhere it would.
# Try it: does a folder made in %APPDATA% end up in the private copy?
function Test-PrivateSettings {
  $probe = "fontra-test-$(Get-Random)"
  $folder = New-Item -ItemType Directory "$env:APPDATA\$probe"
  try { Test-Path "$env:LOCALAPPDATA\Packages\*\LocalCache\Roaming\$probe" } finally { Remove-Item $folder.FullName }
}
if (-not $SharedSettings -and -not (Test-PrivateSettings)) {
  throw 'A test started from here would share its settings (layout, theme, workspaces) with the installed app. Ask the user, then pass -SharedSettings.'
}

New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path
if (Test-Path "$Out\run.json") { throw "$Out was used before. Take a new, empty folder." }
$copy = Join-Path $Out (Split-Path $Font -Leaf)
Copy-Item -Recurse $Font $copy
if ($Font -like '*.designspace') {
  # Its UFOs are separate folders, named in the file
  $folder = Split-Path (Resolve-Path $Font)
  ([xml](Get-Content $Font -Raw -Encoding utf8)).SelectNodes('//source/@filename') |
    ForEach-Object { $_.Value } | Sort-Object -Unique |
    ForEach-Object { Copy-Item -Recurse "$folder\$_" (Join-Path $Out $_) }
  Copy-Item "$folder\*.fea" $Out # feature code that the UFOs include
}

$name = "fontratest$Port"
[void][HiddenDesktop]::CreateDesktop($name, [IntPtr]::Zero, [IntPtr]::Zero, 0, 0x10000000, [IntPtr]::Zero)
$env:QTWEBENGINE_REMOTE_DEBUGGING = "$Port"
$id = [HiddenDesktop]::Run("WinSta0\$name", $(if ($NoFont) { "`"$Exe`" --new-instance" } else { "`"$Exe`" --new-instance `"$copy`"" }), $Out)
$env:QTWEBENGINE_REMOTE_DEBUGGING = ''
@{ pid = $id; port = $Port; exe = $Exe; font = $copy } | ConvertTo-Json | Out-File -Encoding ascii "$Out\run.json"

# The agent lives on the same hidden desktop: from outside, its windows can't be reached
$agent = "cmd /c powershell -NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\agent.ps1`" -AppId $id -Out `"$Out`" > `"$Out\agent.log`" 2>&1"
[void][HiddenDesktop]::Run("WinSta0\$name", $agent, $Out)
"started $id on port $Port, files in $Out"
