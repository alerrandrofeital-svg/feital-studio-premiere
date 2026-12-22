; Pacote opcional "Feital Studio IA": Python + bibliotecas da busca de b-roll e música por IA.
; Entra dentro da pasta do painel (bin\py). Os modelos (~3 GB) baixam na primeira vez que o índice for atualizado.
; Antes de compilar, rode montar-ia.sh (monta a pasta "pacote-ia\py").

#define Versao "1.1.0"

[Setup]
AppId={{9A4E2C71-3B5D-4F80-A6C2-FE17A1500D11}
AppName=Feital Studio IA
AppVersion={#Versao}
AppVerName=Feital Studio IA {#Versao}
AppPublisher=Feital Studio
PrivilegesRequired=lowest
DefaultDirName={userappdata}\Adobe\CEP\extensions\MeuPainel
DisableDirPage=yes
DisableProgramGroupPage=yes
UsePreviousAppDir=no
OutputDir=saida
OutputBaseFilename=Setup Feital Studio IA {#Versao}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
UninstallDisplayName=Feital Studio IA (busca de b-roll)
UninstallFilesDir={app}\bin\py-desinstalar
ArchitecturesInstallIn64BitMode=x64compatible
ArchitecturesAllowed=x64compatible

[Languages]
Name: "pt"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Messages]
pt.WelcomeLabel2=Isto adiciona a busca de b-roll e de músicas por IA e a câmera no rosto ao painel Feital Studio.%n%nO painel Feital Studio precisa estar instalado. Feche o Premiere antes de continuar.%n%nNa primeira vez que você atualizar o índice, o painel baixa a IA (uns 3 GB, precisa de internet só nessa vez).
pt.FinishedLabel=Pronto! No Premiere, abra o Feital Studio, vá em Ajustes → Pastas do b-roll, adicione as suas pastas de vídeos e clique em "atualizar índice" na aba Vídeos.

[InstallDelete]
Type: filesandordirs; Name: "{app}\bin\py"

[Files]
Source: "pacote-ia\py\*"; DestDir: "{app}\bin\py"; Flags: ignoreversion recursesubdirs createallsubdirs

[UninstallDelete]
Type: filesandordirs; Name: "{app}\bin\py"

[Code]
function InitializeSetup(): Boolean;
begin
  Result := FileExists(ExpandConstant('{userappdata}\Adobe\CEP\extensions\MeuPainel\bin\ffmpeg.exe'));
  if not Result then
    MsgBox('Instale primeiro o painel (Setup Feital Studio) e depois rode este.', mbError, MB_OK);
end;

function PremiereAberto(): Boolean;
var
  Res: Integer;
begin
  Result := False;
  if Exec(ExpandConstant('{sys}\cmd.exe'), '/c tasklist /FI "IMAGENAME eq Adobe Premiere Pro.exe" | find /I "Premiere" >nul', '', SW_HIDE, ewWaitUntilTerminated, Res) then
    Result := (Res = 0);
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
