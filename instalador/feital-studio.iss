; Instalador do painel Feital Studio para Premiere Pro 2025 (Windows).
; Antes de compilar, rode montar.sh (monta a pasta "pacote").
; Compilar: ISCC.exe feital-studio.iss

#define Versao "1.6.0"

[Setup]
AppId={{6C1D7F2A-4E7B-4B7C-9E2F-FE17A1500D10}
AppName=Feital Studio
AppVersion={#Versao}
AppVerName=Feital Studio {#Versao}
AppPublisher=Feital Studio
; painel do usuário atual: não precisa de administrador
PrivilegesRequired=lowest
DefaultDirName={userappdata}\Adobe\CEP\extensions\MeuPainel
DisableDirPage=yes
DisableProgramGroupPage=yes
UsePreviousAppDir=no
OutputDir=saida
OutputBaseFilename=Setup Feital Studio {#Versao}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
UninstallDisplayName=Feital Studio (painel do Premiere)
ArchitecturesInstallIn64BitMode=x64compatible
ArchitecturesAllowed=x64compatible

[Languages]
Name: "pt"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Messages]
pt.WelcomeLabel2=Isto vai instalar o painel Feital Studio no Adobe Premiere Pro 2025.%n%nFeche o Premiere antes de continuar.%n%nJá vem tudo junto: FFmpeg, transcrição (whisper), legendas animadas, sons e 40 músicas. Não precisa de internet.%n%nPara o painel funcionar completo, instale depois o Setup Feital Studio IA e o Qwen: o botão Verificar os 3 apps, em Ajustes, faz isso.
pt.FinishedLabel=Pronto! Abra o Premiere e vá em Janela → Extensões → Feital Studio.%n%nNa primeira vez, vá em Ajustes → Atualizações e clique em "Verificar os 3 apps": ele mostra o que falta e instala.

[InstallDelete]
; versão anterior do painel: apaga o código, mas a pasta é reescrita logo depois
Type: filesandordirs; Name: "{app}\legendas"

[Files]
Source: "pacote\painel\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
; navegador e fontes que o HyperFrames usa para renderizar as legendas
Source: "pacote\cache\*"; DestDir: "{%USERPROFILE}\.cache\hyperframes"; Flags: ignoreversion recursesubdirs createallsubdirs onlyifdoesntexist uninsneveruninstall

[Registry]
; libera painéis sem assinatura da Adobe (Premiere 2022 a 2026)
Root: HKCU; Subkey: "Software\Adobe\CSXS.11"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.12"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.13"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"

[UninstallDelete]
Type: filesandordirs; Name: "{app}"

[Code]
function PremiereAberto(): Boolean;
var
  Res: Integer;
begin
  Result := False;
  if Exec(ExpandConstant('{sys}\cmd.exe'), '/c tasklist /FI "IMAGENAME eq Adobe Premiere Pro.exe" | find /I "Premiere" >nul', '', SW_HIDE, ewWaitUntilTerminated, Res) then
    Result := (Res = 0);
end;

// o Feital Pop fica ligado escondido (bin\node.exe) mesmo com o Premiere fechado: desliga só ele, senão o node.exe fica preso
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Res: Integer;
begin
  Exec(ExpandConstant('{sysnative}\WindowsPowerShell\v1.0\powershell.exe'), '-NoProfile -WindowStyle Hidden -Command "Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq ''' + ExpandConstant('{app}\bin\node.exe') + ''' } | Stop-Process -Force"', '', SW_HIDE, ewWaitUntilTerminated, Res);
  Result := '';
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if (CurPageID = wpWelcome) or (CurPageID = wpReady) then
    while PremiereAberto() do
    begin
      if MsgBox('O Premiere está aberto. Feche o Premiere e clique em OK para continuar.', mbInformation, MB_OKCANCEL) = IDCANCEL then
      begin
        Result := False;
        Exit;
      end;
    end;
end;

