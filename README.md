# Feital Studio — painel para o Premiere Pro

Painel (extensão CEP) para o Adobe Premiere Pro 2025 no Windows: corte de pausas, legendas animadas, SFX pela fala, b-roll, transições, punch-in, temas e exportação em blocos.

## Instalar (quem vai usar)
Baixe o `Setup Feital Studio x.y.z.exe` na página **Releases** deste repositório e siga o `LEIA-ME` que vem junto.
Já vem tudo dentro: FFmpeg, whisper (modelo small) e HyperFrames. A busca de b-roll por IA não vem nesta versão.

## Pastas
- `MeuPainel/` — o código do painel (index.html, main.js, nucleo.js, host.jsx, legendas/, temas).
- `sfx-padrao/` — sons padrão e `regras.txt`.
- `correcoes.txt`, `ideias-broll.txt` — correções do whisper e dicionário de ideias do b-roll automático.
- `instalador/` — `montar.sh` (monta o pacote) e `feital-studio.iss` (Inno Setup).

## Gerar um instalador novo
1. `bash instalador/montar.sh` — copia o painel, os programas e os dados para `instalador/pacote/`.
2. `ISCC.exe instalador/feital-studio.iss` — gera `instalador/saida/Setup Feital Studio x.y.z.exe` (mude a versão no `.iss`).
3. Publique o `.exe` numa Release nova.

## Desenvolvimento
`MeuPainel/instalar.ps1` copia o painel para `%APPDATA%\Adobe\CEP\extensions\MeuPainel` na máquina de quem desenvolve.
