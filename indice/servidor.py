"""Servidor de busca do índice (fica aberto enquanto o painel do Premiere estiver aberto).
Protocolo: uma linha JSON por pedido no stdin, uma linha JSON por resposta no stdout.
  {"id":1,"cmd":"buscar","q":"impressora 3d","n":24,"tipo":"video"}
  {"id":2,"cmd":"contar"}
  {"id":3,"cmd":"ping"}
"""
import io, json, os, sys
os.environ.setdefault("TQDM_DISABLE", "1"); os.environ.setdefault("TRANSFORMERS_VERBOSITY", "error"); os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
saida = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", line_buffering=True)
entrada = io.TextIOWrapper(sys.stdin.buffer, encoding="utf-8")


def responde(d):
    saida.write(json.dumps(d, ensure_ascii=False) + "\n"); saida.flush()


def main():
    import numpy as np, torch
    from sentence_transformers import SentenceTransformer
    import indexar
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    modelo = SentenceTransformer(indexar.MODELO_TXT, device=dev)
    cache = {"mtime": None}
    # SigLIP 2: IA de imagem mais nova (reconhece cravo, canela...). Usada quando os vetores dela existem.
    sig = {}
    try:
        from transformers import AutoModel, AutoProcessor
        import indexar_siglip
        if (indexar.DADOS / "siglip-vetores.npy").exists():
            sig["modelo"] = AutoModel.from_pretrained(indexar_siglip.MODELO, torch_dtype=torch.float16 if dev == "cuda" else torch.float32).to(dev).eval()
            sig["proc"] = AutoProcessor.from_pretrained(indexar_siglip.MODELO)
    except Exception as e:
        sig = {}
    def sig_texto(q):
        with torch.no_grad():
            x = sig["proc"](text=[q.lower()], return_tensors="pt", padding="max_length", max_length=64).to(dev)
            e = sig["modelo"].get_text_features(input_ids=x["input_ids"])
            e = e if torch.is_tensor(e) else e.pooler_output
            return torch.nn.functional.normalize(e.float(), dim=-1)[0].cpu().numpy().astype("float32")
    def sig_vetores(c):
        # vetores do SigLIP na ordem do índice atual (pela chave caminho|tamanho|data); quem não tem fica zerado
        arq_v, arq_c = indexar.DADOS / "siglip-vetores.npy", indexar.DADOS / "siglip-chaves.json"
        if not sig or not arq_v.exists() or not arq_c.exists(): return None
        m = (arq_v.stat().st_mtime, c["mtime"])
        if c.get("S_mtime") == m: return c.get("S")
        import indexar_siglip
        Vs = np.load(arq_v); pos = {k: n for n, k in enumerate(json.loads(arq_c.read_text(encoding="utf-8")))}
        S = np.zeros((len(c["itens"]), Vs.shape[1], Vs.shape[2]), dtype="float32")
        tem = np.zeros(len(c["itens"]), dtype=bool)
        for k, it in enumerate(c["itens"]):
            n = pos.get(indexar_siglip.chave(it))
            if n is not None: S[k] = Vs[n]; tem[k] = bool(Vs[n].any())
        c["S"], c["S_tem"], c["S_mtime"] = S, tem, m
        return S

    def indice():
        arq = indexar.DADOS / "indice.json"
        if not arq.exists(): return None
        m = arq.stat().st_mtime
        if cache["mtime"] != m:
            cache.pop("durs", None); cache.pop("nrel", None); cache.pop("naoBroll", None)
            cache.update(mtime=m, itens=json.loads(arq.read_text(encoding="utf-8")),
                         V=np.load(indexar.DADOS / "vetores.npy").astype("float32"), N=np.load(indexar.DADOS / "nomes.npy").astype("float32"))
        return cache

    def bonus(c, consulta):
        # fração das palavras da busca que aparecem no caminho do arquivo (caminhos normalizados ficam em cache)
        if "nrel" not in c: c["nrel"] = [indexar._norm(i["rel"]) for i in c["itens"]]
        pal = [w for w in indexar._norm(consulta).split() if len(w) > 2]
        if not pal: return 0
        return np.array([sum(1 for w in pal if w in r) for r in c["nrel"]], dtype="float32") / len(pal)


    # ---------------- áudio (CLAP + tradutor), carregados só quando precisar ----------------
    aud = {"mtime": None}
    GLOSSARIO = [("trilha sonora", "soundtrack music"), ("efeito sonoro", "sound effect"), ("efeitos sonoros", "sound effects"), ("trilha", "music"),
                 ("música", "music"), ("musica", "music"), ("sfx", "sound effect"), ("batida", "beat"), ("impacto", "impact hit"), ("narração", "narration"),
                 ("violão", "acoustic guitar"), ("bateria", "drums"), ("suspense", "suspense"), ("animada", "upbeat"), ("calma", "calm"), ("tensa", "tense")]
    def audio_pronto():
        if "modelo" not in aud:
            import torch
            from transformers import ClapModel, ClapProcessor, MarianMTModel, MarianTokenizer
            import indexar_audio
            aud["torch"] = torch; aud["vet"] = indexar_audio._vet
            aud["modelo"] = ClapModel.from_pretrained(indexar_audio.MODELO).to(dev).eval(); aud["proc"] = ClapProcessor.from_pretrained(indexar_audio.MODELO)
            aud["tok"] = MarianTokenizer.from_pretrained("Helsinki-NLP/opus-mt-ROMANCE-en"); aud["mt"] = MarianMTModel.from_pretrained("Helsinki-NLP/opus-mt-ROMANCE-en")
        arq = indexar.DADOS / "audio-indice.json"
        if not arq.exists(): return None
        m = arq.stat().st_mtime
        if aud["mtime"] != m:
            aud.update(mtime=m, itens=json.loads(arq.read_text(encoding="utf-8")), V=np.load(indexar.DADOS / "audio-vetores.npy").astype("float32"))
        return aud
    def traduz(q):
        t = q.lower()
        for pt, en in GLOSSARIO: t = t.replace(pt, en)
        if all(ord(ch) < 128 for ch in t) and not any(w in t.split() for w in ("de", "com", "para", "uma", "um", "que")): return t
        out = aud["mt"].generate(**aud["tok"]([t], return_tensors="pt", padding=True), max_new_tokens=40)
        return aud["tok"].decode(out[0], skip_special_tokens=True)

    # ---------------- aprendizado: escolhas, etiquetas e usos (dados/aprendizado.json) ----------------
    APR = indexar.DADOS / "aprendizado.json"
    try: apr = json.loads(APR.read_text(encoding="utf-8"))
    except Exception: apr = {}
    for k0, v0 in (("escolhas", []), ("etiquetas", {}), ("usos", {})): apr.setdefault(k0, v0)
    usos_proj = {"mtime": None, "d": {}}
    def salva_apr():
        tmp = APR.with_suffix(".tmp"); tmp.write_text(json.dumps(apr, ensure_ascii=False), encoding="utf-8"); os.replace(tmp, APR)
    def usos_projetos():
        arq = indexar.DADOS / "usos-projetos.json"
        if arq.exists() and usos_proj["mtime"] != arq.stat().st_mtime:
            usos_proj.update(mtime=arq.stat().st_mtime, d=json.loads(arq.read_text(encoding="utf-8")))
        return usos_proj["d"]
    PARADAS = {"de", "da", "do", "das", "dos", "com", "para", "uma", "um", "que", "na", "no", "nas", "nos", "em", "the", "and", "with"}
    def palavras(t):
        out = set()
        for w in indexar._norm(t).replace("-", " ").split():
            if len(w) <= 3 or w in PARADAS: continue
            out.add(w[:-1] if w.endswith("s") and len(w) > 4 else w)
        return out
    vet_q = {}
    def vq(t):
        t = t.strip().lower()
        if t not in vet_q:
            vet_q[t] = sig_texto(t) if sig else modelo.encode([t], normalize_embeddings=True, convert_to_numpy=True)[0].astype("float32")
        return vet_q[t]
    def parecido(a, b):
        # 0..1: quanto a busca "a" é a mesma ideia de "b" (palavra em comum ou significado bem próximo)
        if a.strip().lower() == b.strip().lower(): return 1.0
        lex = 0.75 if palavras(a) & palavras(b) else 0.0
        sem = float(np.clip((float(vq(a) @ vq(b)) - (0.80 if sig else 0.965)) / (0.15 if sig else 0.03), 0, 1))
        return max(lex, sem)
    def pos_de(c):
        # caminho (minúsculo) -> posição no índice; e nome+tamanho, pra achar arquivos que mudaram de pasta
        if "pos" not in c:
            c["pos"] = {i["caminho"].lower(): k for k, i in enumerate(c["itens"])}
            c["pos_nt"] = {(Path(i["caminho"]).name.lower(), i.get("tamanho")): k for k, i in enumerate(c["itens"])}
        return c["pos"], c["pos_nt"]
    def k_de(c, caminho, nome=None, tam=None):
        pos, pnt = pos_de(c)
        k = pos.get(str(caminho).lower())
        if k is None and nome: k = pnt.get((str(nome).lower(), tam))
        return k
    def aprendido(c, consulta):
        n = len(c["itens"]); extra = np.zeros(n, dtype="float32"); razao = {}; ocultos = set()
        for e in apr["escolhas"]:
            k = k_de(c, e["c"], e.get("n"), e.get("t"))
            if k is None: continue
            f = parecido(consulta, e["q"])
            if f <= 0: continue
            extra[k] += (2.5 if e["w"] > 0 else 1.0) * e["w"] * f
            if e["w"] > 0 and f >= razao.get(k, ("", 0))[1]: razao[k] = (e["q"], f)
        for cam, et in apr["etiquetas"].items():
            k = k_de(c, cam, et.get("n"), et.get("t"))
            if k is None: continue
            tags = et.get("m", [])
            if "não mostrar" in tags: ocultos.add(k); continue
            for tg in tags:
                if tg in ("favorito",): extra[k] += 0.4; continue
                if parecido(consulta, tg) >= 0.75: extra[k] += 3.0; razao[k] = ("🏷 " + tg, 1.0); break
        up = usos_projetos()
        if up:
            for cam, lista in up.items():
                k = k_de(c, cam)
                if k is not None: extra[k] += 0.06 * float(np.log1p(min(len(lista), 15)))
        return np.clip(extra, -1.5, 4.5), razao, ocultos
    def info_de(c, caminho, k):
        et = apr["etiquetas"].get(caminho, {})
        auto = sorted({e["q"] for e in apr["escolhas"] if e["w"] > 0 and k_de(c, e["c"], e.get("n"), e.get("t")) == k})
        usos = list(apr["usos"].get(caminho, [])) + list(usos_projetos().get(caminho, []))
        usos.sort(key=lambda u: u.get("quando", 0))
        return {"etiquetas": et.get("m", []), "aprendidas": auto[:6], "usos": len(usos), "ultimoUso": usos[-1] if usos else None}

    indice(); bonus(cache, "aquecer")   # carrega o índice e o cache já na abertura
    responde({"id": 0, "ok": True, "pronto": True, "dispositivo": dev})
    for linha in entrada:
        linha = linha.strip()
        if not linha: continue
        try:
            p = json.loads(linha); pid = p.get("id")
            if p["cmd"] == "ping":
                c = indice(); responde({"id": pid, "ok": True, "total": len(c["itens"]) if c else 0}); continue
            if p["cmd"] == "contar":
                c = indice(); itens = c["itens"] if c else []
                atuais = indexar.varrer(indexar.config()["pastas"])
                velho = {i["caminho"]: i for i in itens}; chaves = {indexar.chave(i) for i in itens}
                novos = [a for a in atuais if not (a["caminho"] in velho and velho[a["caminho"]]["tamanho"] == a["tamanho"] and velho[a["caminho"]]["mtime"] == a["mtime"]) and indexar.chave(a) not in chaves]
                responde({"id": pid, "ok": True, "novos": len(novos), "total": len(atuais), "indexados": len(itens)}); continue
            if p["cmd"] == "buscar_audio":
                a = audio_pronto()
                if not a: responde({"id": pid, "ok": False, "erro": "O índice de áudio ainda não foi criado. Escolha as pastas de áudio em Ajustes e clique em Atualizar índice."}); continue
                en = traduz(p["q"]); torch = a["torch"]
                with torch.no_grad():
                    e = a["vet"](a["modelo"].get_text_features(**a["proc"](text=[en], return_tensors="pt", padding=True).to(dev)))
                q = torch.nn.functional.normalize(e, dim=-1)[0].cpu().numpy().astype("float32")
                nota = a["V"] @ q
                res = []
                for k in np.argsort(-nota):
                    it = a["itens"][k]
                    if p.get("tipo") and it.get("tipo") != p["tipo"]: continue
                    d = it.get("duracao") or 0
                    if p.get("mindur") and d < float(p["mindur"]): continue
                    if p.get("maxdur") and d > float(p["maxdur"]): continue
                    res.append({k2: it.get(k2) for k2 in ("caminho", "duracao", "tipo", "generos", "climas", "instrumentos", "bpm")} | {"nota": round(float(nota[k]), 4)})
                    if len(res) >= int(p.get("n", 30)): break
                responde({"id": pid, "ok": True, "resultados": res, "traducao": en}); continue
            if p["cmd"] == "buscar":
                c = indice()
                if not c: responde({"id": pid, "ok": False, "erro": "O índice ainda não foi criado. Clique em Atualizar índice."}); continue
                q = modelo.encode([p["q"]], normalize_embeddings=True, convert_to_numpy=True)[0].astype("float32")
                img = (c["V"] @ q).max(axis=1); nome = c["N"] @ q
                S = sig_vetores(c)
                if S is not None:
                    # notas em "desvios": imagem pelo SigLIP 2 (quem ainda não tem vetor usa a IA antiga) + nome da pasta/arquivo
                    z = lambda a: (a - a.mean()) / (a.std() + 1e-6)
                    si = (S @ sig_texto(p["q"])).max(axis=1)
                    zi = np.where(c["S_tem"], z(np.where(c["S_tem"], si, si[c["S_tem"]].mean() if c["S_tem"].any() else 0)), z(img))
                    nota = 0.78 * zi + 0.22 * z(nome) + 0.8 * bonus(c, p["q"])
                    pena = 0.25
                else:
                    nota = 0.75 * img + 0.25 * nome + 0.06 * bonus(c, p["q"]); pena = 0.03
                if "naoBroll" not in c:
                    import re as _re
                    if "nrel" not in c: c["nrel"] = [indexar._norm(i["rel"]) for i in c["itens"]]
                    c["naoBroll"] = [("avatar" in r) or ("corpo e hooks" in r) or bool(_re.search(r"(^|[ _\-])(c\d{2,3}|h\d)([ _\-.]|$)", indexar._norm(Path(i["rel"]).name)))
                                     for r, i in zip(c["nrel"], c["itens"])]
                if "durs" not in c: c["durs"] = np.array([float(i.get("duracao") or 0) for i in c["itens"]], dtype="float32")
                nota = nota - pena * np.clip((c["durs"] - 30) / 90, 0, 1)      # vídeos longos (criativos, avatares, gravações) descem
                extra, razao, ocultos = aprendido(c, p["q"])                 # o que você já escolheu / etiquetou
                nota = nota + extra
                maxdur = float(p.get("maxdur") or 0)
                res, vistos = [], set()
                for k in np.argsort(-nota):
                    it = c["itens"][k]
                    if k in ocultos: continue
                    if p.get("tipo") and it["tipo"] != p["tipo"]: continue
                    if maxdur and it["tipo"] == "video" and (it.get("duracao") or 0) > maxdur: continue
                    if p.get("pasta") and p["pasta"].lower() not in it["caminho"].lower(): continue
                    if it.get("representante") is False: continue      # cópia: a busca mostra só a melhor versão
                    if not p.get("incluirCriativos") and c["naoBroll"][k]: continue   # avatar ou criativo pronto: não é b-roll
                    dup = (Path(it["caminho"]).name.lower(), it["tamanho"])
                    if dup in vistos: continue
                    vistos.add(dup)
                    res.append({"caminho": it["caminho"], "rel": it["rel"], "tipo": it["tipo"], "duracao": it.get("duracao") or 0,
                                "largura": it.get("largura"), "altura": it.get("altura"), "miniaturas": it.get("miniaturas") or [], "versoes": it.get("versoes", 1), "nota": round(float(nota[k]), 4),
                                "escolhidoPara": razao[k][0] if k in razao else None} | info_de(c, it["caminho"], k))
                    if len(res) >= int(p.get("n", 24)): break
                responde({"id": pid, "ok": True, "resultados": res}); continue
            if p["cmd"] == "aprender":
                # [{caminho, q, w}]: w > 0 = você escolheu esse vídeo pra essa busca; w < 0 = passou por ele e não quis
                import time
                c = indice()
                for x in p.get("itens", []):
                    q, cam, w = str(x.get("q") or "").strip(), x.get("caminho"), float(x.get("w", 1))
                    if not q or not cam: continue
                    k = k_de(c, cam) if c else None
                    it = c["itens"][k] if k is not None else {}
                    e = next((e for e in apr["escolhas"] if e["c"].lower() == cam.lower() and e["q"].lower() == q.lower()), None)
                    if e: e["w"] = float(np.clip(e["w"] + w, -1.5, 3.0)); e["quando"] = int(time.time())
                    else: apr["escolhas"].append({"c": cam, "n": Path(cam).name, "t": it.get("tamanho"), "q": q, "w": w, "quando": int(time.time())})
                salva_apr(); responde({"id": pid, "ok": True, "total": len(apr["escolhas"])}); continue
            if p["cmd"] == "etiquetar":
                c = indice(); cam = p["caminho"]; k = k_de(c, cam)
                it = c["itens"][k] if k is not None else {}
                et = apr["etiquetas"].setdefault(cam, {"n": Path(cam).name, "t": it.get("tamanho"), "m": []})
                for tg in p.get("add", []):
                    tg = str(tg).strip().lower()
                    if tg and tg not in et["m"]: et["m"].append(tg)
                et["m"] = [t for t in et["m"] if t not in [str(r).lower() for r in p.get("rem", [])]]
                if p.get("remAuto"):
                    tira = {str(r).lower() for r in p["remAuto"]}
                    apr["escolhas"] = [e for e in apr["escolhas"] if not (e["c"].lower() == cam.lower() and e["q"].lower() in tira)]
                if not et["m"]: apr["etiquetas"].pop(cam, None)
                salva_apr(); responde({"id": pid, "ok": True} | info_de(c, cam, k)); continue
            if p["cmd"] == "uso":
                import time
                for x in p.get("itens", []):
                    apr["usos"].setdefault(x["caminho"], []).append({"quando": int(time.time()), "projeto": x.get("projeto", ""), "seq": x.get("seq", "")})
                salva_apr(); responde({"id": pid, "ok": True}); continue
            if p["cmd"] == "info":
                c = indice()
                responde({"id": pid, "ok": True, "info": {cam: info_de(c, cam, k_de(c, cam)) for cam in p.get("caminhos", [])}}); continue
            responde({"id": pid, "ok": False, "erro": "comando desconhecido"})
        except Exception as e:
            responde({"id": p.get("id") if isinstance(p, dict) else None, "ok": False, "erro": str(e)})


if __name__ == "__main__":
    main()
