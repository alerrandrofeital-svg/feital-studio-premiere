"""Vetores do SigLIP 2 (IA de imagem mais nova, multilíngue) para o índice de assets.
Lê as miniaturas que o indexar.py já gerou (3 por vídeo; a própria imagem nas fotos) — não abre os vídeos de novo.
Incremental: só calcula o que falta (pelo caminho + tamanho + data). Saída: dados/siglip-vetores.npy + dados/siglip-chaves.json
Uso: python indexar_siglip.py
"""
import json, os, sys, time
os.environ.setdefault("TQDM_DISABLE", "1"); os.environ.setdefault("TRANSFORMERS_VERBOSITY", "error"); os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
from pathlib import Path

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get("INDICE_DADOS") or AQUI / "dados")
MODELO = "google/siglip2-base-patch16-256"
DIM = 768


def chave(i):
    return f'{i["caminho"]}|{i.get("tamanho")}|{i.get("mtime")}'


def fotos(i):
    m = [x for x in (i.get("miniaturas") or [])[:3] if x]
    if not m and i.get("tipo") == "imagem": m = [i["caminho"]]
    return m


def main():
    import numpy as np, torch
    from transformers import AutoModel, AutoProcessor
    from PIL import Image
    t0 = time.time()
    itens = json.loads((DADOS / "indice.json").read_text(encoding="utf-8"))
    arq_v, arq_c = DADOS / "siglip-vetores.npy", DADOS / "siglip-chaves.json"
    velho = {}
    if arq_v.exists() and arq_c.exists():
        Vv = np.load(arq_v); cs = json.loads(arq_c.read_text(encoding="utf-8"))
        velho = {c: Vv[k] for k, c in enumerate(cs)}
    V = np.zeros((len(itens), 3, DIM), dtype="float16")
    faltam = []
    for k, i in enumerate(itens):
        c = chave(i)
        if c in velho: V[k] = velho[c]
        else: faltam.append(k)
    print(f"{len(itens)} itens no índice | {len(itens) - len(faltam)} já tinham vetor | {len(faltam)} pra calcular", flush=True)
    if faltam:
        dev = "cuda" if torch.cuda.is_available() else "cpu"
        modelo = AutoModel.from_pretrained(MODELO, torch_dtype=torch.float16 if dev == "cuda" else torch.float32).to(dev).eval()
        proc = AutoProcessor.from_pretrained(MODELO)
        imgs, pos, feitos = [], [], 0

        def roda():
            nonlocal imgs, pos
            if not imgs: return
            with torch.no_grad():
                x = proc(images=imgs, return_tensors="pt").to(dev)
                e = modelo.get_image_features(pixel_values=x["pixel_values"].to(modelo.dtype))
                e = e if torch.is_tensor(e) else e.pooler_output
                e = torch.nn.functional.normalize(e.float(), dim=-1).cpu().numpy().astype("float16")
            for (a, b), v in zip(pos, e): V[a, b] = v
            imgs, pos = [], []

        for n, k in enumerate(faltam):
            for b, m in enumerate(fotos(itens[k])):
                try: imgs.append(Image.open(m).convert("RGB")); pos.append((k, b))
                except Exception: pass
            if len(imgs) >= 96: roda()
            if (n + 1) % 2000 == 0: print(f"  {n + 1}/{len(faltam)} ({(time.time() - t0) / 60:.1f} min)", flush=True)
        roda()
    tmp = DADOS / "siglip-vetores.tmp.npy"
    np.save(tmp, V); os.replace(tmp, arq_v)
    arq_c.write_text(json.dumps([chave(i) for i in itens], ensure_ascii=False), encoding="utf-8")
    print(f"Pronto: {len(itens)} itens com vetor do SigLIP 2 ({(time.time() - t0) / 60:.1f} min)", flush=True)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
