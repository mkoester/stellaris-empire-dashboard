; The Windows installer (Inno Setup 6): the unpacked windows-x64 zip, installed per user (no admin)
; with a Start-menu entry and an uninstaller. winget installs it (InstallerType inno, manifests from
; scripts/wingetManifests.mjs) and runs it with /WINGET=1: only then it writes upgrade.txt, which
; the launcher reads, so the update notice names `winget upgrade` (docs/packaging.md).
;
; Built by the release workflow on Windows:
;   ISCC /DVersion=<package version> /DSource=<unpacked zip folder> /DOutput=<dir> release\installer.iss

#ifndef Version
  #error Pass /DVersion=<version>
#endif
#ifndef Source
  #error Pass /DSource=<the unpacked windows-x64 zip's folder>
#endif
#ifndef Output
  #define Output "."
#endif
; X.Y.Z of X.Y.Z-rc.N / X.Y.Z-beta.N: Windows' file versions are numbers only
#define Numeric Copy(Version, 1, Pos("-", Version + "-") - 1)

[Setup]
; never change: Windows and winget know the installed dashboard by it
AppId={{7CAE3577-EF05-4809-B046-C38E812B7B47}
AppName=Stellaris Empire Dashboard
AppVersion={#Version}
AppVerName=Stellaris Empire Dashboard {#Version}
; Apps & features shows the name without the version: winget matches the install by it
UninstallDisplayName=Stellaris Empire Dashboard
AppPublisher=mkoester
AppPublisherURL=https://github.com/mkoester/stellaris-empire-dashboard
AppSupportURL=https://github.com/mkoester/stellaris-empire-dashboard/issues
AppUpdatesURL=https://github.com/mkoester/stellaris-empire-dashboard/releases
VersionInfoVersion={#Numeric}.0
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\Stellaris Empire Dashboard
DefaultGroupName=Stellaris Empire Dashboard
DisableProgramGroupPage=yes
DisableDirPage=auto
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
LicenseFile={#Source}\LICENSE
SetupIconFile=dashboard.ico
UninstallDisplayIcon={app}\dashboard.ico
OutputDir={#Output}
OutputBaseFilename=stellaris-empire-dashboard-{#Version}-windows-x64-setup
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
; a running dashboard holds node.exe: offer to close it
CloseApplications=yes

[InstallDelete]
; an update replaces these folders whole, so no file a newer version dropped stays behind
Type: filesandordirs; Name: "{app}\app"
Type: filesandordirs; Name: "{app}\extractor"
Type: filesandordirs; Name: "{app}\node"
Type: filesandordirs; Name: "{app}\python"
Type: files; Name: "{app}\upgrade.txt"

[Files]
Source: "{#Source}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "dashboard.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "upgrade-winget.txt"; DestDir: "{app}"; DestName: "upgrade.txt"; Flags: ignoreversion; Check: FromWinget

[Icons]
Name: "{autoprograms}\Stellaris Empire Dashboard"; Filename: "{app}\start.bat"; WorkingDir: "{app}"; IconFilename: "{app}\dashboard.ico"; Comment: "Second screen for a running Stellaris game"

[Run]
Filename: "{app}\start.bat"; WorkingDir: "{app}"; Description: "Start the dashboard now"; Flags: postinstall nowait skipifsilent shellexec

[UninstallDelete]
Type: files; Name: "{app}\upgrade.txt"

[Code]
// winget runs the installer with /WINGET=1 (the manifest's InstallerSwitches.Custom)
function FromWinget: Boolean;
begin
  Result := ExpandConstant('{param:WINGET|0}') = '1';
end;
