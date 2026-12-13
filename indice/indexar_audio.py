"""Índice de músicas e efeitos sonoros com IA local (CLAP, roda na GPU).

Para cada arquivo: tipo (música / efeito sonoro / voz / ambiente), gênero, clima, instrumentos, BPM (só música) e
um vetor de significado pra busca por descrição. Incremental e salvo por lotes (pode parar e continuar).
Uso: python indexar_audio.py [--varrer]   (--varrer refaz a varredura dos discos antes)
"""
import json, os, subprocess, sys, time
os.environ.setdefault("TQDM_DISABLE", "1"); os.environ.setdefault("TRANSFORMERS_VERBOSITY", "error"); os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get("INDICE_DADOS") or AQUI / "dados")
MODELO = "laion/clap-htsat-unfused"
SR = 48000
EXCLUIR = ["\\.agents\\", "\\.claude\\", "\\zomboid\\"]

TIPOS = {"musica": ["music", "a song", "instrumental music", "background music track"],
         "efeito": ["a sound effect", "a short whoosh sound effect", "an impact hit sound effect", "a cartoon pop sound", "a notification ding"],
         "voz": ["a person speaking", "a voice over narration", "a man talking", "a woman talking", "a podcast conversation"],
         "ambiente": ["ambient noise", "room tone", "nature ambience with birds", "rain sounds", "city traffic noise"]}
GENEROS = {"lo-fi": "lo-fi hip hop", "eletrônica": "electronic dance music", "pop": "pop music", "rock": "rock music", "hip hop / trap": "hip hop trap beat",
           "funk brasileiro": "brazilian funk", "sertanejo": "brazilian sertanejo country music", "gospel / worship": "christian worship gospel music",
           "orquestral / épica": "epic orchestral cinematic music", "piano": "solo piano music", "acústica / violão": "acoustic guitar music",
           "corporativa": "upbeat corporate background music", "jazz": "jazz", "ambiente / drone": "ambient drone music", "suspense / trailer": "suspense trailer music",
           "infantil / divertida": "playful cartoon music", "reggaeton / latina": "reggaeton latin music", "clássica": "classical music"}
CLIMAS = {"calma": "calm relaxing", "alegre": "happy cheerful", "épica": "epic powerful", "triste": "sad melancholic", "tensa": "tense dark suspenseful",
          "inspiradora": "inspiring uplifting emotional", "energética": "energetic driving", "misteriosa": "mysterious", "romântica": "romantic", "engraçada": "funny quirky"}
INSTRUMENTOS = {"piano": "piano", "violão": "acoustic guitar", "guitarra": "electric guitar", "sintetizador": "synthesizer", "cordas": "string orchestra",
                "bateria": "drums", "baixo": "bass", "voz cantada": "singing vocals", "metais": "brass", "percussão": "percussion"}


def _vet(o):
    """Os get_*_features do transformers novo devolvem um objeto; pega o vetor."""
    import torch
    if torch.is_tensor(o): return o
    for nome in ("text_embeds", "audio_embeds", "pooler_output"):
        v = getattr(o, nome, None)
        if v is not None: return v
    return o[0]


def lista_arquivos(refazer):
    sys.path.insert(0, str(AQUI)); import varrer_audio
    arq = DADOS / "audio-varredura.json"
    a = varrer_audio.varrer() if refazer or not arq.exists() else json.loads(arq.read_text(encoding="utf-8"))
    if refazer: arq.write_text(json.dumps(a, ensure_ascii=False), encoding="utf-8")
    out = []
    for x in a:
        if any(e in x["caminho"].lower() for e in EXCLUIR) or not os.path.exists(x["caminho"]): continue
        st = os.stat(x["caminho"]); out.append({"caminho": x["caminho"], "tamanho": st.st_size, "mtime": int(st.st_mtime)})
    # pastas extras (ex.: biblioteca do Mr. Horse em AppData, que a varredura pula de propósito)
    try: extras = json.loads(Path(os.environ.get("INDICE_CONFIG") or AQUI / "config.json").read_text(encoding="utf-8")).get("pastasAudioExtra", [])
    except Exception: extras = []
    ja = {o["caminho"].lower() for o in out}
    for pasta in extras:
        for raiz, _, arqs in os.walk(pasta):
            for nome in arqs:
                c = os.path.join(raiz, nome)
                if not nome.lower().endswith((".wav", ".mp3", ".aif", ".aiff", ".m4a", ".flac", ".ogg")) or c.lower() in ja: continue
                st = os.stat(c); out.append({"caminho": c, "tamanho": st.st_size, "mtime": int(st.st_mtime)}); ja.add(c.lower())
    return out


def duracao(p):
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True, timeout=60)
        return float(r.stdout.strip() or 0)
    except Exception:
        return 0.0


def trecho(p, ini, dur, sr=SR):
    import numpy as np
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{ini:.2f}", "-t", f"{dur:.2f}", "-i", p, "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, timeout=120)
    return np.frombuffer(r.stdout, dtype="float32")


def preparar(item):
    """Lê 1 a 2 janelas de ~10 s (meio e 1/4 do arquivo)."""
    d = duracao(item["caminho"]); item["duracao"] = round(d, 2)
    if d <= 0: item["janelas"] = []; return item
    if d <= 11: item["janelas"] = [trecho(item["caminho"], 0, d)]
    else: item["janelas"] = [trecho(item["caminho"], d * 0.25, 10), trecho(item["caminho"], d * 0.55, 10)]
    item["janelas"] = [j for j in item["janelas"] if len(j) > SR * 0.1]
    return item


def bpm(p, d):
    try:
        import librosa
        y = trecho(p, max(0, d * 0.3), min(30, d), sr=22050)
        t, _ = librosa.beat.beat_track(y=y, sr=22050)
        return int(round(float(t[0] if hasattr(t, "__len__") else t)))
    except Exception:
        return None


def main():
    import numpy as np, torch
    from transformers import ClapModel, ClapProcessor
    t0 = time.time()
    atuais = lista_arquivos("--varrer" in sys.argv)
    if os.environ.get("AUDIO_LIMITE"): atuais = [a for a in atuais if "sfx-padrao" in a["caminho"] or "Banco de ÁUDIO" in a["caminho"]][:int(os.environ["AUDIO_LIMITE"])]
    arq_i, arq_v = DADOS / "audio-indice.json", DADOS / "audio-vetores.npy"
    itens = json.loads(arq_i.read_text(encoding="utf-8")) if arq_i.exists() else []
    V = np.load(arq_v) if arq_v.exists() else np.zeros((0, 512), dtype="float16")
    velho = {i["caminho"]: k for k, i in enumerate(itens)}
    manter = [(velho[a["caminho"]], a) for a in atuais if a["caminho"] in velho and itens[velho[a["caminho"]]]["tamanho"] == a["tamanho"] and itens[velho[a["caminho"]]]["mtime"] == a["mtime"]]
    ja = {a["caminho"] for _, a in manter}
    novos = [a for a in atuais if a["caminho"] not in ja]
    print(f"{len(atuais)} áudios | {len(novos)} novos/alterados | {len(itens) - len(manter)} saíram", flush=True)
    base = [dict(itens[k], **a) for k, a in manter]; V2 = V[[k for k, _ in manter]] if manter else V[:0]
    if not novos:
        arq_i.write_text(json.dumps(base, ensure_ascii=False), encoding="utf-8"); np.save(arq_v, V2); print("Índice de áudio salvo:", len(base)); return

    dev = "cuda" if torch.cuda.is_available() else "cpu"
    modelo = ClapModel.from_pretrained(MODELO).to(dev).eval(); proc = ClapProcessor.from_pretrained(MODELO)
    def texto(frases):
        with torch.no_grad():
            e = _vet(modelo.get_text_features(**proc(text=frases, return_tensors="pt", padding=True).to(dev)))
        return torch.nn.functional.normalize(e, dim=-1).cpu().numpy()
    T_tipo = {k: texto(v) for k, v in TIPOS.items()}
    T_gen = texto(list(GENEROS.values())); T_cli = texto([f"{v} music" for v in CLIMAS.values()]); T_ins = texto([f"music with {v}" for v in INSTRUMENTOS.values()])
    ng, nc, ni = list(GENEROS), list(CLIMAS), list(INSTRUMENTOS)

    LOTE = 300
    for ini in range(0, len(novos), LOTE):
        lote = novos[ini:ini + LOTE]
        with ThreadPoolExecutor(max_workers=6) as ex: lote = list(ex.map(preparar, lote))
        vn = np.zeros((len(lote), 512), dtype="float32")
        for i, it in enumerate(lote):
            if not it["janelas"]: continue
            with torch.no_grad():
                x = proc(audio=it["janelas"], sampling_rate=SR, return_tensors="pt").to(dev)
                e = torch.nn.functional.normalize(_vet(modelo.get_audio_features(**x)), dim=-1).mean(0)
            vn[i] = torch.nn.functional.normalize(e, dim=-1).cpu().numpy()
        for i, it in enumerate(lote):
            del it["janelas"]
            v = vn[i]
            if not v.any(): it.update(tipo="desconhecido"); continue
            nt = {k: float((T @ v).max()) for k, T in T_tipo.items()}
            it["tipo"] = max(nt, key=nt.get)
            if it["tipo"] == "musica" or (it["tipo"] == "ambiente" and it["duracao"] > 30):
                g = T_gen @ v; c = T_cli @ v; s = T_ins @ v
                it["generos"] = [ng[j] for j in np.argsort(-g)[:2]]; it["climas"] = [nc[j] for j in np.argsort(-c)[:2]]; it["instrumentos"] = [ni[j] for j in np.argsort(-s)[:2]]
                if it["tipo"] == "musica": it["bpm"] = bpm(it["caminho"], it["duracao"])
            it["indexado"] = int(time.time())
        base += lote; V2 = np.concatenate([V2, vn.astype("float16")])
        tmp = DADOS / "audio-indice.tmp.json"; tmp.write_text(json.dumps(base, ensure_ascii=False), encoding="utf-8"); np.save(arq_v, V2); os.replace(tmp, arq_i)
        feitos = ini + len(lote); passou = time.time() - t0
        print(f"  {feitos}/{len(novos)} áudios indexados e salvos ({passou / 60:.0f} min, faltam ~{passou / feitos * (len(novos) - feitos) / 60:.0f} min)", flush=True)
    from collections import Counter
    print("Índice de áudio salvo:", len(base), "| tipos:", dict(Counter(i.get("tipo") for i in base)), flush=True)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
