// nucleo/fala.js — transcrição (whisper), silêncios e sincronia das palavras
const cp = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { rodar, normalizar } = require("./base.js");

// Corta o trecho usado do clipe e transcreve palavra por palavra. Devolve [{palavra, t}] em tempo de linha do tempo.
async function transcreverClipe(clipe, cfg, log) {
  const tmp = path.join(os.tmpdir(), "meupainel"); fs.mkdirSync(tmp, { recursive: true });
  const base = path.join(tmp, "trecho_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7));
  const dur = Math.max(0.1, clipe.saida - clipe.entrada);
  await rodar(cfg.ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(clipe.entrada), "-t", String(dur), "-i", clipe.midia, "-vn", "-ar", "16000", "-ac", "1", base + ".wav"]);
  log && log(`  áudio extraído (${dur.toFixed(1)} s), transcrevendo…`);
  // silêncio longo no meio (ex.: vários criativos na mesma sequência): o whisper "estica" as palavras pra dentro dele
  // e o tempo de tudo que vem depois sai errado. Transcreve cada pedaço com fala separado e soma o deslocamento.
  if (!clipe.semDividir && dur > 20) {
    let sil = []; try { sil = await detectarSilencios({ midia: base + ".wav", entrada: 0, saida: dur, inicio: 0 }, cfg, { ruido: -45, minDur: 3 }); } catch (e) { /* segue inteiro */ }
    if (sil.length) {
      const partes = []; let ini = 0;
      for (const [a, b] of sil) { if (a - ini > 0.3) partes.push([Math.max(0, ini - 0.3), Math.min(dur, a + 0.3)]); ini = b; }
      if (dur - ini > 0.3) partes.push([Math.max(0, ini - 0.3), dur]);
      if (partes.length > 1 || (partes[0] && (partes[0][0] > 1 || partes[0][1] < dur - 1))) {
        log && log(`  ${sil.length} silêncio(s) longo(s): transcrevendo ${partes.length} pedaço(s) com fala separados (tempo das palavras certo)`);
        let todas = [];
        for (const [x, y] of partes) todas = todas.concat(await transcreverClipe({ midia: base + ".wav", entrada: x, saida: y, inicio: clipe.inicio + x, fim: clipe.inicio + y, semDividir: true }, cfg, null));
        try { fs.unlinkSync(base + ".wav"); } catch (e) { /* ok */ }
        return todas;
      }
    }
  }
  // DTW: tempo de cada palavra bem mais preciso (testado contra o gabarito da ElevenLabs: erro típico 40 ms x 80–110 ms)
  const nomeModelo = (path.basename(cfg.modelo || "").match(/ggml-(tiny|base|small|medium|large-v3-turbo|large-v3|large-v2|large-v1)/) || [])[1];
  const dtw = { "large-v3-turbo": "large.v3.turbo", "large-v3": "large.v3", "large-v2": "large.v2", "large-v1": "large.v1" }[nomeModelo] || nomeModelo;
  const thr = String(Math.max(2, os.cpus().length - 2));
  if (dtw) {
    try {
      await rodar(cfg.whisper, ["-m", cfg.modelo, "-l", cfg.idioma || "pt", "-dtw", dtw, "-nfa", "-sns", "-ojf", "-of", base, "-t", thr, "-f", base + ".wav"]);
      const jd = JSON.parse(fs.readFileSync(base + ".json", "utf8"));
      const ws = [];   // junta os tokens em palavras (token que começa com espaço abre palavra nova)
      for (const seg of jd.transcription || []) for (const tk of seg.tokens || []) {
        const tx = String(tk.text || ""); if (!tx || /^\[_?[A-Z]/.test(tx.trim()) || /^\[.*\]$/.test(tx.trim())) continue;
        const td = tk.t_dtw != null && tk.t_dtw >= 0 ? tk.t_dtw / 100 - 0.12 : (tk.offsets ? tk.offsets.from / 1000 : 0);
        const fim = tk.offsets ? tk.offsets.to / 1000 : td + 0.2;
        if (/^\s/.test(tx) || !ws.length) ws.push({ bruto: tx.trim(), t: td, fimTk: fim }); else { const u = ws[ws.length - 1]; u.bruto += tx; u.fimTk = fim; }
      }
      ws.splice(0, ws.length, ...tiraNaoFala(ws));
      if (ws.length && ws.some((w) => w.t > 0)) {
        try { fs.unlinkSync(base + ".wav"); fs.unlinkSync(base + ".json"); } catch (e) { /* ok */ }
        const pal = [];
        ws.forEach((w, i) => {
          const prox = ws[i + 1], t = Math.max(0, w.t), f = prox ? Math.max(t + 0.08, Math.min(prox.t, w.fimTk + 0.1)) : Math.max(t + 0.2, w.fimTk);
          const nn = normalizar(w.bruto);
          if (!nn) { if (pal.length) pal[pal.length - 1].bruto += w.bruto; return; }   // pontuação solta
          for (const p of nn.split(" ")) pal.push({ palavra: p, bruto: w.bruto, t: +(clipe.inicio + t).toFixed(3), f: +(clipe.inicio + f).toFixed(3), v: 3 });
        });
        return pal;
      }
    } catch (e) { /* sem DTW nessa versão do whisper: cai no modo antigo */ }
  }
  await rodar(cfg.whisper, ["-m", cfg.modelo, "-l", cfg.idioma || "pt", "-ml", "1", "-sow", "-sns", "-oj", "-of", base, "-t", thr, "-f", base + ".wav"]);
  const j = JSON.parse(fs.readFileSync(base + ".json", "utf8"));
  try { fs.unlinkSync(base + ".wav"); fs.unlinkSync(base + ".json"); } catch (e) { /* ok */ }
  const palavras = [];
  for (const seg of j.transcription || []) {
    const t0 = clipe.inicio + ((seg.offsets && seg.offsets.from != null ? seg.offsets.from : 0) / 1000);
    const t1 = clipe.inicio + ((seg.offsets && seg.offsets.to != null ? seg.offsets.to : 0) / 1000);
    for (const w of String(seg.text).trim().split(/\s+/)) {
      if (!w) continue;
      const n = normalizar(w);
      if (!n) { if (palavras.length) palavras[palavras.length - 1].bruto += w; continue; }   // pontuação solta
      for (const p of n.split(" ")) palavras.push({ palavra: p, bruto: w, t: t0, f: Math.max(t1, t0 + 0.08) });
    }
  }
  return tiraNaoFala(palavras);
}
// o whisper às vezes escreve o que não é fala: [MÚSICA DE FUNDO], (risos), ♪ … — tira esses pedaços (vêm em vários tokens)
// Frase inventada pelo whisper num silêncio ("se inscreva no canal", "até a próxima", "tchau tchau"): as palavras vêm
// grudadas no mesmo instante. 6+ palavras começando juntas = inventada; de 2 a 5 só se for uma das frases clássicas
// (o whisper às vezes espreme 3 palavras de fala real no mesmo tempo: "de três semanas", "o preparo e").
const INVENTADA = /^(tchau|ate a proxima|ate logo|se inscreva|inscrevase|inscreva se|obrigad[oa] por assistir|legendas? (pela|por)|ative o sininho|deixe seu like)/;
function tiraInventadas(lista) {
  const out = [], semAc = (x) => String(x.palavra || x.bruto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, "");
  for (let i = 0; i < lista.length;) {
    let j = i + 1; while (j < lista.length && Math.abs(lista[j].t - lista[i].t) < 0.005) j++;
    const g = lista.slice(i, j), frase = g.map(semAc).join(" ");
    if (!(g.length >= 6 || (g.length >= 2 && INVENTADA.test(frase)))) out.push(...g);
    i = j;
  }
  return out;
}
function tiraNaoFala(lista) {
  const out = []; let dentro = 0, n = 0;
  lista = tiraInventadas(lista);
  for (const x of lista) {
    const s = String(x.bruto != null ? x.bruto : x.palavra || "").trim();
    const abre = (s.match(/[\[(]/g) || []).length, fecha = (s.match(/[\])]/g) || []).length;
    if (/[♪♫]/.test(s)) continue;
    if (dentro > 0 || abre > 0) {
      dentro = Math.max(0, dentro + abre - fecha); n++;
      if (n > 8) { dentro = 0; n = 0; }   // parêntese que nunca fecha: não apaga o resto da fala
      if (!dentro) n = 0;
      continue;
    }
    out.push(x);
  }
  return out;
}
// palavras (tempo da sequência) + clipes da V1/A1 → o que fica, em tempo da mídia de cada clipe
// O whisper "estica" as palavras por cima das pausas, então o silêncio é medido no próprio áudio (FFmpeg silencedetect).
// Devolve [[ini, fim], ...] em tempo da sequência, só pausas de pelo menos minDur.
function detectarSilencios(clipe, cfg, { ruido = -35, minDur = 0.25 } = {}) {
  return new Promise((ok, falha) => {
    const dur = Math.max(0.1, clipe.saida - clipe.entrada);
    const args = ["-hide_banner", "-nostats", "-ss", String(clipe.entrada), "-t", String(dur), "-i", clipe.midia, "-vn", "-af", "silencedetect=noise=" + ruido + "dB:d=" + minDur, "-f", "null", "-"];
    cp.execFile(cfg.ffmpeg || "ffmpeg", args, { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (err, out, errOut) => {
      if (err) return falha(new Error("ffmpeg (silêncio) falhou: " + String(errOut || err.message).slice(-300)));
      const sil = []; let a = null;
      for (const l of String(errOut).split(/\r?\n/)) {
        let m = l.match(/silence_start: (-?[0-9.]+)/); if (m) a = Math.max(0, parseFloat(m[1]));
        m = l.match(/silence_end: ([0-9.]+)/); if (m && a != null) { sil.push([clipe.inicio + a, clipe.inicio + parseFloat(m[1])]); a = null; }
      }
      if (a != null) sil.push([clipe.inicio + a, clipe.inicio + dur]);
      ok(sil);
    });
  });
}
// Divide o clipe em blocos de fala (entre pausas) e transcreve cada um separado, numa rodada só do whisper.
// Devolve [{ini, fim, texto, palavras:[norm]}] em tempo da sequência.
async function transcreverBlocos(clipe, silencios, cfg, { pausa = 0.45 } = {}) {
  const tmp = path.join(os.tmpdir(), "meupainel", "blocos_" + Date.now()); fs.mkdirSync(tmp, { recursive: true });
  const cortes = silencios.filter(([a, b]) => b - a >= pausa);
  const blocos = []; let ini = clipe.inicio;
  for (const [a, b] of cortes) { if (a - ini > 0.25) blocos.push({ ini, fim: a }); ini = b; }
  if (clipe.fim - ini > 0.25) blocos.push({ ini, fim: clipe.fim });
  const arqs = [];
  for (const [i, b] of blocos.entries()) {
    const arq = path.join(tmp, "b" + String(i).padStart(3, "0") + ".wav");
    await rodar(cfg.ffmpeg || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(clipe.entrada + (b.ini - clipe.inicio)), "-t", String(b.fim - b.ini), "-i", clipe.midia, "-vn", "-ar", "16000", "-ac", "1", arq]);
    arqs.push(arq);
  }
  if (arqs.length) await rodar(cfg.whisper, ["-m", cfg.modelo, "-l", cfg.idioma || "pt", "-nt", "-otxt", "-t", String(Math.max(2, os.cpus().length - 2)), ...arqs]);
  for (const [i, b] of blocos.entries()) {
    let t = ""; try { t = fs.readFileSync(arqs[i] + ".txt", "utf8").replace(/\s+/g, " ").trim(); } catch (e) {}
    b.texto = t; b.palavras = normalizar(t).split(" ").filter(Boolean);
  }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  return blocos.filter((b) => b.palavras.length);
}
// Marcações faladas no áudio: "hook 1", "hook 2"... e "corpo" sozinho. Devolve [{secao, t, f}].
const PAL_HOOK = new Set(["hook", "huk", "hooke", "hoke", "rook", "ruk", "rock"]);
const NUM_HOOK = { um: 1, uma: 1, "1": 1, dois: 2, duas: 2, "2": 2, tres: 3, "3": 3, quatro: 4, "4": 4, cinco: 5, "5": 5 };
function marcasDeSecao(palavras) {
  const out = [];
  for (let i = 0; i < palavras.length; i++) {
    const p = palavras[i], w = p.palavra, nx = palavras[i + 1], ant = palavras[i - 1];
    const junto = /^(hook|huk|rook|ruk|rock)(\d)$/.exec(w);
    if (junto) { out.push({ secao: "H" + junto[2], t: p.t, f: p.f }); continue; }
    if (PAL_HOOK.has(w) && nx && NUM_HOOK[nx.palavra] != null && nx.t - p.f < 0.8) { out.push({ secao: "H" + NUM_HOOK[nx.palavra], t: p.t, f: nx.f }); i++; continue; }
    if (w === "corpo" && (!ant || p.t - ant.f > 0.35) && (!nx || nx.t - p.f > 0.35)) out.push({ secao: "corpo", t: p.t, f: p.f });
  }
  return out;
}
// Envelope de volume (log) a cada 10 ms
function envelope(wav, cfg = {}) {
  // só a faixa da voz (tira grave de música e chiado) — a comparação fica mais firme com música por cima
  const r = cp.spawnSync(cfg.ffmpeg || "ffmpeg", ["-v", "error", "-i", wav, "-ac", "1", "-af", "highpass=f=300,lowpass=f=3400", "-ar", "8000", "-f", "f32le", "-"], { maxBuffer: 1 << 30, windowsHide: true });
  const b = r.stdout; if (!b || !b.length) return new Float32Array(0);
  const x = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)), n = Math.floor(x.length / 80), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * 80; k < i * 80 + 80; k++) s += x[k] * x[k]; e[i] = Math.log(1e-4 + Math.sqrt(s / 80)); }
  // "começo de sílaba": quanto o volume subiu em relação aos 30 ms anteriores (só a subida)
  const o = new Float32Array(n);
  for (let i = 3; i < n; i++) o[i] = Math.max(0, e[i] - Math.max(e[i - 1], e[i - 2], e[i - 3]));
  return o;
}
// Quanto B está deslocado em relação a A no trecho [ini, fim] (segundos; + = B atrasado). Devolve {lag, conf}
function deslocamento(A, B, ini, fim, maxLag = 2.0) {
  const i0 = Math.max(0, Math.round(ini * 100)), i1 = Math.min(A.length, Math.round(fim * 100)), M = Math.round(maxLag * 100);
  if (i1 - i0 < 200) return { lag: 0, conf: 0 };
  let ma = 0; for (let i = i0; i < i1; i++) ma += A[i]; ma /= i1 - i0;
  let melhor = { lag: 0, conf: -1 };
  for (let L = -M; L <= M; L++) {
    let s = 0, sa = 0, sb = 0, mb = 0, nb = 0;
    for (let i = i0; i < i1; i++) { const j = i + L; if (j >= 0 && j < B.length) { mb += B[j]; nb++; } }
    if (nb < 100) continue; mb /= nb;
    for (let i = i0; i < i1; i++) { const j = i + L; if (j < 0 || j >= B.length) continue; const a = A[i] - ma, c = B[j] - mb; s += a * c; sa += a * a; sb += c * c; }
    const r = s / Math.sqrt(sa * sb + 1e-9);
    if (r > melhor.conf) melhor = { lag: L / 100, conf: r };
  }
  return melhor;
}
// Começos de fala no áudio (fim de cada silêncio)
function iniciosDeFala(wav, cfg = {}) {
  const t = cp.spawnSync(cfg.ffmpeg || "ffmpeg", ["-hide_banner", "-i", wav, "-af", "silencedetect=n=-32dB:d=0.12", "-f", "null", "-"], { encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26 }).stderr || "";
  return [...t.matchAll(/silence_end: ([\d.]+)/g)].map((m) => parseFloat(m[1]));
}
// Corrige os tempos das palavras, criativo por criativo:
//  1) o whisper costuma marcar a fala um pouco antes da voz: encaixa no começo real (mediana por criativo)
//  2) se o áudio do Premiere (mix) estiver deslocado do áudio usado na transcrição, acompanha o Premiere
function sincronizarPalavras(palavras, { vozWav, mixWav, blocos, cfg = {} }) {
  const A = envelope(vozWav, cfg), B = mixWav ? envelope(mixWav, cfg) : null, ini = iniciosDeFala(vozWav, cfg);
  const rel = [], out = palavras.map((p) => ({ ...p }));
  const bl = blocos && blocos.length ? blocos : [{ ini: 0, fim: 1e9 }];
  bl.forEach((b, k) => {
    const ws = out.filter((p) => p.t >= b.ini - 0.5 && p.t < b.fim + 0.5);
    if (!ws.length) return;
    const d = [];
    for (const s of ini) { if (s < b.ini - 0.5 || s > b.fim) continue; const w = ws.find((p) => p.t >= s - 0.7 && p.t <= s + 0.9); if (w) d.push(w.t - s); }
    d.sort((x, y) => x - y);
    const lead = d.length >= 5 ? d[Math.floor(d.length / 2)] : 0;
    const ajuste = 0;   // (o "ajuste pela voz" saiu: com o DTW os tempos já batem; ele só piorava)
    let lag = 0, conf = 0;
    if (B) { const r = deslocamento(A, B, b.ini, Math.min(b.fim, A.length / 100)); conf = r.conf; if (r.conf > 0.3 && Math.abs(r.lag) >= 0.04) lag = r.lag; }
    const tot = ajuste + lag;
    for (const p of ws) { p.t = +(p.t + tot).toFixed(3); p.f = +(p.f + tot).toFixed(3); }
    rel.push({ bloco: k + 1, ajuste, lag, conf, total: tot, inicios: d.length });
  });
  return { palavras: out, relatorio: rel };
}

module.exports = { transcreverClipe, tiraNaoFala, tiraInventadas, detectarSilencios, transcreverBlocos, envelope, deslocamento, sincronizarPalavras, marcasDeSecao };
