// Encaixar avatar: acha onde cada trecho de voz da timeline aparece dentro dos vídeos do HeyGen (ou de qualquer
// vídeo feito a partir dos áudios exportados), por correlação de áudio. Nunca pelo nome: os arquivos às vezes vêm trocados.
const { execFile } = require("child_process");

const SR = 8000, HOP = 80;   // 8 kHz; envelope a cada 10 ms

// Áudio mono 8 kHz de qualquer arquivo (vídeo ou áudio), como Float32Array
function lerAudio(arq, ffmpeg = "ffmpeg", sr = SR) {
  return new Promise((ok, erro) => {
    execFile(ffmpeg, ["-hide_banner", "-loglevel", "error", "-i", arq, "-vn", "-ac", "1", "-ar", String(sr), "-f", "f32le", "-"],
      { encoding: "buffer", maxBuffer: 1 << 30, windowsHide: true }, (e, out) => {
        if (e) return erro(new Error("Não consegui ler o áudio de " + arq + ": " + e.message));
        const b = Buffer.from(out); ok(new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)));
      });
  });
}
// Envelope de energia (RMS a cada "hop" amostras): resiste a pequenas diferenças de codec e volume
function envelope(sig, hop = HOP) {
  const n = Math.floor(sig.length / hop), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * hop; k < (i + 1) * hop; k++) s += sig[k] * sig[k]; e[i] = Math.sqrt(s / hop); }
  return e;
}
// Correlação normalizada (Pearson) do "alvo" deslizando dentro da "fonte", só nos atrasos [de, ate].
// Devolve { lag, nota } do melhor ponto (nota de -1 a 1).
function melhorLag(alvo, fonte, de = 0, ate = Infinity) {
  const M = alvo.length, N = fonte.length;
  if (!M || N < M) return { lag: 0, nota: -1 };
  let ma = 0; for (let i = 0; i < M; i++) ma += alvo[i]; ma /= M;
  const a = new Float64Array(M); let na = 0;
  for (let i = 0; i < M; i++) { a[i] = alvo[i] - ma; na += a[i] * a[i]; }
  na = Math.sqrt(na);
  if (!(na > 0)) return { lag: 0, nota: -1 };
  // somas acumuladas da fonte, pra variância de cada janela em O(1)
  const s1 = new Float64Array(N + 1), s2 = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) { s1[i + 1] = s1[i] + fonte[i]; s2[i + 1] = s2[i] + fonte[i] * fonte[i]; }
  let melhor = { lag: 0, nota: -1 };
  const ini = Math.max(0, de), fim = Math.min(N - M, ate);
  for (let L = ini; L <= fim; L++) {
    const sf = s1[L + M] - s1[L], vf = s2[L + M] - s2[L] - (sf * sf) / M;
    if (!(vf > 1e-12)) continue;
    let num = 0; for (let i = 0; i < M; i++) num += a[i] * fonte[L + i];
    const nota = num / (na * Math.sqrt(vf));
    if (nota > melhor.nota) melhor = { lag: L, nota };
  }
  return melhor;
}
// Onde o trecho (sinal 8 kHz) começa dentro do vídeo (sinal 8 kHz): primeiro pelo envelope (rápido), depois
// afina amostra a amostra perto do ponto achado. Devolve { off (s), nota (0–1, do envelope) }.
function acharTrecho(trecho, video, { sr = SR, hop = HOP } = {}) {
  const et = envelope(trecho, hop), ev = envelope(video, hop);
  const g = melhorLag(et, ev);
  if (g.nota < 0) return { off: 0, nota: 0 };
  // afina: até 2 s do começo do trecho, ±3 janelas do envelope
  const pedaco = trecho.subarray(0, Math.min(trecho.length, 2 * sr)), c = g.lag * hop;
  const f = melhorLag(pedaco, video, c - 3 * hop, c + 3 * hop);
  const off = (f.nota > 0.3 ? f.lag : c) / sr;
  return { off: +off.toFixed(4), nota: +g.nota.toFixed(3) };
}
// Escolhe, pra cada trecho, o vídeo onde ele casa melhor. achados[i][v] = { off, nota } do trecho i no vídeo v.
// Trecho abaixo de "minNota" fica de fora (sem par). Avisa quando dois trechos caem no mesmo pedaço do mesmo vídeo.
function escolherPares(trechos, achados, { minNota = 0.6 } = {}) {
  const out = trechos.map((t, i) => {
    let v = -1, m = { nota: -1 };
    achados[i].forEach((a, j) => { if (a && a.nota > m.nota) { m = a; v = j; } });
    return { i, ini: t.ini, fim: t.fim, video: m.nota >= minNota ? v : -1, off: m.off, nota: m.nota };
  });
  for (const a of out) for (const b of out) if (a !== b && a.video >= 0 && a.video === b.video && a.i < b.i) {
    const sobre = Math.min(a.off + (a.fim - a.ini), b.off + (b.fim - b.ini)) - Math.max(a.off, b.off);
    if (sobre > 0.5) b.repete = a.i;
  }
  return out;
}

module.exports = { lerAudio, envelope, melhorLag, acharTrecho, escolherPares, SR_ENCAIXE: SR };
