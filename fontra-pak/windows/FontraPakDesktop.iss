; Installer for Fontra Pak Desktop, made with Inno Setup 6. It installs for the
; current user only, so it needs no administrator rights.
;
; First build the app with FontraPakDesktop.spec, then, in the fontra-pak folder:
;   ISCC.exe /DAppVersion=2026.12.25.02 windows\FontraPakDesktop.iss

#ifndef AppVersion
  #error Pass the version: /DAppVersion=YYYY.MM.DD.HH
#endif

[Setup]
AppId={{6C0B3C0E-7C0D-4B52-9C1B-8B0C3B9A5E21}
AppName=Fontra Pak Desktop
AppVersion={#AppVersion}
DefaultDirName={autopf}\Fontra Pak Desktop
DefaultGroupName=Fontra Pak Desktop
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
SourceDir=..
SetupIconFile=icon\FontraIcon.ico
UninstallDisplayIcon={app}\Fontra Pak Desktop.exe
OutputDir=dist
OutputBaseFilename=Fontra-Pak-Desktop-Setup-v{#AppVersion}
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "french"; MessagesFile: "compiler:Languages\French.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[InstallDelete]
; Files of an older version would otherwise be mixed with the new ones
Type: filesandordirs; Name: "{app}\_internal"

[Files]
Source: "dist\Fontra Pak Desktop\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Fontra Pak Desktop"; Filename: "{app}\Fontra Pak Desktop.exe"
Name: "{autodesktop}\Fontra Pak Desktop"; Filename: "{app}\Fontra Pak Desktop.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Fontra Pak Desktop.exe"; Description: "{cm:LaunchProgram,Fontra Pak Desktop}"; Flags: nowait postinstall skipifsilent
; When the app updates itself (see updater.py)
Filename: "{app}\Fontra Pak Desktop.exe"; Flags: nowait skipifnotsilent; Check: ShouldRelaunch

[UninstallRun]
; An AI client such as Claude keeps this program running
Filename: "{sys}\taskkill.exe"; Parameters: "/F /IM ""Fontra Pak MCP.exe"""; Flags: runhidden; RunOnceId: "StopMCP"

[Code]
function ShouldRelaunch: Boolean;
begin
  Result := ExpandConstant('{param:relaunch|0}') = '1';
end;

// Windows doesn't let anyone write to a program that is running
function IsInUse(const FileName: String): Boolean;
var
  Stream: TFileStream;
begin
  Result := False;
  if FileExists(FileName) then
    try
      Stream := TFileStream.Create(FileName, fmOpenReadWrite or fmShareDenyNone);
      Stream.Free;
    except
      Result := True;
    end;
end;

// The app starts the installer just before it ends, so give it time to do so
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  I, ResultCode: Integer;
  App: String;
begin
  Result := '';
  // An AI client such as Claude keeps this program running, also when the app is closed.
  // It starts again with the client.
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM "Fontra Pak MCP.exe"', '',
    SW_HIDE, ewWaitUntilTerminated, ResultCode);
  if not ShouldRelaunch then
    Exit;
  App := ExpandConstant('{app}');
  for I := 1 to 240 do
  begin
    if not (IsInUse(App + '\Fontra Pak Desktop.exe')
      or IsInUse(App + '\_internal\PyQt6\Qt6\bin\QtWebEngineProcess.exe')) then
      Exit;
    Sleep(250);
  end;
  Result := 'Fontra Pak Desktop is still running. Close it, and try again.';
end;
