"""Agrupa arquivos repetidos do índice (não apaga nada).

- Idênticos: mesmo tamanho + mesma "assinatura" (pedaço do começo e do fim do arquivo), mesmo com outro nome.
- Quase iguais: mesmo clipe reexportado/redimensionado/cortado — 3 quadros (começo, meio, fim) quase idênticos pra IA e duração parecida.
Em cada grupo, o representante é o de maior resolução (depois o maior arquivo). A busca mostra só ele.
Uso: python duplicados.py [--relatorio]
"""
import hashlib, html, json, os, sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get("INDICE_DADOS") or AQUI / "dados")
LIM_VIDEO, LIM_IMAGEM, TOL_DUR = 0.955, 0.975, 0.06   # semelhança mínima e tolerância de duração (6%)


def assinatura(caminho, tam):
    try:
        with open(caminho, "rb") as f:
            a = f.read(65536)
            if tam > 131072: f.seek(-65536, 2)
            b = f.read(65536)
        return hashlib.sha1(a + b).hexdigest()[:20]
    except OSError:
        return None


def agrupar(salvar=True):
    import numpy as np
    itens = json.loads((DADOS / "indice.json").read_text(encoding="utf-8"))
    sys.path.insert(0, str(AQUI)); import quadros
    Q = quadros.de_clip(np.load(DADOS / "vetores.npy").astype("float32"), itens)
    T3 = Q.tres()                                   # 3 quadros por item (começo, meio, fim) para comparar quadro a quadro
    V = Q.F[T3]                                     # (n, 3, 512)
    n = len(itens)
    pai = list(range(n))
    def acha(x):
        while pai[x] != x: pai[x] = pai[pai[x]]; x = pai[x]
        return x
    def une(a, b):
        ra, rb = acha(a), acha(b)
        if ra != rb: pai[rb] = ra

    # 1) idênticos (assinatura guardada no índice; calcula só o que falta)
    faltam = [i for i in itens if not i.get("assinatura")]
    for k, it in enumerate(faltam, 1):
        it["assinatura"] = assinatura(it["caminho"], it["tamanho"])
        if k % 200 == 0: print(f"  assinaturas: {k}/{len(faltam)}", flush=True)
    por_sig = {}
    for k, it in enumerate(itens):
        if it.get("assinatura"): por_sig.setdefault((it["tamanho"], it["assinatura"]), []).append(k)
    ident = 0
    for ks in por_sig.values():
        for k in ks[1:]: une(ks[0], k); ident += 1

    # 2) quase iguais: compara quadro a quadro (os 3 precisam bater), por tipo
    #    a IA diz "mesma cena"; a conferência por pixels garante "mesma imagem" (cor, quantidade de objetos…)
    from PIL import Image
    peq = {}
    def pixels(k):
        if k not in peq:
            arr = []
            ms = itens[k].get("miniaturas") or []
            if len(ms) > 3: ms = [ms[i] for i in (0, round((len(ms) - 1) * 0.5), len(ms) - 1)]   # os mesmos 3 de Q.tres()
            for m in ms[:3]:
                try: arr.append(np.asarray(Image.open(m).convert("RGB").resize((64, 36)), dtype="float32"))
                except Exception: pass
            peq[k] = arr
        return peq[k]
    def mesma_imagem(a, b, lim=40.0):
        # olha as regiões MAIS diferentes (percentil 99,5), não a média: um frasco a mais num fundo preto não some
        pa, pb = pixels(a), pixels(b)
        if not pa or not pb: return False
        return max(float(np.percentile(np.abs(x - y).max(axis=2), 99.5)) for x, y in zip(pa, pb)) < lim
    quase = 0
    for tipo, lim in (("video", LIM_VIDEO), ("imagem", LIM_IMAGEM)):
        idx = [k for k, it in enumerate(itens) if it["tipo"] == tipo and it.get("miniaturas")]
        if len(idx) < 2: continue
        A = V[idx]                                   # (m, 3, 512)
        S = np.min(np.einsum("ifd,jfd->ijf", A, A), axis=2)   # pior dos 3 quadros
        np.fill_diagonal(S, 0)
        ii, jj = np.where(np.triu(S) >= lim)
        for a, b in zip(ii, jj):
            ka, kb = idx[a], idx[b]
            if tipo == "video":
                da, db = itens[ka].get("duracao") or 0, itens[kb].get("duracao") or 0
                if max(da, db) > 0 and abs(da - db) / max(da, db) > TOL_DUR: continue
            if acha(ka) != acha(kb) and mesma_imagem(ka, kb): une(ka, kb); quase += 1

    # 3) representante de cada grupo
    grupos = {}
    for k in range(n): grupos.setdefault(acha(k), []).append(k)
    def qualidade(k):
        it = itens[k]; return ((it.get("largura") or 0) * (it.get("altura") or 0), it["tamanho"])
    multi = 0
    for gid, ks in grupos.items():
        rep = max(ks, key=qualidade)
        for k in ks:
            itens[k]["grupo"] = int(gid); itens[k]["representante"] = (k == rep); itens[k]["versoes"] = len(ks)
        if len(ks) > 1: multi += 1
    if salvar:
        tmp = DADOS / "indice.tmp.json"; tmp.write_text(json.dumps(itens, ensure_ascii=False), encoding="utf-8"); os.replace(tmp, DADOS / "indice.json")
    extras = sum(len(ks) - 1 for ks in grupos.values())
    espaco = sum(sum(itens[k]["tamanho"] for k in ks if not itens[k]["representante"]) for ks in grupos.values())
    print(f"Repetidos: {multi} grupos, {extras} cópias a mais ({ident} idênticas por conteúdo, {quase} quase iguais) — {espaco / 1e9:.1f} GB em cópias")
    return itens, grupos


def relatorio(itens, grupos):
    linhas = []
    gs = sorted([ks for ks in grupos.values() if len(ks) > 1], key=lambda ks: -sum(itens[k]["tamanho"] for k in ks))
    for ks in gs:
        cel = []
        for k in sorted(ks, key=lambda k: not itens[k]["representante"]):
            it = itens[k]; m = it.get("miniaturas") or []
            img = f'<img src="file:///{html.escape(m[len(m) // 2].replace(os.sep, "/"))}">' if m else ""
            res = f'{it.get("largura") or "?"}×{it.get("altura") or "?"}'
            cel.append(f'<div class="c{" rep" if it["representante"] else ""}">{img}<div>{"★ fica na busca<br>" if it["representante"] else ""}'
                       f'<b>{html.escape(Path(it["caminho"]).name)}</b><br>{res} · {it["tamanho"] / 1e6:.1f} MB<br><small>{html.escape(str(Path(it["caminho"]).parent))}</small></div></div>')
        linhas.append(f'<div class="g">{"".join(cel)}</div>')
    pag = f"""<!doctype html><meta charset="utf-8"><title>Repetidos nos assets</title>
<style>body{{font:13px Segoe UI,Arial;background:#17131f;color:#ddd;margin:20px}} h1{{color:#fff}} .g{{display:flex;gap:10px;padding:10px;margin:10px 0;background:#221c30;border-radius:8px;overflow:auto}}
.c{{width:240px;flex:none}} .c img{{width:240px;height:135px;object-fit:cover;border-radius:4px;background:#000}} .rep{{outline:2px solid #8C51FF;border-radius:6px}} small{{color:#999;word-break:break-all}}</style>
<h1>Repetidos nos assets — {len(gs)} grupos</h1><p>Nada foi apagado. ★ = versão que aparece na busca (maior resolução). Ordenado pelo espaço ocupado.</p>{"".join(linhas)}"""
    arq = AQUI / "relatorio-duplicados.html"; arq.write_text(pag, encoding="utf-8"); print("Relatório:", arq)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    it, gr = agrupar()
    if "--relatorio" in sys.argv: relatorio(it, gr)
