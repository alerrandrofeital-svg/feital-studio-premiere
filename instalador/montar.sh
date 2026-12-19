#!/usr/bin/env bash
# Monta a pasta "pacote" que o Inno Setup transforma no Setup do Feital Studio.
# Rode de novo sempre que mudar o painel: ele copia o painel, os programas e os dados do zero.
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
PREMIERE="$(cd "$AQUI/.." && pwd)"
PAC="$AQUI/pacote"
FFDIR="$(dirname "$(command -v ffmpeg)")"
WHISPER="/c/Users/conde/whisper.cpp"
HF="$(ls -d ~/AppData/Local/npm-cache/_npx/*/node_modules/hyperframes 2>/dev/null | while read d; do echo "$(grep -m1 '"version"' "$d/package.json" | tr -dc '0-9.') $d"; done | sort -V | tail -1 | cut -d' ' -f2-)"
CHROME_VER="$(grep -oh 'var CHROME_VERSION = "[0-9.]*"' "$HF"/dist/*.js | head -1 | grep -o '[0-9][0-9]*\.[0-9.]*')"
CACHE=~/.cache/hyperframes

echo "HyperFrames: $HF"; echo "Chrome: $CHROME_VER"
rm -rf "$PAC"; mkdir -p "$PAC/painel/bin/whisper" "$PAC/painel/bin/hf" "$PAC/painel/dados" "$PAC/cache/chrome/chrome-headless-shell"

# painel (sem o instalador caseiro e sem arquivos temporários)
( cd "$PREMIERE/MeuPainel" && tar --exclude=instalar.ps1 --exclude=.debug --exclude='*.tmp.*' -cf - . ) | ( cd "$PAC/painel" && tar -xf - )

# programas
cp "$FFDIR/ffmpeg.exe" "$FFDIR/ffprobe.exe" "$PAC/painel/bin/"
cp "$(command -v node).exe" "$PAC/painel/bin/node.exe" 2>/dev/null || cp "/c/Program Files/nodejs/node.exe" "$PAC/painel/bin/node.exe"
cp "$WHISPER/whisper-cli.exe" "$WHISPER"/whisper.dll "$WHISPER"/ggml*.dll "$WHISPER"/SDL2.dll "$PAC/painel/bin/whisper/"
cp "$WHISPER/models/ggml-small.bin" "$PAC/painel/bin/whisper/"
cp -r "$(dirname "$HF")" "$PAC/painel/bin/hf/node_modules"

# scripts da busca por IA (o Python e a IA vêm no Setup Feital Studio IA, opcional)
# (copiados do índice do editor para indice/ no repositório, e de lá para o pacote)
ORIG="$PREMIERE/../indice-assets"; mkdir -p "$PREMIERE/indice" "$PAC/painel/bin/indice"
[ -d "$ORIG" ] && cp "$ORIG"/{servidor,material,indexar,indexar_siglip,indexar_audio,varrer_audio,varrer_projetos,duplicados,categorias,buscar}.py "$PREMIERE/indice/"
cp "$PREMIERE/indice"/*.py "$PAC/painel/bin/indice/"

# dados: sons próprios (gerados pelo sfx.mjs), regras, correções e ideias de b-roll
cp -r "$PREMIERE/sfx-padrao" "$PAC/painel/dados/"
cp "$PREMIERE/correcoes.txt" "$PREMIERE/ideias-broll.txt" "$PAC/painel/dados/"
# clique de mouse próprio (no lugar do clique do banco pessoal)
ffmpeg -v error -y -f lavfi -i "anoisesrc=d=0.03:c=white:a=0.9:r=48000" -af "highpass=f=1800,lowpass=f=9000,afade=t=out:st=0.003:d=0.027,volume=3" "$PAC/painel/dados/sfx-padrao/clique.wav"

# cache do HyperFrames: navegador que renderiza as legendas e as fontes (assim funciona sem internet)
cp -r "$CACHE/chrome/chrome-headless-shell/win64-$CHROME_VER" "$PAC/cache/chrome/chrome-headless-shell/"
cp -r "$CACHE/fonts" "$PAC/cache/"

du -sh "$PAC"
echo "pacote pronto"
