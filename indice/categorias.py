"""Classifica cada arquivo do índice usando os vetores já salvos (não relê os vídeos).
Categorias: broll, avatar (pessoa falando pra câmera), criativo (anúncio/vídeo pronto com texto/legenda), meme, tela (print/interface).
Uso: python categorias.py [--amostra categoria]
"""
import json, os, sys
os.environ.setdefault("TQDM_DISABLE", "1"); os.environ.setdefault("TRANSFORMERS_VERBOSITY", "error"); os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
from pathlib import Path

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get("INDICE_DADOS") or AQUI / "dados")
FRASES = {
    "avatar": ["a person talking directly to the camera", "a talking head video of someone speaking to the camera",
               "a selfie video of a person talking", "an AI avatar presenter speaking to the camera", "a woman talking to the camera in a room", "a man talking to the camera"],
    "criativo": ["a social media ad with big subtitles on screen", "a video frame with large captions text overlay", "an advertisement with a product and bold text",
                 "a tiktok video with text captions", "a promotional video with a product bottle and text"],
    "meme": ["a funny meme with text", "a cartoon meme image", "a reaction meme", "a screenshot of a social media post with a funny picture"],
    "tela": ["a screenshot of a computer screen", "a phone app interface screenshot", "a website screenshot", "a document with lots of text"],
    "broll": ["stock footage", "cinematic b-roll footage", "a close-up shot of an object", "a beautiful landscape", "people doing an everyday activity",
              "food being prepared in a kitchen", "a medical illustration", "a 3D printer printing", "hands working on something", "an abstract background animation"],
}


def classificar(verbose=True):
    import numpy as np, torch
    from sentence_transformers import SentenceTransformer
    itens = json.loads((DADOS / "indice.json").read_text(encoding="utf-8"))
    sys.path.insert(0, str(Path(__file__).resolve().parent)); import quadros
    Q = quadros.de_clip(np.load(DADOS / "vetores.npy").astype("float32"), itens)
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    m = SentenceTransformer("clip-ViT-B-32", device=dev)
    nomes = list(FRASES)
    T = {c: m.encode(FRASES[c], normalize_embeddings=True, convert_to_numpy=True) for c in nomes}
    # nota de cada categoria = média nos quadros do arquivo da melhor frase daquela categoria
    notas = np.stack([Q.media((Q.F @ T[c].T).max(axis=1)) for c in nomes], axis=1)   # (n, cats)
    prob = np.exp(notas * 100); prob /= prob.sum(axis=1, keepdims=True)
    for k, it in enumerate(itens):
        j = int(prob[k].argmax())
        it["categoria"] = nomes[j]; it["certeza"] = round(float(prob[k, j]), 3)
    tmp = DADOS / "indice.tmp.json"; tmp.write_text(json.dumps(itens, ensure_ascii=False), encoding="utf-8"); os.replace(tmp, DADOS / "indice.json")
    if verbose:
        from collections import Counter
        print("Categorias:", dict(Counter(i["categoria"] for i in itens)))
    return itens


def amostra(itens, cat, saida, n=24):
    from PIL import Image, ImageDraw
    sel = [i for i in itens if i.get("categoria") == cat and i.get("miniaturas")]
    sel = sel[:: max(1, len(sel) // n)][:n]
    W, H, col = 240, 150, 6
    im = Image.new("RGB", (W * col, H * ((len(sel) + col - 1) // col)), (20, 16, 30)); d = ImageDraw.Draw(im)
    for i, it in enumerate(sel):
        t = Image.open(it["miniaturas"][len(it["miniaturas"]) // 2]).convert("RGB"); t.thumbnail((W - 4, H - 20))
        x, y = (i % col) * W, (i // col) * H; im.paste(t, (x + 2, y + 2)); d.text((x + 4, y + H - 16), f'{it["certeza"]:.2f} {Path(it["rel"]).name[:30]}', fill=(220, 220, 220))
    im.save(saida, quality=85)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    its = classificar()
    if "--amostra" in sys.argv:
        cat = sys.argv[sys.argv.index("--amostra") + 1]; amostra(its, cat, sys.argv[sys.argv.index("--amostra") + 2])
