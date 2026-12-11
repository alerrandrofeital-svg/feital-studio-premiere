# Copia o MeuPainel para a pasta de extensões do Premiere (usuário atual). Rode de novo depois de mudar o código.
$origem = $PSScriptRoot
$destino = Join-Path $env:APPDATA "Adobe\CEP\extensions\MeuPainel"
New-Item -ItemType Directory -Force $destino | Out-Null
Copy-Item -Path (Join-Path $origem "*") -Destination $destino -Recurse -Force -Exclude "instalar.ps1"
Write-Output "MeuPainel instalado em $destino"
