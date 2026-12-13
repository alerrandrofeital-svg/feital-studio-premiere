"""Histórico de uso dos b-rolls a partir dos seus projetos antigos do Premiere (só LÊ os .prproj, não mexe em nada).
Pra cada projeto, pega os vídeos/imagens que estão nas trilhas de VÍDEO das sequências e liga com o índice de assets.
Incremental (projeto já lido e sem mudança é pulado). Saída: dados/usos-projetos.json  {caminho_no_indice: [{projeto, quando}]}
Uso: python varrer_projetos.py
"""
import gzip, json, os, re, sys, time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get("INDICE_DADOS") or AQUI / "dados")
FORA = ("auto-save", "program files", "templateprojects", "\\appdata\\", "$recycle")
RE_OBJ = re.compile(r'<(\w+) Object(?:ID|UID)="([^"]+)"[^>]*>(.*?)</\1>', re.S)


def midias_do_projeto(arq):
    xml = gzip.open(arq).read().decode("utf-8", "replace")
    obj = {m.group(2): (m.group(1), m.group(3)) for m in RE_OBJ.finditer(xml)}
    ref = lambda corpo, tag: (re.search(r"<" + tag + r' ObjectU?Ref="([^"]+)"', corpo) or [None, None])[1]
    out = set()
    for tag, corpo in obj.values():
        if tag != "VideoClipTrackItem": continue
        sub = obj.get(ref(corpo, "SubClip"))
        clip = sub and obj.get(ref(sub[1], "Clip"))
        fonte = clip and obj.get(ref(clip[1], "Source"))
        media = fonte and obj.get(ref(fonte[1], "Media"))
        if not media: continue
        m = re.search(r"<ActualMediaFilePath>([^<]+)<", media[1]) or re.search(r"<FilePath>([^<]+)<", media[1])
        if m: out.add(m.group(1).replace("&amp;", "&"))
    return out


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    t0 = time.time()
    if not (DADOS / "prproj-lista.txt").exists() or not (DADOS / "indice.json").exists():
        print("  (sem lista de projetos do Premiere: histórico pulado)"); return
    lista = [l.strip().lstrip("﻿") for l in (DADOS / "prproj-lista.txt").read_text(encoding="utf-8-sig").splitlines() if l.strip()]
    projetos = [l for l in lista if not any(f in l.lower() for f in FORA) and os.path.exists(l)]
    itens = json.loads((DADOS / "indice.json").read_text(encoding="utf-8"))
    por_cam = {i["caminho"].lower(): i["caminho"] for i in itens}
    por_nome = {}
    for i in itens: por_nome.setdefault(Path(i["caminho"]).name.lower(), []).append(i["caminho"])
    arq_cache = DADOS / "usos-projetos-cache.json"
    cache = json.loads(arq_cache.read_text(encoding="utf-8")) if arq_cache.exists() else {}
    print(f"{len(projetos)} projetos pra ler ({sum(1 for p in projetos if p in cache)} já lidos antes)", flush=True)
    for n, p in enumerate(projetos):
        st = os.stat(p); ch = f"{st.st_size}|{int(st.st_mtime)}"
        if cache.get(p, {}).get("ch") == ch: continue
        try: midias = sorted(midias_do_projeto(p))
        except Exception: midias = []
        cache[p] = {"ch": ch, "quando": int(st.st_mtime), "midias": midias}
        if (n + 1) % 100 == 0: print(f"  {n + 1}/{len(projetos)} ({(time.time() - t0) / 60:.1f} min)", flush=True)
    for p in list(cache):
        if p not in projetos: cache.pop(p)
    arq_cache.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    usos = {}
    for p, d in cache.items():
        for m in d["midias"]:
            cam = por_cam.get(m.lower())
            if not cam:
                cands = por_nome.get(Path(m.replace("\\", "/")).name.lower(), [])
                cam = cands[0] if len(cands) == 1 else None      # mudou de pasta/drive: acha pelo nome se for único
            if not cam: continue
            # o mesmo projeto salvo várias vezes ("X", "X 2", "X_copia") conta uma vez só
            fam = re.sub(r"([ _\-]*(\(\d+\)|\d+|c[oó]pia|copy|v\d+|final))+$", "", Path(p).stem.lower()).strip()
            lst = usos.setdefault(cam, [])
            ja = next((u for u in lst if u["fam"] == fam), None)
            if ja: ja["quando"] = max(ja["quando"], d["quando"])
            else: lst.append({"projeto": Path(p).stem, "fam": fam, "quando": d["quando"]})
    (DADOS / "usos-projetos.json").write_text(json.dumps(usos, ensure_ascii=False), encoding="utf-8")
    print(f"Pronto: {len(usos)} b-rolls do índice aparecem em projetos antigos ({(time.time() - t0) / 60:.1f} min)", flush=True)


if __name__ == "__main__":
    main()
