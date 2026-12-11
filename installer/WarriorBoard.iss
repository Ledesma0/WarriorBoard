; WarriorBoard - Inno Setup script (Inno Setup 6, https://jrsoftware.org/isinfo.php)
; Compile: ISCC.exe WarriorBoard.iss  -> gera Output\WarriorBoard-Setup-1.6.2.exe
; NAO inclui portable.txt: o modo instalado usa %APPDATA%\WarriorBoard e Documentos\WarriorBoard.
#define AppName "WarriorBoard"
#define AppVersion "1.6.2"
#define AppExe "WarriorBoard.exe"

[Setup]
AppId={{BC28F22B-82D8-4FB3-A6DC-3D595BB6FDBC}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=WarriorBoard
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
OutputDir=Output
OutputBaseFilename=WarriorBoard-Setup-{#AppVersion}
SetupIconFile=..\assets\icons\icon.ico
UninstallDisplayIcon={app}\{#AppExe}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesInstallIn64BitMode=x64compatible
ChangesAssociations=yes

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked
Name: "assoc"; Description: "Associar arquivos .wboard ao WarriorBoard"; GroupDescription: "Arquivos:"

[Files]
Source: "..\{#AppExe}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Registry]
Root: HKA; Subkey: "Software\Classes\.wboard"; ValueType: string; ValueData: "WarriorBoard.Board"; Flags: uninsdeletevalue; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\WarriorBoard.Board"; ValueType: string; ValueData: "Quadro WarriorBoard"; Flags: uninsdeletekey; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\WarriorBoard.Board\DefaultIcon"; ValueType: string; ValueData: "{app}\{#AppExe},0"; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\WarriorBoard.Board\shell\open\command"; ValueType: string; ValueData: """{app}\{#AppExe}"" ""%1"""; Tasks: assoc

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent
