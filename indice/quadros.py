"""Quadros de cada arquivo do índice, em número variável (1 a 12), com o segundo de cada um.

Formato novo (versão 2):
  - vetores achatados: uma linha por quadro, (M, D)
  - cont: quantos quadros cada item tem (todo item tem pelo menos 1)
  - tempos: o segundo de cada quadro no vídeo, (M,)
Formato antigo (até 12/2026): (n, 3, D), quadros em 10%, 50% e 90% da duração. Continua sendo lido.
"""
import json, math
import numpy as np

LEGADO = (0.1, 0.5, 0.9)
PASSO, MAXIMO = 3.0, 12     # 1 quadro a cada ~3 s, no máximo 12 por vídeo
VERSAO = 2


def tempos_legado(dur, n=3):
    dur = float(dur or 0)
    if dur <= 0.6: return [0.0] * n
    return [round(dur * f, 2) for f in LEGADO][:n] + [0.0] * max(0, n - 3)


def tempos_novos(dur, passo=PASSO, maximo=MAXIMO):
    """Segundos dos quadros: um no meio de cada pedaço de ~3 s, no máximo 12."""
    dur = float(dur or 0)
    if dur <= 0.6: return [0.0]
    n = max(1, min(maximo, int(math.ceil(dur / passo - 1e-9))))
    return [round(dur * (i + 0.5) / n, 2) for i in range(n)]


class Quadros:
    def __init__(self, F, cont, tempos):
        self.F = F
        self.cont = np.asarray(cont, dtype=np.int64)
        if len(self.cont) and self.cont.min() < 1: raise ValueError("todo item precisa de pelo menos 1 quadro")
        self.ini = np.concatenate([[0], np.cumsum(self.cont)]).astype(np.int64)
        if self.ini[-1] != len(F): raise ValueError(f"índice quebrado: {self.ini[-1]} quadros esperados, {len(F)} no arquivo")
        self.t = np.asarray(tempos, dtype="float32")
        if len(self.t) != len(F): raise ValueError("tempos e quadros com tamanhos diferentes")
        self.dono = np.repeat(np.arange(len(self.cont)), self.cont)

    @property
    def n(self): return len(self.cont)

    def max(self, s):
        """s = nota por quadro, (M,) ou (M, k) -> melhor quadro de cada item, (n,) ou (n, k)."""
        if self.n == 0: return s[:0]
        return np.maximum.reduceat(s, self.ini[:-1], axis=0)

    def media(self, s):
        if self.n == 0: return s[:0]
        c = self.cont if s.ndim == 1 else self.cont[:, None]
        return np.add.reduceat(s, self.ini[:-1], axis=0) / c

    def mediana(self, s):
        if self.n == 0: return s[:0]
        o = np.lexsort((s, self.dono)); ss = s[o]
        lo = self.ini[:-1] + (self.cont - 1) // 2; hi = self.ini[:-1] + self.cont // 2
        return (ss[lo] + ss[hi]) / 2

    def argmax(self, s):
        """Índice (na lista achatada) do melhor quadro de cada item."""
        if self.n == 0: return np.zeros(0, dtype=np.int64)
        mx = self.max(s)
        hits = np.flatnonzero(s >= np.repeat(mx, self.cont))
        _, primeiro = np.unique(self.dono[hits], return_index=True)
        return hits[primeiro]

    def melhor_seg(self, s):
        """Segundo do melhor quadro de cada item."""
        return self.t[self.argmax(s)]

    def tres(self):
        """3 quadros por item (começo, meio, fim) -> (n, 3) índices; para comparar itens quadro a quadro."""
        u = self.cont - 1
        return np.stack([self.ini[:-1] + np.rint(u * f).astype(np.int64) for f in (0.0, 0.5, 1.0)], axis=1)

    def itens(self, ks):
        """Só alguns itens (mesma ordem de ks)."""
        ks = np.asarray(ks, dtype=np.int64)
        if not len(ks): return Quadros(self.F[:0], [], [])
        linhas = np.concatenate([np.arange(self.ini[k], self.ini[k + 1]) for k in ks])
        return Quadros(self.F[linhas], self.cont[ks], self.t[linhas])


def de_clip(V, itens):
    """vetores.npy (CLIP) + itens do indice.json -> Quadros. Aceita o formato antigo (n, 3, D)."""
    if V.ndim == 3:
        n, k, D = V.shape
        return Quadros(V.reshape(-1, D), np.full(n, k), np.concatenate([tempos_legado(i.get("duracao"), k) for i in itens]) if n else [])
    cont = [len(i.get("tempos") or [0.0]) for i in itens]
    tempos = [t for i in itens for t in (i.get("tempos") or [0.0])]
    return Quadros(V, cont, tempos)


def junta(partes, D, dtype="float16"):
    """[(vetores (c, D), tempos)] -> (F, cont, tempos). Item sem vetor vira 1 linha zerada."""
    F, cont, ts = [], [], []
    for v, t in partes:
        if v is None or not len(v): v, t = np.zeros((1, D), dtype=dtype), [0.0]
        F.append(np.asarray(v, dtype=dtype)); cont.append(len(v)); ts.extend(t)
    return (np.concatenate(F) if F else np.zeros((0, D), dtype=dtype)), cont, ts


def ler_siglip(arq_v, arq_c, itens_por_chave=None):
    """siglip-vetores.npy + siglip-chaves.json -> {chave: (vetores (c, D), tempos ou None)}.
    Formato antigo: chaves = lista e vetores (n, 3, D), com linhas zeradas onde faltou quadro (tempos None)."""
    V = np.load(arq_v); c = json.loads(arq_c.read_text(encoding="utf-8"))
    out = {}
    if isinstance(c, list):
        for k, ch in enumerate(c):
            v = V[k]; ok = v.any(axis=1)
            out[ch] = (v[ok] if ok.any() else v[:0], None, np.flatnonzero(ok) if ok.any() else None)
        return out
    ini = 0
    for ch, ts in zip(c["chaves"], c["tempos"]):
        n = len(ts); out[ch] = (V[ini:ini + n], list(ts), None); ini += n
    return out


def salvar_siglip(arq_v, arq_c, chaves, partes, D):
    """partes = [(vetores, tempos)] na ordem de chaves. Grava no formato novo."""
    import os
    F, cont, ts = junta(partes, D)
    tempos, i = [], 0
    for c in cont: tempos.append([float(x) for x in ts[i:i + c]]); i += c
    tmp = arq_v.with_name(arq_v.stem + ".tmp.npy"); np.save(tmp, F); os.replace(tmp, arq_v)
    tmpc = arq_c.with_name(arq_c.stem + ".tmp.json")
    tmpc.write_text(json.dumps({"versao": VERSAO, "chaves": list(chaves), "tempos": tempos}, ensure_ascii=False), encoding="utf-8"); os.replace(tmpc, arq_c)


def siglip_alinhado(itens, arq_v, arq_c, chave, dtype="float32"):
    """Vetores do SigLIP na ordem de `itens` (pela chave caminho|tamanho|data) -> (Quadros, tem).
    Quem não tem vetor fica com 1 quadro zerado e tem[k] = False."""
    por = ler_siglip(arq_v, arq_c); partes = []
    tem = np.zeros(len(itens), dtype=bool)
    D = np.load(arq_v, mmap_mode="r").shape[-1]
    for k, it in enumerate(itens):
        x = por.get(chave(it))
        if x is None or not len(x[0]): partes.append((None, [])); continue
        v, ts, pos = x
        if ts is None: leg = tempos_legado(it.get("duracao"), 3); ts = [leg[q] for q in pos]
        partes.append((v, ts)); tem[k] = bool(np.asarray(v).any())
    F, cont, ts = junta(partes, D, dtype)
    return Quadros(F, cont, ts), tem
