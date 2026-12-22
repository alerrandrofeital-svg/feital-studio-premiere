"""Índice de assets com IA local (CLIP multilíngue, roda na GPU).

Uso:
  python indexar.py              -> atualiza o índice (só o que é novo/alterado/apagado)
  python indexar.py --contar     -> só conta o que mudou, sem processar (rápido)
  python indexar.py --mais-quadros [--limite N] -> refaz os vídeos do formato antigo (3 quadros) no novo
                                   (1 quadro a cada ~3 s, até 12, com o segundo de cada um). Pode parar e continuar.
Pastas em config.json. Dados em dados/ (indice.json, vetores.npy, miniaturas/).
vetores.npy: uma linha por quadro; item["tempos"] = segundo de cada quadro (quadros.py explica o formato).
"""
import hashlib, json, os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get("INDICE_DADOS") or AQUI / "dados"); MINI = DADOS / "miniaturas"
VIDEO = {".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v", ".mxf"}
IMAGEM = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MODELO_IMG = "clip-ViT-B-32"
MODELO_TXT = "sentence-transformers/clip-ViT-B-32-multilingual-v1"


import unicodedata as _ud
def _norm(s):
    s = _ud.normalize("NFD", str(s)); s = "".join(c for c in s if _ud.category(c) != "Mn").lower()
    return "".join(c if c.isalnum() else " " for c in s)
def bonus_nome(itens, consulta):
    import numpy as np
    pal = [w for w in _norm(consulta).split() if len(w) > 2]
    if not pal: return np.zeros(len(itens), dtype="float32")
    return np.array([sum(1 for w in pal if w in _norm(i["rel"])) / len(pal) for i in itens], dtype="float32")


def config():
    return json.loads(Path(os.environ.get("INDICE_CONFIG") or AQUI / "config.json").read_text(encoding="utf-8"))


def carregar():
    """Itens + vetores de cada item (lista, um array (quadros, 512) por item) + vetores dos nomes.
    O formato antigo (n, 3, 512) é convertido: os itens ganham "tempos" (10%, 50%, 90%)."""
    import numpy as np, quadros
    arq = DADOS / "indice.json"
    if not arq.exists():
        return [], [], np.zeros((0, 512), dtype="float16")
    itens = json.loads(arq.read_text(encoding="utf-8"))
    V = np.load(DADOS / "vetores.npy"); n = np.load(DADOS / "nomes.npy")
    if V.ndim == 3:
        por_item = []
        for it, v in zip(itens, V):
            if len(it.get("miniaturas") or []) <= 1:       # foto ou vídeo curtinho: 1 quadro só, já vale como formato novo
                por_item.append(v[:1]); it["tempos"] = [0.0]; it["qv"] = quadros.VERSAO
            else:
                por_item.append(v); it["tempos"] = quadros.tempos_legado(it.get("duracao"), len(v))
        return itens, por_item, n
    Q = quadros.de_clip(V, itens)
    return itens, [V[Q.ini[k]:Q.ini[k + 1]] for k in range(Q.n)], n


def salvar(itens, por_item, n):
    import numpy as np
    DADOS.mkdir(parents=True, exist_ok=True)
    for it, x in zip(itens, por_item):
        if len(it.get("tempos") or [0.0]) != len(x): raise ValueError("tempos e quadros não batem: " + it["caminho"])
    v = np.concatenate(por_item).astype("float16") if por_item else np.zeros((0, 512), dtype="float16")
    tmp = DADOS / "indice.tmp.json"
    tmp.write_text(json.dumps(itens, ensure_ascii=False), encoding="utf-8")
    np.save(DADOS / "vetores.npy", v); np.save(DADOS / "nomes.npy", n)
    os.replace(tmp, DADOS / "indice.json")


def varrer(pastas):
    achados = []
    for raiz in pastas:
        raiz = Path(raiz)
        if not raiz.exists():
            print(f"  (pasta não encontrada: {raiz})"); continue
        for dp, _, fs in os.walk(raiz):
            for f in fs:
                ext = Path(f).suffix.lower()
                if ext in VIDEO or ext in IMAGEM:
                    p = Path(dp) / f
                    try:
                        st = p.stat()
                    except OSError:
                        continue
                    achados.append({"caminho": str(p), "raiz": str(raiz), "rel": str(p.relative_to(raiz)),
                                    "tipo": "video" if ext in VIDEO else "imagem", "tamanho": st.st_size, "mtime": int(st.st_mtime)})
    return achados


def chave(i):  # identifica o mesmo arquivo mesmo se ele mudar de pasta
    return (Path(i["caminho"]).name.lower(), i["tamanho"], i["mtime"])


def ffprobe(p):
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration",
                            "-of", "json", p], capture_output=True, text=True, timeout=60)
        j = json.loads(r.stdout or "{}"); s = (j.get("streams") or [{}])[0]
        return float((j.get("format") or {}).get("duration") or 0), s.get("width"), s.get("height")
    except Exception:
        return 0.0, None, None


def miniaturas(item):
    """Extrai 1 quadro a cada ~3 s (no máximo 12) em 320 px. Devolve a lista de caminhos
    e grava em item["tempos"] o segundo de cada quadro que saiu (sem nenhum: [0.0], vetor zerado)."""
    import quadros
    h = hashlib.sha1(item["caminho"].encode("utf-8")).hexdigest()[:16]
    saida, tempos = [], []
    item["qv"] = quadros.VERSAO
    if item["tipo"] == "imagem":
        alvo = MINI / f"{h}_0.jpg"
        try: subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", item["caminho"], "-frames:v", "1", "-vf", "scale=320:-2", str(alvo)], capture_output=True, timeout=60)
        except subprocess.TimeoutExpired: pass
        if alvo.exists(): saida.append(str(alvo))
        item["duracao"], item["largura"], item["altura"] = 0, None, None
        item["tempos"] = [0.0]; _limpa(h, len(saida))
        return saida
    dur, w, hh = ffprobe(item["caminho"])
    item["duracao"], item["largura"], item["altura"] = round(dur, 2), w, hh
    for t in quadros.tempos_novos(dur):
        alvo = MINI / f"{h}_{len(saida)}.jpg"
        try: alvo.unlink()
        except OSError: pass
        try: subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.2f}", "-i", item["caminho"], "-frames:v", "1", "-vf", "scale=320:-2", "-q:v", "4", str(alvo)],
                            capture_output=True, timeout=120)
        except subprocess.TimeoutExpired: pass
        if alvo.exists(): saida.append(str(alvo)); tempos.append(t)
    item["tempos"] = tempos or [0.0]; _limpa(h, len(saida))
    return saida


def _limpa(h, de):
    """Apaga miniaturas velhas que sobraram (o vídeo tinha mais quadros antes)."""
    for k in range(de, 16):
        try: (MINI / f"{h}_{k}.jpg").unlink()
        except OSError: pass


def texto_do_nome(item):
    partes = list(Path(item["rel"]).parts)
    nome = Path(partes[-1]).stem
    for c in "_-.":
        nome = nome.replace(c, " ")
    return " / ".join(partes[:-1] + [nome])


def main():
    import numpy as np, quadros
    contar = "--contar" in sys.argv
    mais = "--mais-quadros" in sys.argv
    limite = int(sys.argv[sys.argv.index("--limite") + 1]) if "--limite" in sys.argv else 0
    cfg = config()
    t0 = time.time()
    itens, VI, N = carregar()
    if not cfg.get("pastas"):
        print("Nenhuma pasta de vídeos escolhida. Escolha em Ajustes > Pastas do b-roll."); sys.exit(2)
    atuais = varrer(cfg["pastas"])
    velho = {i["caminho"]: k for k, i in enumerate(itens)}
    por_chave = {chave(i): k for k, i in enumerate(itens)}
    manter, novos, movidos = [], [], 0
    for a in atuais:
        k = velho.get(a["caminho"])
        if k is not None and itens[k]["tamanho"] == a["tamanho"] and itens[k]["mtime"] == a["mtime"]:
            manter.append((k, a)); continue
        k2 = por_chave.get(chave(a))
        if k2 is not None:
            manter.append((k2, a)); movidos += 1; continue
        novos.append(a)
    apagados = len(itens) - len({k for k, _ in manter})
    antigos = sum(1 for k, _ in manter if itens[k].get("qv") != quadros.VERSAO)
    print(f"{len(atuais)} arquivos nas pastas | {len(novos)} novos/alterados | {movidos} movidos | {apagados} saíram do índice | {antigos} ainda com 3 quadros")
    if contar:
        print(json.dumps({"novos": len(novos), "movidos": movidos, "apagados": apagados, "total": len(atuais), "antigos": antigos})); return

    # base: o que já estava indexado e continua existindo
    base = [dict(itens[k], **{x: a[x] for x in ("caminho", "raiz", "rel", "tamanho", "mtime")}) for k, a in manter]
    BV = [VI[k] for k, _ in manter]; N2 = N[[k for k, _ in manter]] if manter else N[:0]
    refazer = []        # --mais-quadros: posições na base dos vídeos do formato antigo (ficam no índice até serem refeitos)
    if mais:
        refazer = [p for p, it in enumerate(base) if it.get("qv") != quadros.VERSAO]
        if limite: refazer = refazer[:limite]
    trabalho = [dict(base[p], _pos=p) for p in refazer] + novos
    if not trabalho:
        salvar(base, BV, N2); print(f"Índice salvo: {len(base)} arquivos em {time.time() - t0:.0f} s")
        import duplicados; duplicados.agrupar(); return

    import torch
    from PIL import Image
    from sentence_transformers import SentenceTransformer
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"  carregando modelos ({dev})…", flush=True)
    mi = SentenceTransformer(MODELO_IMG, device=dev); mt = SentenceTransformer(MODELO_TXT, device=dev)
    MINI.mkdir(parents=True, exist_ok=True)
    def proc(a):
        a["miniaturas"] = miniaturas(a); return a

    # processa em lotes e salva depois de cada um (se parar no meio, continua de onde parou)
    LOTE = cfg.get("lote", 400)
    nq = 0
    for ini in range(0, len(trabalho), LOTE):
        lote = trabalho[ini:ini + LOTE]
        with ThreadPoolExecutor(max_workers=cfg.get("processos", 6)) as ex:
            list(ex.map(proc, lote))
        vn = [np.zeros((len(a["tempos"]), 512), dtype="float16") for a in lote]
        lista = [(i, j, p) for i, a in enumerate(lote) for j, p in enumerate(a["miniaturas"])]
        nq += len(lista)
        for b in range(0, len(lista), 256):
            imgs = []
            for _, _, p in lista[b:b + 256]:
                try: imgs.append(Image.open(p).convert("RGB"))
                except Exception: imgs.append(Image.new("RGB", (32, 32)))
            e = mi.encode(imgs, batch_size=64, convert_to_numpy=True, normalize_embeddings=True)
            for (i, j, _), vec in zip(lista[b:b + 256], e): vn[i][j] = vec
        nn = mt.encode([texto_do_nome(a) for a in lote], batch_size=128, convert_to_numpy=True, normalize_embeddings=True).astype("float16")
        agora = int(time.time())
        add_i, add_v, add_n = [], [], []
        for a, v, nv in zip(lote, vn, nn):
            a = dict(a, indexado=agora); p = a.pop("_pos", None)
            if p is not None: base[p], BV[p], N2[p] = a, v, nv          # refeito no lugar
            else: add_i.append(a); add_v.append(v); add_n.append(nv)
        base += add_i; BV += add_v
        if add_n: N2 = np.concatenate([N2, np.stack(add_n)])
        salvar(base, BV, N2)
        feitos = ini + len(lote); passou = time.time() - t0
        falta = passou / feitos * (len(trabalho) - feitos)
        print(f"  {feitos}/{len(trabalho)} indexados e salvos ({nq} quadros; {passou / 60:.0f} min, faltam ~{falta / 60:.0f} min)", flush=True)

    print(f"Índice salvo: {len(base)} arquivos em {time.time() - t0:.0f} s")
    import duplicados          # reagrupa os repetidos (assinaturas só dos novos)
    duplicados.agrupar()

if __name__ == "__main__":
    main()
