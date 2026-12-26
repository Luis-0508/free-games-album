; Inno Setup script, compiled by build.ps1. Installs for the current user, no administrator needed.
[Setup]
AppId={{7B0C5B4E-6E0B-4E53-9C1C-2F0C9A5D8E11}
AppName=Free Games Album
AppVersion={#Version}
AppPublisher=Luis-0508
AppPublisherURL=https://github.com/Luis-0508/free-games-album
AppSupportURL=https://github.com/Luis-0508/free-games-album/issues
DefaultDirName={autopf}\Free Games Album
DisableProgramGroupPage=yes
DisableDirPage=auto
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
SetupIconFile=..\assets\app.ico
UninstallDisplayIcon={app}\Free Games Album.exe
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
CloseApplications=force
RestartApplications=no
OutputDir=..\build
OutputBaseFilename=free-games-album-setup-{#Version}

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "de"; MessagesFile: "compiler:Languages\German.isl"

[CustomMessages]
en.RemoveData=Also delete your library, settings and store sign-ins?%n%nThe games in your store accounts are not affected.
de.RemoveData=Auch deine Bibliothek, die Einstellungen und die Anmeldungen bei den Stores löschen?%n%nDie Spiele in deinen Store-Konten bleiben davon unberührt.

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"

[InstallDelete]
; an update must not leave files of the old version behind
Type: filesandordirs; Name: "{app}\src"
Type: filesandordirs; Name: "{app}\node"

[Files]
Source: "..\build\app\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Free Games Album"; Filename: "{app}\Free Games Album.exe"
Name: "{autodesktop}\Free Games Album"; Filename: "{app}\Free Games Album.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Free Games Album.exe"; Description: "{cm:LaunchProgram,Free Games Album}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
; only the daily task of this installation, not one that belongs to a copy from source
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -NonInteractive -Command ""Get-ScheduledTask -TaskName 'Free Games Claimer' -ErrorAction SilentlyContinue | Where-Object {{ $_.Actions[0].Execute -eq '{app}\Free Games Album.exe' } | Unregister-ScheduledTask -Confirm:$false"""; Flags: runhidden; RunOnceId: "DailyTask"

[Code]
procedure CurUninstallStepChanged(Step: TUninstallStep);
begin
  if (Step = usPostUninstall) and DirExists(ExpandConstant('{localappdata}\Free Games Album')) then
    if SuppressibleMsgBox(CustomMessage('RemoveData'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2, IDNO) = IDYES then
      DelTree(ExpandConstant('{localappdata}\Free Games Album'), True, True, True);
end;
