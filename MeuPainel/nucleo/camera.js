// nucleo/camera.js — punch-in, câmera no rosto e enquadramento
const { frasesDe } = require("./corte.js");
const { normalizar } = require("./base.js");

// Devolve [{t, m}] (tempo da sequência, multiplicador da escala). m = 1 é o enquadramento normal.
// alternado: alterna normal/fechado a cada frase (sem trocar antes de "minIntervalo")
// impacto: fecha nas frases com palavra-chave ou número e volta na frase seguinte
function eventosPunchin(palavras, { estilo = "alternado", forca = 0.12, chaves = [], minIntervalo = 2.0 } = {}) {
  const frases = frasesDe(palavras);
  const z = 1 + forca, ev = [{ t: 0, m: 1 }];
  if (estilo === "alternado") {
    let m = 1, ultimo = 0;
    for (const f of frases) {
      if (f[0].t - ultimo < minIntervalo) continue;
      m = m === 1 ? z : 1; ev.push({ t: +f[0].t.toFixed(3), m }); ultimo = f[0].t;
    }
  } else {
    const ch = new Set(chaves.map((c) => normalizar(c)).filter(Boolean));
    let ultimo = -1e9;
    frases.forEach((f, i) => {
      const alvo = f.find((p) => ch.has(p.palavra) || /\d/.test(p.palavra) || /!$/.test(p.bruto));
      if (!alvo || alvo.t - ultimo < minIntervalo + 1) return;
      ev.push({ t: +alvo.t.toFixed(3), m: z });
      const volta = frases[i + 1] ? frases[i + 1][0].t : f[f.length - 1].f + 0.5;
      ev.push({ t: +Math.min(volta, alvo.t + 3).toFixed(3), m: 1 });
      ultimo = alvo.t;
    });
  }
  return ev;
}
// largura/altura de exibição do vídeo (considera rotação de celular); cache por arquivo
const _dims = new Map();
function dimensoesVideo(arq, cfg = {}) {
  if (_dims.has(arq)) return _dims.get(arq);
  let d = null;
  try {
    const probe = cfg.ffprobe || (cfg.ffmpeg && /ffmpeg(\.exe)?$/i.test(cfg.ffmpeg) ? cfg.ffmpeg.replace(/ffmpeg(\.exe)?$/i, (m) => m.replace("ffmpeg", "ffprobe")) : "ffprobe");
    const out = require("child_process").execFileSync(probe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:stream_side_data=rotation", "-of", "json", arq], { encoding: "utf8", windowsHide: true, timeout: 15000 });
    const st = (JSON.parse(out).streams || [])[0];
    if (st && st.width) {
      const rot = Math.abs(((st.side_data_list || []).find((x) => x.rotation != null) || {}).rotation || 0) % 180 === 90;
      d = rot ? { w: st.height, h: st.width } : { w: st.width, h: st.height };
    }
  } catch (e) {}
  _dims.set(arq, d);
  return d;
}
// 🎥 câmera no rosto: do rastro do rosto (rosto.py) para quadros-chave do efeito Transformar de um clipe.
// O Transformar age no quadro original (antes do Movimento), então o Movimento fica livre pra você reenquadrar à mão.
// rosto = {W, H, amostras:[[t, cx, cy, larg, alt]]}; clipe = {ini, fim, entrada, vel, mov:{s, x, y}} (Movimento: escala %, posição normalizada)
// seq = {W, H, fps}; modo: "segue" (aproxima devagar e respira), "punch" (alterna aberto/fechado pela ordem), "centro" (só acompanha)
// Saída: chaves [{t (tempo da mídia), x, y (Posição do Transformar, normalizada no quadro original), s (Escala do Transformar %)}]
// fixo = {cx, cy}: modo "estavel" usa esse centro (o mesmo pra todos os cortes seguidos do mesmo vídeo) e não anima nada
function caminhoCamera(rosto, clipe, seq, { modo = "segue", forca = "medio", ordem = 0, alvoX = 0.5, alvoY = 0.38, fixo = null } = {}) {
  const am = (rosto && rosto.amostras) || [], W = rosto && rosto.W, H = rosto && rosto.H;
  if (!am.length || !W || !H) return null;
  const vel = clipe.vel || 1, t0 = clipe.entrada, t1 = clipe.entrada + (clipe.fim - clipe.ini) * vel;
  const passo = 1 / 10, folga = 1.5;
  const pts = am.filter((a) => a[1] != null && a[0] >= t0 - folga && a[0] <= t1 + folga);
  if (pts.length < 3 || pts.filter((a) => a[0] >= t0 && a[0] <= t1).length < Math.max(2, (t1 - t0) * 2)) return null;
  const amostra = (t, k) => {
    if (t <= pts[0][0]) return pts[0][k];
    if (t >= pts[pts.length - 1][0]) return pts[pts.length - 1][k];
    let i = 1; while (pts[i][0] < t) i++;
    const a = pts[i - 1], b = pts[i], u = (t - a[0]) / (b[0] - a[0] || 1);
    return a[k] + (b[k] - a[k]) * u;
  };
  const ts = []; for (let t = t0 - folga; t <= t1 + folga + 1e-9; t += passo) ts.push(t);
  // suaviza (gaussiana): a câmera "segue" com atraso de operador, sem tremer junto com a cabeça
  const suave = (arr, sigma) => {
    const r = Math.ceil(sigma * 3 / passo), w = []; for (let k = -r; k <= r; k++) w.push(Math.exp(-0.5 * Math.pow(k * passo / sigma, 2)));
    return arr.map((_, i) => { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const j = Math.min(arr.length - 1, Math.max(0, i + k)); s += arr[j] * w[k + r]; n += w[k + r]; } return s / n; });
  };
  const est = modo === "estavel" && fixo;
  const fx = est ? ts.map(() => fixo.cx) : suave(ts.map((t) => amostra(t, 1)), 0.6), fy = est ? ts.map(() => fixo.cy) : suave(ts.map((t) => amostra(t, 2)), 0.6), fw = suave(ts.map((t) => amostra(t, 3)), 1.2);
  // Movimento do clipe: quanto do quadro original aparece na tela
  const mov = clipe.mov || {}, m = mov.s || Math.max(seq.W / W, seq.H / H) * 100, Mx = mov.x ?? 0.5, My = mov.y ?? 0.5;
  const dw = W * m / 100, dh = H * m / 100;                       // tamanho do quadro original na tela (px da sequência)
  const visX = [Math.max(0, 0.5 - Mx * seq.W / dw), Math.min(1, 0.5 + (1 - Mx) * seq.W / dw)];   // trecho do original que a tela mostra
  const visY = [Math.max(0, 0.5 - My * seq.H / dh), Math.min(1, 0.5 + (1 - My) * seq.H / dh)];
  const F = { suave: 0, medio: 1, forte: 2 }[forca] ?? 1;
  const meio = fw.slice(Math.round(folga / passo), fw.length - Math.round(folga / passo));
  const largRosto = meio.reduce((a, b) => a + b, 0) / Math.max(1, meio.length);
  const rostoNaTela = largRosto * dw / seq.W;                      // largura do rosto (fração da tela) sem a câmera
  const dur = t1 - t0;
  const zoomEm = (t) => {
    if (modo === "punch") {
      if (ordem % 2 === 0) return [1.0, 1.04, 1.06][F];
      const alvo = [0.36, 0.44, 0.52][F];
      return Math.min(2.6, Math.max([1.25, 1.35, 1.5][F], alvo / Math.max(0.05, rostoNaTela)));   // avatar já em close: o fechado ainda dá o "tranco"
    }
    if (modo === "centro") return [1.06, 1.1, 1.14][F];
    if (modo === "estavel") return [1.04, 1.08, 1.12][F];
    // segue: aproxima devagar (referência: +12 % em ~4 s). Clipe longo "respira": aproxima 4 s, afasta 4 s
    const z0 = [1.04, 1.06, 1.08][F], A = [0.07, 0.12, 0.18][F], P = 8;
    return z0 + A * (1 - Math.cos(2 * Math.PI * Math.max(0, t - t0) / P)) / 2 * (dur > 0 ? 1 : 0);
  };
  const ch = [];
  ts.forEach((t, i) => {
    if (t < t0 - 1e-6 || t > t1 + 1e-6) return;
    const z = zoomEm(t);
    // ponto do original que tem que ficar no alvo da tela → posição do Transformar (âncora no centro do original)
    const ax = 0.5 + (alvoX - Mx) * seq.W / dw, ay = 0.5 + (alvoY - My) * seq.H / dh;
    let x = ax - (fx[i] - 0.5) * z, y = ay - (fy[i] - 0.5) * z;
    // o quadro ampliado tem que cobrir todo o trecho que a tela mostra (nunca aparece borda)
    x = Math.min(visX[0] + z / 2, Math.max(visX[1] - z / 2, x)); y = Math.min(visY[0] + z / 2, Math.max(visY[1] - z / 2, y));
    ch.push({ t: +t.toFixed(4), x: +x.toFixed(5), y: +y.toFixed(5), s: +(z * 100).toFixed(2) });
  });
  const q = vel / (seq.fps || 30);
  if (ch.length && ch[0].t > t0 + 1e-3) ch.unshift({ ...ch[0], t: +t0.toFixed(4) });
  if (ch.length && ch[ch.length - 1].t < t1 - q - 1e-3) ch.push({ ...ch[ch.length - 1], t: +(t1 - q).toFixed(4) });
  // enxuga: tira chaves que caem na reta entre as vizinhas (Douglas-Peucker em x, y, escala)
  const tol = 0.0015, dist = (p, a, b) => {
    const u = (p.t - a.t) / (b.t - a.t || 1), lx = a.x + (b.x - a.x) * u, ly = a.y + (b.y - a.y) * u, ls = a.s + (b.s - a.s) * u;
    return Math.max(Math.abs(p.x - lx), Math.abs(p.y - ly), Math.abs(p.s - ls) / 100);
  };
  const dp = (a, b) => {
    let k = -1, mx = 0; for (let i = a + 1; i < b; i++) { const d = dist(ch[i], ch[a], ch[b]); if (d > mx) { mx = d; k = i; } }
    return mx > tol && k > 0 ? [...dp(a, k).slice(0, -1), ...dp(k, b)] : [a, b];
  };
  const keep = ch.length > 2 ? dp(0, ch.length - 1) : ch.map((_, i) => i);
  return { chaves: keep.map((i) => ch[i]), rostoNaTela: +rostoNaTela.toFixed(3) };
}
// escala (%) do Movimento pra o vídeo cobrir o quadro inteiro, sem tarja
function escalaCobre(dims, W, H) { return dims ? +(Math.max(W / dims.w, H / dims.h) * 100 + 0.5).toFixed(1) : null; }

// cortes seguidos do mesmo vídeo (o avatar picotado pelo corte de silêncio) viram um grupo com UM centro só: a mediana do rosto
function centrosEstaveis(lista, rostos, { junta = 0.15 } = {}) {
  const out = new Map(), med = (v) => { const s = v.slice().sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0.5; };
  let g = [];
  const fecha = () => {
    if (!g.length) return; const ro = rostos[g[0].midia], am = (ro && ro.amostras) || [], xs = [], ys = [];
    for (const cl of g) { const a = cl.entrada, b = cl.entrada + (cl.fim - cl.ini) * (cl.vel || 1); for (const p of am) if (p[1] != null && p[0] >= a && p[0] <= b) { xs.push(p[1]); ys.push(p[2]); } }
    const c = { cx: med(xs), cy: med(ys) }; for (const cl of g) out.set(cl, c); g = [];
  };
  for (const cl of lista) { const u = g[g.length - 1]; if (u && (u.midia !== cl.midia || cl.ini - u.fim > junta)) fecha(); g.push(cl); }
  fecha();
  return out;
}
// Python + rosto.py da câmera no rosto: o do editor (pasta estilos) ou o do pacote Feital Studio IA (bin/py + bin/indice). null = não tem
function iaDoRosto(c) {
  const fs = require("fs"), path = require("path"), tem = (p) => fs.existsSync(p);
  if (c.estilos) { const py = path.join(c.estilos, ".venv", "Scripts", "python.exe"), sc = path.join(c.estilos, "rosto.py"); if (tem(py) && tem(sc)) return { py, sc }; }
  if (c.python && c.indice) { const sc = path.join(c.indice, "rosto.py"); if (tem(c.python) && tem(sc) && tem(path.join(path.dirname(c.python), "Lib", "site-packages", "mediapipe"))) return { py: c.python, sc }; }
  return null;
}
module.exports = { iaDoRosto, centrosEstaveis, eventosPunchin, dimensoesVideo, caminhoCamera, escalaCobre };
