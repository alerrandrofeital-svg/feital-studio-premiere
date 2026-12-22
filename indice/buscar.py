"""Busca no índice de assets por significado (em português).

Uso:
  python buscar.py "mãos pintando miniatura" [--n 12] [--pasta trecho-do-caminho] [--tipo video|imagem] [--folha saida.jpg] [--json]
Mostra os mais parecidos. --folha gera uma imagem com as miniaturas numeradas.
"""
import argparse, json, os, sys
from pathlib import Path

os.environ.setdefault("TQDM_DISABLE", "1"); os.environ.setdefault("TRANSFORMERS_VERBOSITY", "error"); os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get("INDICE_DADOS") or AQUI / "dados")
MODELO_TXT = "sentence-transformers/clip-ViT-B-32-multilingual-v1"


def buscar(consulta, n=12, pasta=None, tipo=None, peso_nome=0.25):
    import numpy as np, torch
    from sentence_transformers import SentenceTransformer
    itens = json.loads((DADOS / "indice.json").read_text(encoding="utf-8"))
    sys.path.insert(0, str(AQUI)); import quadros
    Q = quadros.de_clip(np.load(DADOS / "vetores.npy").astype("float32"), itens); N = np.load(DADOS / "nomes.npy").astype("float32")
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    q = SentenceTransformer(MODELO_TXT, device=dev).encode([consulta], normalize_embeddings=True, convert_to_numpy=True)[0].astype("float32")
    sq = Q.F @ q; img = Q.max(sq)          # melhor quadro de cada arquivo
    seg = Q.melhor_seg(sq)                 # e o segundo dele
    nome = N @ q                           # pasta + nome do arquivo
    import indexar
    nota = (1 - peso_nome) * img + peso_nome * nome + 0.06 * indexar.bonus_nome(itens, consulta)
    ordem = np.argsort(-nota)
    res, vistos = [], set()
    for k in ordem:
        it = itens[k]
        if pasta and pasta.lower() not in it["caminho"].lower(): continue
        if tipo and it["tipo"] != tipo: continue
        if it.get("representante") is False: continue
        dup = (Path(it["caminho"]).name.lower(), it["tamanho"])   # mesmo arquivo em duas pastas
        if dup in vistos: continue
        vistos.add(dup)
        res.append({**it, "nota": round(float(nota[k]), 4), "nota_imagem": round(float(img[k]), 4), "melhorSeg": round(float(seg[k]), 2)})
        if len(res) >= n: break
    return res


def folha(res, saida, titulo):
    from PIL import Image, ImageDraw, ImageFont
    col, lw, lh = 4, 320, 230
    linhas = (len(res) + col - 1) // col
    im = Image.new("RGB", (col * lw, 40 + linhas * lh), (24, 20, 36)); d = ImageDraw.Draw(im)
    try: f = ImageFont.truetype("arialbd.ttf", 16); fp = ImageFont.truetype("arial.ttf", 13)
    except Exception: f = fp = ImageFont.load_default()
    d.text((10, 10), titulo, fill=(230, 220, 255), font=f)
    for i, r in enumerate(res):
        x, y = (i % col) * lw, 40 + (i // col) * lh
        mins = r.get("miniaturas") or []
        if mins:
            try:
                t = Image.open(mins[len(mins) // 2]).convert("RGB"); t.thumbnail((lw - 8, lh - 44)); im.paste(t, (x + 4, y + 4))
            except Exception: pass
        d.rectangle([x + 4, y + 4, x + 30, y + 24], fill=(140, 81, 255)); d.text((x + 9, y + 6), str(i + 1), fill="white", font=f)
        nome = Path(r["rel"]).name
        d.text((x + 6, y + lh - 38), (nome[:40] + "…") if len(nome) > 41 else nome, fill=(235, 235, 235), font=fp)
        d.text((x + 6, y + lh - 21), f'{Path(r["rel"]).parent.as_posix()[:34]} · {r.get("duracao") or 0:.0f}s', fill=(160, 150, 190), font=fp)
    im.save(saida, quality=88)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("consulta"); ap.add_argument("--n", type=int, default=12)
    ap.add_argument("--pasta"); ap.add_argument("--tipo"); ap.add_argument("--folha"); ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    res = buscar(a.consulta, a.n, a.pasta, a.tipo)
    if a.folha: folha(res, a.folha, f'"{a.consulta}"')
    if a.json: print(json.dumps(res, ensure_ascii=False))
    else:
        for i, r in enumerate(res, 1): print(f'{i:2d}. {r["nota"]:.3f}  {r["caminho"]}' + (f'  (melhor em {r["melhorSeg"]:.1f}s)' if r["tipo"] == "video" else ""))
