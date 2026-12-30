# Runs next to the app on the hidden desktop and does what a web page can't: press
# native buttons and menus, choose tabs, fill in file dialogs, take pictures of the
# whole window. driver.mjs writes a command to cmd.txt and reads the answer in out.txt.
#
#   state              windows and tabs           texts           all texts, to read messages
#   button|<regex>     press a native button      tab|<regex>     choose a tab
#   openmenu|<regex>   click a native button that opens a menu
#   menuitem|<regex>   choose from an open native menu
#   check|<regex>      toggle a native checkbox
#   savedialog|<path>  fill in "Save" and confirm shot|<name>     picture of the window
#   rect               size, dpi, maximized       hit|x,y         what Windows sees there
#   nc|x,y,msg,hit     title bar mouse message    wheel|x,y,delta real wheel message
#   sys|<command>      WM_SYSCOMMAND              move|x,y,w,h    place the window
#   names              names of all buttons       quit            close it like the user does
param([int]$AppId, [string]$Out)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
. "$PSScriptRoot\win32.ps1"
Add-Type @'
using System; using System.Runtime.InteropServices;
public class V {
  [StructLayout(LayoutKind.Sequential)] public struct R { public int l, t, r, b; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  [StructLayout(LayoutKind.Sequential)] public struct P { public int x, y; }
  [DllImport("user32.dll")] public static extern bool ScreenToClient(IntPtr h, ref P p);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int g, bool r);
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  public static IntPtr At(IntPtr h, int x, int y) { R r; GetWindowRect(h, out r); x += r.l; y += r.t; return (IntPtr)((y << 16) | (x & 0xFFFF)); }
}
'@
[void][V]::SetThreadDpiAwarenessContext([IntPtr]-4)
$Element = [Windows.Automation.AutomationElement]
$Descendants = [Windows.Automation.TreeScope]::Descendants
$Type = [Windows.Automation.ControlType]
$None = [IntPtr]0

function Get-Elements($window, $type) {
  $condition = if ($type) { New-Object Windows.Automation.PropertyCondition($Element::ControlTypeProperty, $type) } else { [Windows.Automation.Condition]::TrueCondition }
  $Element::FromHandle($window).FindAll($Descendants, $condition)
}
function Get-MainWindow { $windows | Where-Object { [W]::Cls($_) -like 'Qt*' } | Select-Object -First 1 }
function Invoke-Element($element) { $element.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke() }

function Invoke-Command2($verb, $arg) {
  $main = Get-MainWindow
  $n = $arg -split ','
  switch ($verb) {
    'state' {
      'windows: ' + (($windows | ForEach-Object { "[$([W]::Cls($_))] $([W]::Txt($_))" }) -join ' ; ')
      foreach ($h in $windows) { $tabs = Get-Elements $h $Type::TabItem; if ($tabs.Count) { 'tabs: ' + (($tabs | ForEach-Object { $_.Current.Name }) -join ' | ') } }
    }
    'texts' { foreach ($h in $windows) { (Get-Elements $h | Where-Object { $_.Current.Name } | Select-Object -First 45 | ForEach-Object { "$($_.Current.ControlType.ProgrammaticName -replace 'ControlType.'):$($_.Current.Name)" }) -join ' ; ' } }
    'names' { foreach ($h in $windows) { (Get-Elements $h $Type::Button | ForEach-Object { $_.Current.Name }) -join ' ; ' } }
    'button' {
      foreach ($h in $windows) {
        $b = Get-Elements $h $Type::Button | Where-Object { $_.Current.Name -match $arg } | Select-Object -First 1
        if ($b) { Invoke-Element $b; return 'pressed' }
      }
      'no such button'
    }
    'check' {
      foreach ($h in $windows) {
        $b = Get-Elements $h $Type::CheckBox | Where-Object { $_.Current.Name -match $arg } | Select-Object -First 1
        if ($b) { $p = $b.GetCurrentPattern([Windows.Automation.TogglePattern]::Pattern); $p.Toggle(); return "now $($p.Current.ToggleState)" }
      }
      'no such checkbox'
    }
    'openmenu' {
      # Invoke would wait until the menu is closed, so post a click to the window
      $b = Get-Elements $main $Type::Button | Where-Object { $_.Current.Name -match $arg } | Select-Object -First 1
      if (-not $b) { return 'no such button' }
      $r = $b.Current.BoundingRectangle; $p = New-Object V+P
      $p.x = [int]($r.X + $r.Width / 2); $p.y = [int]($r.Y + $r.Height / 2)
      [void][V]::ScreenToClient($main, [ref]$p); $at = [IntPtr](($p.y -shl 16) -bor ($p.x -band 0xFFFF))
      [void][V]::PostMessage($main, 0x200, $None, $at); [void][V]::PostMessage($main, 0x201, [IntPtr]1, $at); [void][V]::PostMessage($main, 0x202, $None, $at)
      'clicked'
    }
    'menuitem' {
      foreach ($h in $windows) {
        $b = Get-Elements $h $Type::MenuItem | Where-Object { $_.Current.Name -match $arg } | Select-Object -First 1
        if ($b) { Invoke-Element $b; return 'pressed' }
      }
      'no such menu item'
    }
    'tab' {
      foreach ($h in $windows) {
        $t = Get-Elements $h $Type::TabItem | Where-Object { $_.Current.Name -match $arg } | Select-Object -First 1
        if ($t) { try { $t.GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern).Select() } catch { Invoke-Element $t }; return 'selected' }
      }
      'no such tab'
    }
    'savedialog' {
      # A busy PC can take many seconds to show it
      for ($i = 0; $i -lt 100; $i++) {
        foreach ($d in [W]::Dialogs($AppId)) {
          $edit = [W]::Child($d, 'Edit', 1001); $save = [W]::Child($d, 'Button', 1)
          if ($edit -ne 0 -and $save -ne 0) {
            # The dialog fills in its own suggestion a moment after it appears, and would
            # overwrite the path: write it until it has stayed for a second
            $text = New-Object Text.StringBuilder 300
            [void][W]::SendMessage($edit, 13, [IntPtr]300, $text)
            for ($stayed = 0; $stayed -lt 5 -and $i -lt 100; $i++) {
              $now = New-Object Text.StringBuilder 300
              [void][W]::SendMessage($edit, 13, [IntPtr]300, $now)
              if ("$now" -eq $arg) { $stayed++ } else {
                $stayed = 0
                if ("$now") { $text = $now }
                # Type it: Windows Server ignores a text that was only put in the field
                [void][V]::SendMessage($edit, 0xB1, $None, [IntPtr](-1))
                foreach ($c in $arg.ToCharArray()) { [void][V]::SendMessage($edit, 0x102, [IntPtr][int]$c, [IntPtr]1) }
              }
              Start-Sleep -Milliseconds 200
            }
            [void][W]::PostMessage($save, 245, $None, $None)
            return "'$([W]::Txt($d))' suggested '$text'"
          }
        }
        Start-Sleep -Milliseconds 200
      }
      'no dialog'
    }
    'shot' { [W]::Shot($main, "$Out\$arg.png") }
    'rect' {
      $r = New-Object V+R; [void][V]::GetWindowRect($main, [ref]$r)
      @{ x = $r.l; y = $r.t; w = $r.r - $r.l; h = $r.b - $r.t; dpi = [V]::GetDpiForWindow($main); max = [V]::IsZoomed($main); min = [V]::IsIconic($main) } | ConvertTo-Json -Compress
    }
    'hit' { [V]::SendMessage($main, 0x84, $None, [V]::At($main, $n[0], $n[1])) }
    'nc' { [void][V]::SendMessage($main, $n[2], [IntPtr][int]$n[3], [V]::At($main, $n[0], $n[1])); 'sent' }
    'wheel' { [W]::PostMessage($main, 0x20A, [IntPtr]([int]$n[2] * 65536), [V]::At($main, $n[0], $n[1])) }
    'sys' { [void][V]::SendMessage($main, 0x112, [IntPtr][int]$arg, $None); 'sent' }
    'move' { [V]::MoveWindow($main, $n[0], $n[1], $n[2], $n[3], $true) }
    'quit' { [void][W]::PostMessage($main, 16, $None, $None); 'sent' }
    default { "unknown command $verb" }
  }
}

$end = (Get-Date).AddHours(3)
while ((Get-Date) -lt $end) {
  Start-Sleep -Milliseconds 150
  if (-not (Test-Path "$Out\cmd.txt")) {
    if (-not (Get-Process -Id $AppId -ErrorAction SilentlyContinue)) { break }
    continue
  }
  $command = (Get-Content "$Out\cmd.txt" -Raw -Encoding utf8).Trim(); Remove-Item "$Out\cmd.txt"
  if ($command -eq 'exit') { break }
  $windows = @([W]::All($AppId))
  $verb, $arg = $command -split '\|', 2
  $result = try { Invoke-Command2 $verb $arg } catch { "error $_" }
  [IO.File]::WriteAllText("$Out\out.tmp", ($result -join "`n"))
  Move-Item "$Out\out.tmp" "$Out\out.txt" -Force
}
