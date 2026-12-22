"""Material deste bloco: lê pastas e arquivos soltos na hora (sem refazer o índice) e diz quanto cada arquivo combina com cada frase.
Usado pelo servidor.py (comando "material"). Guarda miniaturas e vetores em dados/material/ (só o arquivo novo é lido de novo).
"""
import hashlib, json, os, re, subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import indexar

FORA = {"quadros", "frames", "refs", "referencia", "referencias", "avatar", "avatares", "audio", "audios", "legendas", "adobe premiere pro auto-save"}
LIMITE = 300
PONTOS = (0.1, 0.3, 0.5, 0.7, 0.9)


def listar(fontes):
    """fontes = uma pasta, ou uma lista misturando pastas e arquivos soltos. O mesmo arquivo nunca entra duas vezes."""
    itens, vistos = [], set()
    for f in ([fontes] if isinstance(fontes, (str, Path)) else fontes):
        p = Path(f); ext = p.suffix.lower()
        if p.is_dir(): novos = _da_pasta(p)
        elif p.is_file() and (ext in indexar.VIDEO or ext in indexar.IMAGEM):
            st = p.stat(); novos = [{"caminho": str(p), "rel": p.name, "tipo": "video" if ext in indexar.VIDEO else "imagem", "tamanho": st.st_size, "mtime": int(st.st_mtime)}]
        else: raise ValueError("Não achei, ou não é vídeo nem foto: " + str(f))
        for i in novos:
            k = os.path.normcase(os.path.abspath(i["caminho"]))
            if k not in vistos: vistos.add(k); itens.append(i)
    if len(itens) > LIMITE: raise ValueError(f"São mais de {LIMITE} vídeos e imagens. Escolha só o material deste bloco.")
    return itens


def _da_pasta(raiz):
    itens = []
    for dp, dn, fs in os.walk(raiz):
        dn[:] = [d for d in dn if indexar._norm(d).strip() not in FORA and not d.startswith((".", "_"))]
        for f in sorted(fs):
            ext = Path(f).suffix.lower()
            if f.startswith("._") or ext == ".gif" or not (ext in indexar.VIDEO or ext in indexar.IMAGEM): continue
            p = Path(dp) / f
            try: st = p.stat()
            except OSError: continue
            itens.append({"caminho": str(p), "rel": str(p.relative_to(raiz)), "tipo": "video" if ext in indexar.VIDEO else "imagem", "tamanho": st.st_size, "mtime": int(st.st_mtime)})
            if len(itens) > LIMITE: raise ValueError(f"A pasta tem mais de {LIMITE} vídeos e imagens. Escolha uma pasta só com o material deste bloco.")
    return itens


def _preparar(it, base):
    h = hashlib.sha1(f'{it["caminho"]}|{it["tamanho"]}|{it["mtime"]}'.encode("utf-8")).hexdigest()[:16]
    it["_h"] = h; ficha = base / (h + ".json")
    if ficha.exists():
        try:
            d = json.loads(ficha.read_text(encoding="utf-8"))
            if d["miniaturas"] and all(Path(m).exists() for m in d["miniaturas"]): it.update(d); return
        except Exception: pass
    dur, w, hh = indexar.ffprobe(it["caminho"])
    if it["tipo"] == "imagem": dur = 0.0
    mins = []
    for k, f in enumerate(PONTOS if dur > 0.6 else (0.0,)):
        alvo = base / f"{h}_{k}.jpg"
        tempo = ["-ss", f"{dur * f:.2f}"] if it["tipo"] == "video" else []
        try: subprocess.run(["ffmpeg", "-v", "error", "-y", *tempo, "-i", it["caminho"], "-frames:v", "1", "-vf", "scale=384:-2", "-q:v", "4", str(alvo)], capture_output=True, timeout=60)
        except subprocess.TimeoutExpired: pass
        if alvo.exists(): mins.append(str(alvo))
    d = {"duracao": round(dur, 2), "largura": w, "altura": hh, "miniaturas": mins}
    it.update(d)
    if mins: ficha.write_text(json.dumps(d), encoding="utf-8")


def notas(fontes, buscas, sig, sig_texto, dev, S=None):
    """buscas = [{"q": busca em inglês, "fala": a frase}]. Devolve (itens, notas[frase][item]).
    A nota é quantos desvios acima do normal a imagem fica, comparada com a sua biblioteca inteira, somando busca + fala."""
    import numpy as np, torch
    from PIL import Image
    base = indexar.DADOS / "material"; base.mkdir(parents=True, exist_ok=True)
    itens = listar(fontes)
    with ThreadPoolExecutor(max_workers=4) as ex: list(ex.map(lambda i: _preparar(i, base), itens))
    ruins = [i["rel"] for i in itens if not i["miniaturas"]]
    itens = [i for i in itens if i["miniaturas"]]
    vets = []
    for it in itens:
        arq = base / (it.pop("_h") + ".npy")
        if not sig: continue
        if arq.exists(): vets.append(np.load(arq)); continue
        ims = [Image.open(m).convert("RGB") for m in it["miniaturas"]]
        with torch.no_grad():
            x = sig["proc"](images=ims, return_tensors="pt").to(dev)
            e = sig["modelo"].get_image_features(pixel_values=x["pixel_values"].to(sig["modelo"].dtype))
            e = e if torch.is_tensor(e) else e.pooler_output
            v = torch.nn.functional.normalize(e.float(), dim=-1).cpu().numpy().astype("float32")
        np.save(arq, v); vets.append(v)
    if not (sig and buscas and itens): return itens, ruins, [[0.0] * len(itens) for _ in buscas]
    amostra = None
    if S is not None:      # S = quadros.Quadros do índice (SigLIP); 1 a cada 4 itens, só os que têm vetor
        a = S.itens(np.arange(0, S.n, 4)); tem = a.max(np.abs(a.F).max(axis=1)) > 0
        amostra = (a, tem) if tem.sum() > 50 else None
    def linha(t):
        q = sig_texto(t); s = np.array([float((v @ q).max()) for v in vets])
        if amostra is not None: r = amostra[0].max(amostra[0].F @ q)[amostra[1]]; return (s - r.mean()) / (r.std() + 1e-6)
        return (s - 0.02) / 0.03   # sem índice próprio: média e desvio típicos do SigLIP 2
    M = [linha(b.get("q") or b["fala"]) + linha(b["fala"]) for b in buscas]
    return itens, ruins, [[round(float(x), 2) for x in l] for l in M]
