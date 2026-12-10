; Installeur MineTrack pour Windows (Inno Setup 6).
; Installation par utilisateur : aucun droit administrateur requis.
#ifndef AppVersion
  #define AppVersion "2.0.0"
#endif

[Setup]
AppId={{8A6C2F4E-5B3D-4E7A-9C21-6D0F3B8E4A17}
AppName=MineTrack
AppVersion={#AppVersion}
AppVerName=MineTrack {#AppVersion}
AppPublisher=MineTrack
AppPublisherURL=https://project-encua.vercel.app/
AppSupportURL=https://project-encua.vercel.app/privacy
DefaultDirName={localappdata}\Programs\MineTrack
DefaultGroupName=MineTrack
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=dist
OutputBaseFilename=MineTrack-Setup-{#AppVersion}
SetupIconFile=MineTrack.ico
UninstallDisplayIcon={app}\MineTrack.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763

[Languages]
Name: "french"; MessagesFile: "compiler:Languages\French.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "publish\MineTrack.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\MineTrack"; Filename: "{app}\MineTrack.exe"
Name: "{group}\{cm:UninstallProgram,MineTrack}"; Filename: "{uninstallexe}"
Name: "{userdesktop}\MineTrack"; Filename: "{app}\MineTrack.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\MineTrack.exe"; Description: "{cm:LaunchProgram,MineTrack}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{cmd}"; Parameters: "/C taskkill /IM MineTrack.exe /F"; Flags: runhidden; RunOnceId: "StopMineTrack"
