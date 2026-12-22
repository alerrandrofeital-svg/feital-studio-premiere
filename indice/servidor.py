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
    import indexar, quadros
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
        # vetores do SigLIP na ordem do índice atual (pela chave caminho|tamanho|data), um ou mais quadros por item,
        # com o segundo de cada quadro (quadros.Quadros). Quem não tem vetor fica com 1 quadro zerado (S_tem = False).
        arq_v, arq_c = indexar.DADOS / "siglip-vetores.npy", indexar.DADOS / "siglip-chaves.json"
        if not sig or not arq_v.exists() or not arq_c.exists(): return None
        m = (arq_v.stat().st_mtime, arq_c.stat().st_mtime, c["mtime"])
        if c.get("S_mtime") == m: return c.get("S")
        import indexar_siglip
        S, tem = quadros.siglip_alinhado(c["itens"], arq_v, arq_c, indexar_siglip.chave)
        c["S"], c["S_tem"], c["S_mtime"] = S, tem, m
        return S

    # "texto queimado na tela" (legenda de TikTok, título, chamada): nota pelo SigLIP 2, comparando com frases com e sem texto.
    # >= 0.022 quase sempre tem texto; 0.01–0.022 é duvidoso; abaixo disso, limpo. Calculado uma vez por versão do índice.
    TXT_FORTE, TXT_FRACO, VERDE_FORTE = 0.022, 0.010, 0.030   # VERDE: chroma key / fundo liso (overlay, meme), não é b-roll pronto
    def texto_tela(c):
        S = sig_vetores(c)
        if S is None: return None
        if c.get("T_mtime") == c.get("S_mtime"): return c["T"]
        com = np.stack([sig_texto(q) for q in ("a video frame with big caption text written on the screen", "a tiktok video with text overlay and subtitles", "a screenshot with words and letters on top of the image")])
        sem = np.stack([sig_texto(q) for q in ("a clean video frame without any text", "a cinematic stock footage shot with no words", "a photo of a scene with no writing")])
        T = S.mediana((S.F @ com.T).max(axis=1) - (S.F @ sem.T).max(axis=1))
        T[~c["S_tem"]] = 0.0
        ver = np.stack([sig_texto(q) for q in ("a plain green screen chroma key background", "a solid bright green screen with nothing on it", "a blank solid color background")])
        cena = np.stack([sig_texto(q) for q in ("a video frame of a real scene with people or objects", "a photo of a kitchen, a person, food or nature", "a cinematic stock footage shot")])
        G = S.mediana((S.F @ ver.T).max(axis=1) - (S.F @ cena.T).max(axis=1))
        G[~c["S_tem"]] = -1.0
        c["T"], c["G"], c["T_mtime"] = T.astype("float32"), G.astype("float32"), c.get("S_mtime")
        return c["T"]

    # "só homens idosos" (saúde masculina): nota de mulher e de gente jovem por quadro, contra senhor / cena sem gente.
    # >= 0.015 em algum quadro: quase sempre tem mulher (ou jovem/criança) em cena. Calibrado em 15 mil arquivos.
    PESSOA_FORTE, CASAL_FORTE = 0.015, 0.030
    def pessoas(c):
        S = sig_vetores(c)
        if S is None: return None
        if c.get("P_mtime") == c.get("S_mtime"): return c["P"]
        def tx(qs): return np.stack([sig_texto(q) for q in qs])
        ok = np.maximum((S.F @ tx(("a photo of an elderly man", "an old man with gray hair", "a senior man in his sixties", "a grandfather", "a middle aged man")).T).max(axis=1),
                        (S.F @ tx(("a photo of food on a table", "an object close up", "a landscape with no people", "a 3d render of human anatomy", "a hand holding something", "an empty room")).T).max(axis=1))
        mul = S.max((S.F @ tx(("a photo of a woman", "an elderly woman with gray hair", "a young woman", "a girl", "a grandmother")).T).max(axis=1) - ok)
        jov = S.max((S.F @ tx(("a young man in his twenties", "a young adult man in his thirties", "a teenage boy", "a child", "a baby")).T).max(axis=1) - ok)
        # casal / mulher ao fundo: o homem em primeiro plano esconde a mulher nas notas acima; compara com "homem sozinho"
        so = (S.F @ tx(("a man alone", "a single man by himself", "an elderly man alone", "a photo of food on a table", "an object close up", "a landscape with no people", "a 3d render of human anatomy", "a hand holding something")).T).max(axis=1)
        cas = S.max((S.F @ tx(("a man and a woman together", "a couple sitting on a bed", "a man with his wife", "a woman in the background behind a man")).T).max(axis=1) - so)
        P = np.maximum(np.maximum(mul, jov), cas - (CASAL_FORTE - PESSOA_FORTE))
        # idade: "homem de 30/40 anos" contra "senhor ou cena sem gente", na mediana dos quadros. Senhores ficam >= +0,01,
        # o rapaz com dor de barriga (teste do cravo, 22/12/2026) ficou em -0,02: abaixo de -0,008 sai.
        V = tx(("a photo of an elderly man", "an old man with gray hair", "a senior man in his sixties", "a grandfather"))
        N = tx(("a photo of food on a table", "an object close up", "a landscape with no people", "a 3d render of human anatomy", "a hand holding something", "an empty room"))
        Y = tx(("a young man in his twenties", "a young adult man in his thirties", "a man in his thirties", "a middle aged man in his forties"))
        idade = S.mediana((S.F @ Y.T).max(axis=1) - np.maximum((S.F @ V.T).max(axis=1), (S.F @ N.T).max(axis=1)))
        P = np.where(idade > 0.008, 1.0, P); P[~c["S_tem"]] = -1.0
        # o nome do arquivo também conta: "old-woman-taking-a-pill" passou pela imagem (senhora de cabelo curto)
        import re as _re
        if "nrel" not in c: c["nrel"] = [indexar._norm(i["rel"]) for i in c["itens"]]
        rx = _re.compile(r"(^|[^a-z])(woman|women|womans|girl|girls|lady|ladies|female|wife|grandmother|grandma|mother|mom|daughter|mulher|mulheres|senhora|senhoras|idosa|idosas|esposa|menina|meninas|garota|garotas|moca|mocas|mae|filha|young|youth|teen|teenager|teenagers|kid|kids|child|children|boy|boys|baby|crianca|criancas|bebe|jovem|jovens|adolescente)([^a-z]|$)")
        P[np.array([bool(rx.search(r.replace("\\", " ").replace("/", " "))) for r in c["nrel"]])] = 1.0
        c["P"], c["P_mtime"] = P.astype("float32"), c.get("S_mtime")
        return c["P"]

    # frasco / embalagem em destaque (regra: produto não aparece). >= 0.04: quase sempre suplemento, caixa de remédio ou packshot.
    PRODUTO_FORTE = 0.04
    def produto(c):
        S = sig_vetores(c)
        if S is None: return None
        if c.get("F_mtime") == c.get("S_mtime"): return c["F"]
        def tx(qs): return np.stack([sig_texto(q) for q in qs])
        fr = (S.F @ tx(("a supplement bottle with a brand label", "a jar of capsules, product packshot", "a product package held up to the camera", "a bottle of dietary supplement pills on a table", "a branded product box advertisement")).T).max(axis=1)
        ok = (S.F @ tx(("a person", "a man talking", "food in a kitchen", "a glass of tea", "a landscape", "a 3d render of human anatomy", "a doctor", "an empty glass jar")).T).max(axis=1)
        F = S.max(fr - ok); F[~c["S_tem"]] = -1.0
        c["F"], c["F_mtime"] = F.astype("float32"), c.get("S_mtime")
        return c["F"]

    def indice():
        arq = indexar.DADOS / "indice.json"
        if not arq.exists(): return None
        m = arq.stat().st_mtime
        if cache["mtime"] != m:
            cache.pop("durs", None); cache.pop("nrel", None); cache.pop("naoBroll", None)
            its = json.loads(arq.read_text(encoding="utf-8"))
            cache.update(mtime=m, itens=its, Q=quadros.de_clip(np.load(indexar.DADOS / "vetores.npy").astype("float32"), its), N=np.load(indexar.DADOS / "nomes.npy").astype("float32"))
            for k0 in ("S", "S_mtime", "pos", "pos_nt"): cache.pop(k0, None)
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
                responde({"id": pid, "ok": True, "novos": len(novos), "total": len(atuais), "indexados": len(itens), "antigos": sum(1 for i in itens if len(i.get("miniaturas") or []) > 1 and i.get("qv") != quadros.VERSAO)}); continue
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
                Q = c["Q"]; sq = Q.F @ q; img = Q.max(sq); nome = c["N"] @ q
                seg = Q.melhor_seg(sq)                                       # segundo do quadro que mais combina (IA antiga)
                S = sig_vetores(c)
                if S is not None:
                    # notas em "desvios": imagem pelo SigLIP 2 (quem ainda não tem vetor usa a IA antiga) + nome da pasta/arquivo
                    z = lambda a: (a - a.mean()) / (a.std() + 1e-6)
                    ss = S.F @ sig_texto(p["q"]); si = S.max(ss)
                    seg = np.where(c["S_tem"], S.melhor_seg(ss), seg)        # com SigLIP: o segundo vem dele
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
                # pastas que a busca ignora (referências, memes, projetos de outro canal): nomes no config.json, "ignorar"
                try: ign = tuple(w for w in (indexar._norm(x).strip() for x in (indexar.config().get("ignorar") or ["referencias", "referencia", "refs"])) if w)
                except Exception: ign = ("referencias", "referencia", "refs")
                if c.get("ign_chave") != ign:
                    if "nrel" not in c: c["nrel"] = [indexar._norm(i["rel"]) for i in c["itens"]]
                    c["ign"] = [any((" " + w + " ") in (" " + " ".join(r.split()) + " ") for w in ign) for r in c["nrel"]]; c["ign_chave"] = ign
                if "durs" not in c: c["durs"] = np.array([float(i.get("duracao") or 0) for i in c["itens"]], dtype="float32")
                nota = nota - pena * np.clip((c["durs"] - 30) / 90, 0, 1)      # vídeos longos (criativos, avatares, gravações) descem
                extra, razao, ocultos = aprendido(c, p["q"])                 # o que você já escolheu / etiquetou
                nota = nota + extra
                # semTexto: tira o que tem texto queimado e empurra pra baixo o duvidoso
                Tt = texto_tela(c) if (p.get("semTexto") or p.get("comNotaTexto")) else None
                if Tt is not None and p.get("semTexto"):
                    nota = nota - 1.2 * np.clip((Tt - TXT_FRACO) / (TXT_FORTE - TXT_FRACO), 0, 1) * (1 if S is not None else 0.05)
                Pp = pessoas(c) if p.get("soHomensIdosos") else None
                if Pp is not None:   # o nome diz que é senhor: sobe um pouco (o "homem de 30 e poucos" com dor de barriga ganhava do "old man")
                    import re as _re2
                    if "velho" not in c: c["velho"] = np.array([bool(_re2.search(r"(^|[^a-z])(old|elderly|senior|grandfather|grandpa|idoso|idosos|senhor|avo|aposentado)([^a-z]|$)", r.replace("\\", " ").replace("/", " "))) for r in c["nrel"]]) if "nrel" in c else None
                    if c.get("velho") is not None: nota = nota + 0.15 * float(np.std(nota)) * c["velho"]
                Fp = produto(c) if p.get("semProduto") else None
                maxdur = float(p.get("maxdur") or 0)
                res, vistos = [], set()
                for k in np.argsort(-nota):
                    it = c["itens"][k]
                    if k in ocultos: continue
                    if p.get("tipo") and it["tipo"] != p["tipo"]: continue
                    if maxdur and it["tipo"] == "video" and (it.get("duracao") or 0) > maxdur: continue
                    if p.get("pasta") and p["pasta"].lower() not in it["caminho"].lower(): continue
                    if it.get("representante") is False: continue      # cópia: a busca mostra só a melhor versão
                    if Tt is not None and p.get("semTexto") and it["tipo"] == "video" and (Tt[k] >= TXT_FORTE or c["G"][k] >= VERDE_FORTE): continue   # texto queimado na tela / fundo verde
                    if c["ign"][k] and not p.get("pasta"): continue      # pasta ignorada (referências etc.)
                    if Pp is not None and it["tipo"] == "video" and Pp[k] >= PESSOA_FORTE: continue   # mulher ou jovem em cena (saúde masculina)
                    if Fp is not None and it["tipo"] == "video" and Fp[k] >= PRODUTO_FORTE: continue   # frasco / embalagem em destaque
                    if not p.get("incluirCriativos") and c["naoBroll"][k]: continue   # avatar ou criativo pronto: não é b-roll
                    dup = (Path(it["caminho"]).name.lower(), it["tamanho"])
                    if dup in vistos: continue
                    vistos.add(dup)
                    res.append({"caminho": it["caminho"], "rel": it["rel"], "tipo": it["tipo"], "duracao": it.get("duracao") or 0,
                                "largura": it.get("largura"), "altura": it.get("altura"), "miniaturas": it.get("miniaturas") or [], "versoes": it.get("versoes", 1), "nota": round(float(nota[k]), 4),
                                "melhorSeg": round(float(seg[k]), 2) if it["tipo"] == "video" else 0, "tempos": it.get("tempos"),
                                "escolhidoPara": razao[k][0] if k in razao else None, "texto": round(float(Tt[k]), 4) if Tt is not None else None} | info_de(c, it["caminho"], k))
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
            if p["cmd"] == "frases":
                # vetores de texto (mesmo modelo multilíngue da busca) para o "% avatar" das frases
                E = modelo.encode(p.get("textos", []), normalize_embeddings=True, convert_to_numpy=True, batch_size=64, show_progress_bar=False)
                responde({"id": pid, "ok": True, "vet": [[round(float(v), 5) for v in e] for e in E]}); continue
            if p["cmd"] == "texto":
                # nota de "texto na tela" de arquivos (pra revisar o que já está na timeline)
                c = indice(); Tt = texto_tela(c) if c else None; out, verde = {}, {}
                for cam in p.get("caminhos", []):
                    k = k_de(c, cam) if c else None
                    out[cam] = round(float(Tt[k]), 4) if (Tt is not None and k is not None) else None
                    verde[cam] = round(float(c["G"][k]), 4) if (Tt is not None and k is not None) else None
                responde({"id": pid, "ok": True, "texto": out, "forte": TXT_FORTE, "verde": verde, "verdeForte": VERDE_FORTE}); continue
            if p["cmd"] == "material":
                # 📁 material deste bloco: lê só os arquivos e pastas escolhidos e dá a nota de cada arquivo pra cada frase
                import material
                c = indice(); S = sig_vetores(c) if c else None
                itens, ruins, notas = material.notas(p.get("fontes") or p["pasta"], p.get("buscas", []), sig, sig_texto, dev, S)
                responde({"id": pid, "ok": True, "itens": [i | {"material": True} | (info_de(c, i["caminho"], k_de(c, i["caminho"])) if c else {}) for i in itens], "ruins": ruins, "notas": notas}); continue
            if p["cmd"] == "info":
                c = indice()
                responde({"id": pid, "ok": True, "info": {cam: info_de(c, cam, k_de(c, cam)) for cam in p.get("caminhos", [])}}); continue
            responde({"id": pid, "ok": False, "erro": "comando desconhecido"})
        except Exception as e:
            responde({"id": p.get("id") if isinstance(p, dict) else None, "ok": False, "erro": str(e)})


if __name__ == "__main__":
    main()
