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
[ -d "$ORIG" ] && cp "$ORIG"/{servidor,material,indexar,indexar_siglip,indexar_audio,varrer_audio,varrer_projetos,duplicados,categorias,buscar,quadros,teste_quadros}.py "$PREMIERE/indice/"
# câmera no rosto: o script e o modelo (o MediaPipe vem no Setup IA)
EST="$PREMIERE/../estilos"; mkdir -p "$PREMIERE/indice/modelos"
[ -d "$EST" ] && cp "$EST/rosto.py" "$PREMIERE/indice/" && cp "$EST/modelos/blaze_face_short_range.tflite" "$PREMIERE/indice/modelos/"
cp "$PREMIERE/indice"/*.py "$PAC/painel/bin/indice/"; cp -r "$PREMIERE/indice/modelos" "$PAC/painel/bin/indice/"

# dados: sons próprios (gerados pelo sfx.mjs), regras, correções e ideias de b-roll
cp -r "$PREMIERE/sfx-padrao" "$PAC/painel/dados/"
cp "$PREMIERE/correcoes.txt" "$PREMIERE/ideias-broll.txt" "$PAC/painel/dados/"
# músicas: SÓ as feitas aqui com o ACE-Step (pastas "IA - ..."). Nada do banco pessoal entra
MUS="/f/Assets vídeos/Banco de ÁUDIO/Músicas"; mkdir -p "$PAC/painel/dados/musicas"
for c in "Documentário" "Explicativo leve" "Médico" "Thriller leve"; do cp -r "$MUS/IA - $c" "$PAC/painel/dados/musicas/"; done
N=$(find "$PAC/painel/dados/musicas" -type f | wc -l); FORA=$(find "$PAC/painel/dados/musicas" -type f ! -name "IA - *.mp3" | wc -l)
[ "$N" -ge 40 ] && [ "$FORA" -eq 0 ] || { echo "músicas erradas: $N arquivos, $FORA fora do padrão"; exit 1; }
# clique de mouse próprio (no lugar do clique do banco pessoal)
ffmpeg -v error -y -f lavfi -i "anoisesrc=d=0.03:c=white:a=0.9:r=48000" -af "highpass=f=1800,lowpass=f=9000,afade=t=out:st=0.003:d=0.027,volume=3" "$PAC/painel/dados/sfx-padrao/clique.wav"

# Feital Pop (ferramenta Animações): vai dentro do painel, em bin/feital-pop. Fica de fora o que é pessoal:
# dados (áudios, versões salvas), atalhos deste PC, a foto de origem incerta e os sons "b-" (copiados do banco pessoal).
# No lugar dos "b-" entram sons livres do sfx-padrao (síntese + Kenney CC0), com o mesmo nome; picos.json diz onde cada um bate.
POP="$PREMIERE/../feital-pop"; DPOP="$PAC/painel/bin/feital-pop"; SP="$PREMIERE/sfx-padrao"
mkdir -p "$DPOP"
( cd "$POP" && tar --exclude=./dados --exclude=.git --exclude=.gitignore --exclude=.env --exclude='*.log' --exclude='./comum/sons/b-*' --exclude=./comum/assets/gengibre.png --exclude='*.bat' --exclude='*.vbs' -cf - . ) | ( cd "$DPOP" && tar -xf - )
cp "$PREMIERE/../sfx.mjs" "$DPOP/"
DS="$DPOP/comum/sons"
cp "$SP/pop-drop-1-kenney.wav" "$DS/b-pop.wav";            cp "$SP/ding-confirma-1-kenney.wav" "$DS/b-ding.wav"
cp "$SP/clique-mouse-kenney.wav" "$DS/b-clique.wav";       cp "$SP/dinheiro-fichas-2-kenney.wav" "$DS/b-caixa.wav"
cp "$SP/dinheiro-moedas-kenney.wav" "$DS/b-moedas.wav";    cp "$SP/whoosh-suave.wav" "$DS/b-whoosh.wav"
cp "$SP/whoosh-rapido.wav" "$DS/b-whoosh-curto.wav";       cp "$SP/whoosh-grave.wav" "$DS/b-whoosh-forte.wav"
cp "$SP/zoom-in.wav" "$DS/b-zoom.wav";                     cp "$SP/impacto-grave.wav" "$DS/b-impacto.wav"
cp "$SP/impacto-curto.wav" "$DS/b-impacto-seco.wav";       cp "$SP/impacto-explosao-kenney.wav" "$DS/b-boom.wav"
cp "$SP/impacto-crunch-kenney.wav" "$DS/b-bigorna.wav";    cp "$SP/flash-camera-shutter.wav" "$DS/b-camera.wav"
ffmpeg -v error -y -f lavfi -i "sine=f=1250:d=0.12:r=48000" -af "afade=t=in:d=0.004,afade=t=out:st=0.09:d=0.03,volume=0.5,aformat=channel_layouts=stereo" "$DS/b-bipe.wav"
# digitando: o tique do teclado repetido em ritmo irregular (1 s)
T="$SP/tick-click-kenney.wav"; ffmpeg -v error -y -i "$T" -i "$T" -i "$T" -i "$T" -i "$T" -i "$T" -i "$T" -filter_complex \
  "[0]adelay=0|0[a];[1]adelay=130|130[b];[2]adelay=240|240,volume=0.8[c];[3]adelay=400|400[d];[4]adelay=520|520,volume=0.7[e];[5]adelay=690|690[f];[6]adelay=820|820,volume=0.9[g];[a][b][c][d][e][f][g]amix=inputs=7:normalize=0,apad=whole_dur=1,atrim=0:1,aformat=channel_layouts=stereo" -ar 48000 "$DS/b-digitando.wav"
# onde cada som novo bate (s): os whooshes e o zoom de síntese têm o pico no meio
printf '{ "b-whoosh": 0.375, "b-whoosh-curto": 0.168, "b-whoosh-forte": 0.405, "b-zoom": 0.47 }\n' > "$DS/picos.json"

# cache do HyperFrames: navegador que renderiza as legendas e as fontes (assim funciona sem internet)
cp -r "$CACHE/chrome/chrome-headless-shell/win64-$CHROME_VER" "$PAC/cache/chrome/chrome-headless-shell/"
cp -r "$CACHE/fonts" "$PAC/cache/"

du -sh "$PAC"
echo "pacote pronto"
