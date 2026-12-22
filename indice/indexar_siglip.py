"""Vetores do SigLIP 2 (IA de imagem mais nova, multilíngue) para o índice de assets.
Lê as miniaturas que o indexar.py já gerou (até 12 por vídeo, com o segundo de cada uma; a própria imagem nas fotos) — não abre os vídeos de novo.
Incremental: só calcula o que falta (pelo caminho + tamanho + data) ou o que o indexar.py refez com mais quadros.
Saída: dados/siglip-vetores.npy (uma linha por quadro) + dados/siglip-chaves.json ({chaves, tempos}). Lê também o formato antigo.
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
    m = [x for x in (i.get("miniaturas") or []) if x]
    if not m and i.get("tipo") == "imagem": m = [i["caminho"]]
    return m


def tempos_de(i, n):
    t = list(i.get("tempos") or [])
    if len(t) == n: return t
    import quadros
    return quadros.tempos_legado(i.get("duracao"), 3)[:n] if n <= 3 else [0.0] * n


def main():
    import numpy as np, torch, quadros
    from transformers import AutoModel, AutoProcessor
    from PIL import Image
    t0 = time.time()
    itens = json.loads((DADOS / "indice.json").read_text(encoding="utf-8"))
    arq_v, arq_c = DADOS / "siglip-vetores.npy", DADOS / "siglip-chaves.json"
    velho = quadros.ler_siglip(arq_v, arq_c) if arq_v.exists() and arq_c.exists() else {}
    partes, faltam = [None] * len(itens), []
    for k, i in enumerate(itens):
        x = velho.get(chave(i))
        if x is not None:
            v, ts, pos = x
            if ts is None:      # formato antigo: 10%, 50%, 90% (só os quadros que existiam)
                leg = quadros.tempos_legado(i.get("duracao"), 3); ts = [leg[p] for p in pos] if pos is not None else []
            refeito = i.get("qv") == quadros.VERSAO and len(fotos(i)) > 0 and (not ts or not {round(float(t), 2) for t in ts} <= {round(float(t), 2) for t in (i.get("tempos") or [])})
            if not refeito: partes[k] = (v, ts); continue
        faltam.append(k)
    print(f"{len(itens)} itens no índice | {len(itens) - len(faltam)} já tinham vetor | {len(faltam)} pra calcular", flush=True)
    if faltam:
        dev = "cuda" if torch.cuda.is_available() else "cpu"
        modelo = AutoModel.from_pretrained(MODELO, torch_dtype=torch.float16 if dev == "cuda" else torch.float32).to(dev).eval()
        proc = AutoProcessor.from_pretrained(MODELO)
        imgs, pos, feitos = [], [], 0
        novos = {k: {} for k in faltam}

        def roda():
            nonlocal imgs, pos
            if not imgs: return
            with torch.no_grad():
                x = proc(images=imgs, return_tensors="pt").to(dev)
                e = modelo.get_image_features(pixel_values=x["pixel_values"].to(modelo.dtype))
                e = e if torch.is_tensor(e) else e.pooler_output
                e = torch.nn.functional.normalize(e.float(), dim=-1).cpu().numpy().astype("float16")
            for (a, b), v in zip(pos, e): novos[a][b] = v
            imgs, pos = [], []

        for n, k in enumerate(faltam):
            for b, m in enumerate(fotos(itens[k])):
                try: imgs.append(Image.open(m).convert("RGB")); pos.append((k, b))
                except Exception: pass
            if len(imgs) >= 96: roda()
            if (n + 1) % 2000 == 0: print(f"  {n + 1}/{len(faltam)} ({(time.time() - t0) / 60:.1f} min)", flush=True)
        roda()
        for k in faltam:
            fs = fotos(itens[k]); ts = tempos_de(itens[k], len(fs)); d = novos[k]
            bs = sorted(d)
            partes[k] = (np.stack([d[b] for b in bs]), [ts[b] for b in bs]) if bs else (None, [])
    quadros.salvar_siglip(arq_v, arq_c, [chave(i) for i in itens], partes, DIM)
    print(f"Pronto: {len(itens)} itens com vetor do SigLIP 2 ({(time.time() - t0) / 60:.1f} min)", flush=True)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
