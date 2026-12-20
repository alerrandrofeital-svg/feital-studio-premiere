// nucleo/viradas.js — avatar em vai-e-volta (Dream Face): acha onde o vídeo "volta no tempo" e diz onde o avatar não deve aparecer.
// Na virada, o quadro t+d é o espelho do t−d. Nota = diferença espelhada ÷ movimento normal: perto de 0 só existe numa virada de verdade.
// Medido em 2026-12: Dream Face 0,07 a 0,29; HeyGen quase sempre acima de 0,40 (as exceções são soltas, sem ritmo).
const cp = require("child_process"), fs = require("fs"), path = require("path");
const V_FPS = 12, V_L = 48, V_A = 64, V_MEIA = 18, V_CORTE = 0.34, V_FOLGA = 0.5;

const quadrosCinza = (arq, ffmpeg) => new Promise((ok, erro) => {
  const p = cp.spawn(ffmpeg || "ffmpeg", ["-v", "error", "-threads", "4", "-i", arq, "-an", "-vf", "fps=" + V_FPS + ",scale=" + V_L + ":" + V_A + ",format=gray", "-f", "rawvideo", "-"], { windowsHide: true }), l = [];
  let e = ""; p.stdout.on("data", (d) => l.push(d)); p.stderr.on("data", (d) => { e = (e + d).slice(-400); });
  p.on("error", erro); p.on("close", (c) => { const b = Buffer.concat(l); return b.length ? ok(b) : erro(new Error("FFmpeg não leu o vídeo (" + c + "): " + e)); });
});
// F = quadros cinza em sequência. Devolve [{t, nota, forca}] (t em segundos do arquivo; forca = quanto a imagem mexe em volta da virada)
async function viradasDosQuadros(F, { tam = V_L * V_A, fps = V_FPS, respira } = {}) {
  const n = Math.floor(F.length / tam), D = V_MEIA, notas = new Float32Array(2 * n).fill(9);
  const dif = (a, b) => { let s = 0; const x = a * tam, y = b * tam; for (let i = 0; i < tam; i++) { const d = F[x + i] - F[y + i]; s += d < 0 ? -d : d; } return s / tam; };
  for (let c2 = 2 * D; c2 < 2 * (n - 1 - D); c2++) {   // o centro anda de meio em meio quadro
    const a0 = c2 >> 1, b0 = (c2 + 1) >> 1; let esp = 0, mov = 0;
    for (let k = 0; k < D; k++) { esp += dif(a0 - k, b0 + k); mov += dif(a0 - D + 1 + k, b0 + k); }
    notas[c2] = esp / D / (mov / D + 0.35);
    if (respira && c2 % 300 === 0) await respira();
  }
  const out = [], perto = 2 * fps * 2.5;
  for (const i of [...notas.keys()].filter((i) => notas[i] < V_CORTE).sort((a, b) => notas[a] - notas[b])) if (out.every((j) => Math.abs(i - j) > perto)) out.push(i);
  return out.sort((a, b) => a - b).map((i) => { const c = Math.round(i / 2), k = Math.round(0.4 * fps); return { t: +(i / 2 / fps).toFixed(3), nota: +notas[i].toFixed(3), forca: +((dif(c - k, c) + dif(Math.min(n - 1, c + k), c)) / 2).toFixed(2) }; });
}
// gesto simétrico ou corte seco também pode parecer virada; a de verdade se repete no mesmo intervalo (4 a 30 s).
// Fica a virada que faz parte de 3 igualmente espaçadas; em vídeo curto, onde não cabem 3, a que bate com o intervalo contado do começo.
function soComRitmo(v, dur, { min = 4, max = 30, erro = 0.25 } = {}) {
  const fica = new Set(), igual = (a, b) => Math.abs(a - b) <= erro;
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
    const p = v[j].t - v[i].t; if (p < min || p > max) continue;
    const k = v.findIndex((x) => igual(x.t, v[j].t + p)); if (k > 0) [i, j, k].forEach((x) => fica.add(x));
  }
  const p0 = v.length ? v[0].t : 0;
  if (!fica.size && p0 >= min && p0 <= max && dur <= 3.2 * p0) {
    const bate = v.map((x, i) => i).filter((i) => igual(v[i].t, p0 * Math.round(v[i].t / p0))), cabem = Math.max(1, Math.floor((dur - 1.7) / p0));
    if (bate.length >= cabem && (cabem > 1 || v[0].nota < 0.27)) bate.forEach((i) => fica.add(i));   // uma só: precisa ser bem nítida
  }
  return v.filter((x, i) => fica.has(i));
}
// período regular: completa a virada que caiu perto demais do fim do arquivo pra ser medida
function completaPeriodo(v, dur) {
  if (v.length < 3) return v;
  const d = v.slice(1).map((x, i) => x.t - v[i].t).sort((a, b) => a - b), p = d[d.length >> 1];
  if (d.some((x) => Math.abs(x - p) > 0.4)) return v;
  const u = v[v.length - 1], t = +(u.t + p).toFixed(3); return t < dur - 0.1 && t > dur - 2.2 ? [...v, { t, nota: null, forca: u.forca, prevista: true }] : v;
}
// uma medida por arquivo, guardada em disco (muda a data ou o tamanho do arquivo: mede de novo)
const _medindo = new Map(), chaveArq = (arq) => { const s = fs.statSync(arq); return path.normalize(arq).toLowerCase() + "|" + s.size + "|" + Math.round(s.mtimeMs); };
const lerGuardadas = (arq) => { try { return JSON.parse(fs.readFileSync(arq, "utf8")); } catch (e) { return {}; } };
async function viradasDoVideo(arq, { ffmpeg, guarda, soGuardadas } = {}) {
  const k = chaveArq(arq), g = guarda ? lerGuardadas(guarda) : {};
  if (g[k]) return g[k]; if (_medindo.has(k)) return _medindo.get(k); if (soGuardadas) return null;
  const faz = (async () => {
    const F = await quadrosCinza(arq, ffmpeg), dur = F.length / (V_L * V_A) / V_FPS;
    const r = { dur: +dur.toFixed(2), v: completaPeriodo(soComRitmo(await viradasDosQuadros(F, { respira: () => new Promise((ok) => setTimeout(ok, 0)) }), dur), dur) };
    if (guarda) { const t = lerGuardadas(guarda); t[k] = r; const ks = Object.keys(t); for (const x of ks.slice(0, Math.max(0, ks.length - 200))) delete t[x]; fs.mkdirSync(path.dirname(guarda), { recursive: true }); fs.writeFileSync(guarda, JSON.stringify(t)); }
    return r;
  })();
  _medindo.set(k, faz); try { return await faz; } finally { _medindo.delete(k); }
}
// avatar andando (a imagem inteira muda): na volta ele anda pra trás, então a volta toda fica de fora
const avatarAnda = (v) => { const f = v.map((x) => x.forca).sort((a, b) => a - b); return f.length > 0 && f[f.length >> 1] >= 14; };
// clipes da V1 ({ini, fim, ent, sai, midia}) + medidas por arquivo → viradas e trechos proibidos em tempo de timeline.
// evita: "auto" (volta inteira só se ele anda) | "viradas" | "voltas" | "idas"
function viradasNaTimeline(clipes, medidas, { folga = V_FOLGA, evita = "auto" } = {}) {
  const viradas = [], fora = [], voltas = [];
  for (const c of clipes) {
    const m = medidas[c.midia]; if (!m || !m.v.length || c.ent == null || !(c.sai > c.ent)) continue;
    const vel = (c.fim - c.ini) / (c.sai - c.ent), naT = (s) => +(c.ini + (s - c.ent) * vel).toFixed(3);
    const poe = (a, b) => { const x = Math.max(a, c.ent), y = Math.min(b, c.sai); if (y - x > 0.02) { fora.push([naT(x), naT(y)]); return [naT(x), naT(y)]; } };
    // virada bem em cima de um corte não aparece: o corte já esconde
    for (const v of m.v) if (v.t > c.ent + 0.08 && v.t < c.sai - 0.08) { viradas.push({ t: naT(v.t), forca: v.forca, midia: c.midia }); poe(v.t - folga / vel, v.t + folga / vel); }
    const modo = evita === "auto" ? (avatarAnda(m.v) ? "voltas" : "viradas") : evita;
    if (modo !== "viradas") { const b = [0, ...m.v.map((x) => x.t), m.dur]; for (let i = modo === "voltas" ? 1 : 0; i + 1 < b.length; i += 2) { const p = poe(b[i], b[i + 1]); if (p) voltas.push({ ini: p[0], fim: p[1], midia: c.midia }); } }
  }
  const junto = []; for (const [a, b] of fora.sort((x, y) => x[0] - y[0])) { const u = junto[junto.length - 1]; if (u && a <= u[1] + 0.02) u[1] = Math.max(u[1], b); else junto.push([a, b]); }
  return { viradas: viradas.sort((a, b) => a.t - b.t), fora: junto, voltas };
}
const livresDe = (ini, fim, fora) => require("./corte.js").subtrair([[ini, fim]], fora);
// cada frase ganha "limpo" (maior pedaço seguido sem virada, em segundos) e "virada" (tem alguma dentro)
function marcaLimpos(lista, fora) {
  for (const x of lista) { const l = livresDe(x.ini, x.fim, fora); x.limpo = +Math.max(0, ...l.map(([a, b]) => b - a)).toFixed(3); x.virada = l.reduce((s, [a, b]) => s + b - a, 0) < x.fim - x.ini - 0.02; }
  return lista;
}
// tira as viradas dos trechos do avatar; pedaço menor que "min" vira b-roll
const limpaTrechos = (segs, fora, min = 1.2) => (fora.length ? segs.flatMap((s) => livresDe(s.ini, s.fim, fora).filter(([a, b]) => b - a >= min - 0.001).map(([ini, fim]) => ({ ...s, ini, fim }))) : segs);
// Revisor: viradas que estão à mostra (o clipe de cima é o próprio avatar) → janela de b-roll que cobre cada uma.
// Não deixa lasca de avatar piscando: se sobrar menos de 1 s até o corte vizinho, a janela vai até ele.
function viradasVisiveis(mapa, viradas, { folga = V_FOLGA, dura = 2, voltas = [] } = {}) {
  const vis = (mapa.video || []).filter((c) => !c.extra && c.midia && c.fim > c.ini), fps = mapa.fps || 30, q = (x) => Math.round(x * fps) / fps, out = [];
  for (const v of viradas) {
    const topo = vis.filter((c) => c.ini <= v.t && c.fim > v.t).sort((a, b) => b.tr - a.tr)[0]; if (!topo || topo.midia !== v.midia) continue;
    let de = topo.ini, ate = topo.fim; for (const c of vis) if (c.tr > topo.tr) { if (c.fim <= v.t) de = Math.max(de, c.fim); else if (c.ini > v.t) ate = Math.min(ate, c.ini); }
    let a = Math.max(de, v.t - folga), b = Math.min(ate, Math.max(v.t + folga, a + dura)); if (a - de < 1) a = de; if (ate - b < 1) b = ate;
    const u = out[out.length - 1]; if (u && a - u.fim < 1) { u.fim = Math.max(u.fim, q(b)); u.dur = +(u.fim - u.ini).toFixed(3); u.forca = Math.max(u.forca, v.forca); continue; }
    out.push({ t: v.t, ini: q(a), fim: q(b), dur: +(q(b) - q(a)).toFixed(3), forca: v.forca });
  }
  // avatar andando pra trás à mostra: a volta inteira pede cobertura (junta com a virada que estiver encostada)
  for (const w of voltas) {
    const base = vis.filter((c) => c.tr === 0 && c.midia === w.midia).map((c) => [Math.max(c.ini, w.ini), Math.min(c.fim, w.fim)]).filter(([a, b]) => b > a);
    const cima = vis.filter((c) => c.tr > 0).map((c) => [c.ini, c.fim]), { subtrair } = require("./corte.js");
    for (const [a, b] of subtrair(base, cima)) if (b - a >= 0.5) out.push({ t: a, ini: q(a), fim: q(b), dur: +(q(b) - q(a)).toFixed(3), forca: 20, volta: true });
  }
  const j = []; for (const x of out.sort((a, b) => a.ini - b.ini)) { const u = j[j.length - 1]; if (u && x.ini <= u.fim + 0.02) { u.fim = Math.max(u.fim, x.fim); u.dur = +(u.fim - u.ini).toFixed(3); u.forca = Math.max(u.forca, x.forca); u.volta = u.volta || x.volta; } else j.push(x); }
  return j;
}
module.exports = { soComRitmo, viradasDosQuadros, completaPeriodo, viradasDoVideo, avatarAnda, viradasNaTimeline, marcaLimpos, limpaTrechos, viradasVisiveis };
