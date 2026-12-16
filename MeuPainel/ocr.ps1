# OCR do próprio Windows (Windows.Media.Ocr, sem instalar nada): lê o texto de várias imagens de uma vez.
# uso: powershell -File ocr.ps1 lista.txt   (uma imagem por linha)  →  JSON { "caminho": "texto lido", ... }
param([string]$lista)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq "IAsyncOperation``1" })[0]
function Esperar($op, [Type]$tipo) { $t = $asTask.MakeGenericMethod($tipo).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$lang = [Windows.Globalization.Language]::new("pt-BR")
$motor = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
if (-not $motor) { $motor = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
$out = @{}
foreach ($img in (Get-Content -LiteralPath $lista -Encoding UTF8)) {
  if (-not $img) { continue }
  try {
    $arq = Esperar ([Windows.Storage.StorageFile]::GetFileFromPathAsync($img)) ([Windows.Storage.StorageFile])
    $fluxo = Esperar ($arq.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $dec = Esperar ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($fluxo)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bmp = Esperar ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $r = Esperar ($motor.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
    $out[$img] = (($r.Lines | ForEach-Object { $_.Text }) -join " | ")
    $fluxo.Dispose()
  } catch { $out[$img] = ""; [Console]::Error.WriteLine($_.Exception.Message) }
}
$out | ConvertTo-Json -Compress
