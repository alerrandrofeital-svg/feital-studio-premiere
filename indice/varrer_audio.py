"""Procura arquivos de áudio nos discos e resume por pasta (pra escolher o que entra no índice de músicas/SFX).
Usa 'dir /s' do Windows (rápido). Ignora sistema, programas, jogos, temporários e a quarentena.
Uso: python varrer_audio.py  -> grava dados/audio-varredura.json e mostra as pastas com mais áudio
"""
import json, os, subprocess, sys
from collections import defaultdict
from pathlib import Path

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get("INDICE_DADOS") or AQUI / "dados")
EXT = (".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".aif", ".aiff", ".wma", ".opus")
DISCOS = ["C:\\", "E:\\", "F:\\", "H:\\"]
FORA = ["\\windows\\", "\\program files", "\\programdata\\", "\\appdata\\", "\\$recycle.bin", "\\system volume information",
        "steamapps", "\\steam\\", "epic games", "riot games", "\\games\\", "\\xboxgames", "node_modules", "\\.venv\\", "_duplicados (apagar depois)",
        "\\microsoft\\", "\\drivers\\", "\\nvidia", "\\amd\\", "\\intel\\", "site-packages", "\\.cache\\", "\\anaconda", "\\python"]


def varrer():
    achados = []
    # instalação do painel: só as pastas de áudio que a pessoa escolheu (config.json -> pastasAudio)
    try: escolhidas = json.loads(Path(os.environ.get("INDICE_CONFIG") or AQUI / "config.json").read_text(encoding="utf-8")).get("pastasAudio")
    except Exception: escolhidas = None
    if escolhidas is not None:
        for raiz in escolhidas:
            if not os.path.isdir(raiz): print(f"  (pasta não encontrada: {raiz})"); continue
            for dp, _, fs in os.walk(raiz):
                for f in fs:
                    if not f.lower().endswith(EXT): continue
                    l = os.path.join(dp, f)
                    try: tam = os.path.getsize(l)
                    except OSError: continue
                    if tam >= 8000: achados.append({"caminho": l, "tamanho": tam})
        return achados
    for d in DISCOS:
        if not os.path.exists(d): continue
        pads = " ".join(f'"{d}*{e}"' for e in EXT)
        r = subprocess.run(f"cmd /u /c dir /s /b /a-d {pads} 2>nul", capture_output=True)   # /u: saída Unicode (acentos e emojis certos)
        for l in r.stdout.decode("utf-16-le", "ignore").splitlines():
            l = l.strip(); low = l.lower()
            if not l or not low.endswith(EXT) or any(f in low for f in FORA): continue
            try: tam = os.path.getsize(l)
            except OSError: continue
            if tam < 8000: continue          # arquivos minúsculos (sons de sistema/apps)
            achados.append({"caminho": l, "tamanho": tam})
    return achados


def resumo(achados, nivel=3):
    pastas = defaultdict(lambda: [0, 0])
    for a in achados:
        p = Path(a["caminho"]).parts
        chave = str(Path(*p[:min(nivel, len(p) - 1)]))
        pastas[chave][0] += 1; pastas[chave][1] += a["tamanho"]
    return sorted(pastas.items(), key=lambda kv: -kv[1][0])


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    a = varrer()
    DADOS.mkdir(parents=True, exist_ok=True)
    (DADOS / "audio-varredura.json").write_text(json.dumps(a, ensure_ascii=False), encoding="utf-8")
    print(f"{len(a)} arquivos de áudio, {sum(x['tamanho'] for x in a) / 1e9:.1f} GB")
    for pasta, (n, b) in resumo(a)[:60]:
        print(f"{n:6d}  {b / 1e9:6.2f} GB  {pasta}")
