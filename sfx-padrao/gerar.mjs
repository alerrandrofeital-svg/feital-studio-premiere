// Gera os sons de síntese do pacote padrão (whoosh, zoom, riser, impacto, flash), 100% nossos.
// Uso: node gerar.mjs <pasta-de-saida>   (sem pasta: grava aqui mesmo)
// Tudo em 48 kHz estéreo, pico em -1 dBFS. Sem dependências: só matemática e um gravador de WAV.
import fs from "node:fs";
import path from "node:path";

const SR = 48000;
const saida = process.argv[2] || path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
fs.mkdirSync(saida, { recursive: true });

// ruído com semente (o mesmo som toda vez que gerar)
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1; }
// filtro de estado variável (passa-banda / passa-baixa) com corte que muda a cada amostra
function svf() { let lp = 0, bp = 0; return (x, fc, q) => { const f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 6) / SR); const hp = x - lp - bp / q; bp += f * hp; lp += f * bp; return { lp, bp, hp }; }; }
const lerp = (a, b, t) => a + (b - a) * t;
const expo = (a, b, t) => a * Math.pow(b / a, t);   // varredura exponencial (soa natural)
const env = (t, ataque, dur, curva = 2) => (t < ataque ? Math.pow(t / ataque, curva) : Math.pow(Math.max(0, 1 - (t - ataque) / (dur - ataque)), curva));

function grava(nome, L, R) {
  let pico = 0; for (let i = 0; i < L.length; i++) pico = Math.max(pico, Math.abs(L[i]), Math.abs(R[i]));
  const g = pico ? Math.pow(10, -1 / 20) / pico : 1, n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * g)) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * g)) * 32767), 46 + i * 4); }
  fs.writeFileSync(path.join(saida, nome + ".wav"), buf);
  console.log(nome + ".wav  " + (n / SR).toFixed(2) + " s");
}
function faz(dur, fn) { const n = Math.round(dur * SR), L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { const [l, r] = fn(i / SR, i); L[i] = l; R[i] = r; } return [L, R]; }

// whoosh: ruído num passa-banda que sobe e desce, passando da esquerda pra direita
// (dois filtros em série: a banda fica estreita e a varredura aparece, senão vira chiado)
function whoosh(nome, { dur = 0.7, pico = 0.45, f0 = 250, f1 = 2200, f2 = 400, q = 3.5, seed = 1, panDe = -0.7, panAte = 0.7 } = {}) {
  const r = rnd(seed), fl = svf(), fl2 = svf(), fr = svf(), fr2 = svf(), pk = pico * dur;
  grava(nome, ...faz(dur, (t) => {
    const u = t / dur, fc = t < pk ? expo(f0, f1, t / pk) : expo(f1, f2, (t - pk) / (dur - pk));
    const e = env(t, pk, dur, 1.6), p = lerp(panDe, panAte, u), n = r();
    const a = fl2(fl(n, fc, q).bp, fc, q).bp * e, b = fr2(fr(n * 0.9 + r() * 0.1, fc * 1.03, q).bp, fc * 1.03, q).bp * e;
    return [a * (1 - p) * 0.8, b * (1 + p) * 0.8];
  }));
}
// zoom: varredura rápida pra cima com um tom que sobe junto
function zoom(nome, { dur = 0.55, f0 = 180, f1 = 1400, seed = 7, desce = false } = {}) {
  const r = rnd(seed), fl = svf(); let fase = 0;
  grava(nome, ...faz(dur, (t) => {
    const u = desce ? 1 - t / dur : t / dur, e = desce ? env(t, 0.04, dur, 1.4) : env(t, dur * 0.85, dur, 2.2);
    const fc = expo(400, 6000, u), ru = fl(r(), fc, 1.2).bp * 0.7;
    fase += (2 * Math.PI * expo(f0, f1, u)) / SR; const tom = Math.sin(fase) * 0.35 + Math.sin(fase * 2) * 0.1;
    const s = (ru + tom) * e; return [s, s];
  }));
}
// riser: sobe por 1,6 s (ruído + dois tons que sobem + tremolo acelerando) e corta seco no pico
function riser(nome, { dur = 1.6, seed = 11 } = {}) {
  const r = rnd(seed), fl = svf(), fr = svf(); let f1 = 0, f2 = 0, trem = 0;
  grava(nome, ...faz(dur, (t) => {
    const u = t / dur, e = Math.pow(u, 1.8) * (u > 0.985 ? (1 - u) / 0.015 : 1);
    const fc = expo(200, 7000, u), n = r();
    f1 += (2 * Math.PI * expo(140, 880, u)) / SR; f2 += (2 * Math.PI * expo(141.5, 890, u)) / SR;
    trem += (2 * Math.PI * expo(3, 22, u)) / SR; const tr = 0.75 + 0.25 * Math.sin(trem);
    const tom = (Math.sin(f1) + Math.sin(f2)) * 0.22;
    return [(fl(n, fc, 1.4).bp * 0.6 + tom) * e * tr, (fr(-n, fc * 1.05, 1.4).bp * 0.6 + tom) * e * tr];
  }));
}
// impacto: grave que cai de 95 para 38 Hz + estalo filtrado + saturação leve
function impacto(nome, { dur = 1.4, seed = 3, corpo = 1 } = {}) {
  const r = rnd(seed), fl = svf(); let fase = 0;
  grava(nome, ...faz(dur, (t) => {
    fase += (2 * Math.PI * expo(95, 38, Math.min(1, t / 0.5))) / SR;
    const grave = Math.sin(fase) * Math.exp(-t * 3.2) * corpo;
    const estalo = fl(r(), expo(5000, 300, Math.min(1, t / 0.12)), 0.9).lp * Math.exp(-t * 28) * 1.2;
    const cauda = fl(r(), 900, 0.7).lp * Math.exp(-t * 5) * 0.15;
    const s = Math.tanh((grave + estalo + cauda) * 1.8) * Math.min(1, t / 0.002); return [s, s];
  }));
}
// flash: obturador de câmera (dois estalos secos + mola)
function flash(nome, { seed = 5 } = {}) {
  const r = rnd(seed), fl = svf(), fm = svf(); const golpe = (t, t0, larg) => (t >= t0 && t < t0 + larg ? Math.exp(-(t - t0) / (larg / 5)) : 0);
  grava(nome, ...faz(0.32, (t) => {
    const n = r(), clk = golpe(t, 0.005, 0.02) + golpe(t, 0.085, 0.03) * 0.8;
    const alto = fl(n, 4200, 0.8).bp * clk * 1.3, mola = fm(n, 900, 3).bp * (golpe(t, 0.01, 0.12) * 0.08);
    const s = alto + mola; return [s, s * 0.95];
  }));
}

whoosh("whoosh-suave", { dur: 0.75, pico: 0.5, seed: 1 });
whoosh("whoosh-rapido", { dur: 0.42, pico: 0.4, f1: 3000, q: 4, seed: 2 });
whoosh("whoosh-grave", { dur: 0.9, pico: 0.45, f0: 110, f1: 1100, f2: 180, q: 3, seed: 4, panDe: 0.6, panAte: -0.6 });
zoom("zoom-in", { seed: 7 });
zoom("zoom-out", { seed: 8, desce: true });
riser("riser", { seed: 11 });
impacto("impacto-grave", { seed: 3 });
impacto("impacto-curto", { dur: 0.7, seed: 9, corpo: 0.7 });
flash("flash-camera-shutter", { seed: 5 });
