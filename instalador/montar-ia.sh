#!/usr/bin/env bash
# Monta "pacote-ia/py": Python 3.12 embeddable + bibliotecas da busca por IA (torch CPU), para o Setup Feital Studio IA.
# Usa o pip do Python do índice só para baixar; nada é instalado no sistema.
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
P="$AQUI/pacote-ia"; T="$P/py/Lib/site-packages"
V="$AQUI/../../indice-assets/.venv/Scripts/python.exe"
rm -rf "$P/py"; mkdir -p "$P/dl" "$T"
[ -f "$P/dl/py.zip" ] || curl -sSL -o "$P/dl/py.zip" https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip
unzip -oq "$P/dl/py.zip" -d "$P/py"
printf 'python312.zip\n.\nLib\\site-packages\n..\\indice\nimport site\n' > "$P/py/python312._pth"
PIP=(-m pip install --disable-pip-version-check --no-warn-script-location --target "$T" --only-binary=:all: --platform win_amd64 --python-version 3.12 --implementation cp)
"$V" "${PIP[@]}" torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu
"$V" "${PIP[@]}" --upgrade transformers==5.24.0 sentence-transformers==6.3.0 librosa==1.0.1 soundfile sentencepiece pillow numpy scipy "torch==2.14.1" --extra-index-url https://download.pytorch.org/whl/cpu
# câmera no rosto (MediaPipe). Sem dependências automáticas: ele pediria o opencv-contrib, bem maior
"$V" "${PIP[@]}" --no-deps mediapipe==1.4.0 opencv-python-headless==5.1.0.95 absl-py flatbuffers matplotlib contourpy cycler fonttools kiwisolver pyparsing python-dateutil six sounddevice cffi pycparser
# limpeza: caches e testes não vão no instalador
find "$T" -name "__pycache__" -type d -prune -exec rm -rf {} + 
du -sh "$P/py"; echo "pacote-ia pronto"
