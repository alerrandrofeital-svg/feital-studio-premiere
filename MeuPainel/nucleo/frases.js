// nucleo/frases.js — legenda por frase: lê o que está na timeline, corrige o texto e descobre o menor pedaço que precisa de render novo
// Cada render guarda em legenda.json (na pasta da legenda) o estilo e as palavras de cada arquivo .mov. Como o texto é achado pelo arquivo
// que está na timeline, cópias da sequência e o Ctrl+Z do Premiere sempre mostram o texto certo.
const fs = require("fs"), path = require("path");
const { normalizar } = require("./base.js");
const { prepararPalavras } = require("./legenda.js");
const MOTOR = path.join(__dirname, "..", "legendas", "motor.js");

// os blocos que aparecem na tela, com as regras do próprio motor (o trecho é lido do motor.js, pra nunca ficarem diferentes)
let _agrupa = null;
function gruposLegenda(palavras, estilo) {
  if (!_agrupa) { const s = fs.readFileSync(MOTOR, "utf8"), a = s.indexOf("// ---- agrupa"), b = s.indexOf("const textoDe"); if (a < 0 || b < a) throw new Error("O motor da legenda mudou: não achei os blocos."); _agrupa = new Function("L", "E", "ANT", s.slice(a, b) + "\nreturn grupos;"); }
  return palavras.length ? _agrupa({ palavras }, estilo, estilo.antecipa != null ? estilo.antecipa : 0.1) : [];
}
const estiloDe = (c) => Object.assign(JSON.parse(fs.readFileSync(path.join(path.dirname(MOTOR), "estilos", c.estilo + ".json"), "utf8")), c.ajusteEstilo || {});

function lerManifesto(pasta) { try { const m = JSON.parse(fs.readFileSync(path.join(pasta, "legenda.json"), "utf8")); return m.camadas && m.arquivos ? m : { camadas: {}, arquivos: {} }; } catch (e) { return { camadas: {}, arquivos: {} }; } }
function gravaManifesto(pasta, id, camada, pecas) {
  const m = lerManifesto(pasta); m.camadas[id] = camada;
  for (const p of pecas) m.arquivos[path.basename(p.arquivo)] = { camada: id, ini: p.t, dur: p.dur };
  fs.writeFileSync(path.join(pasta, "legenda.json"), JSON.stringify(m));
}

// clipes = [{tr, ini, fim, entrada, midia, ajuste}] da timeline. antiga(clipe) = camada montada pra legenda feita antes do legenda.json
// Devolve as "folhas": { camada, raiz, pasta, tr, delta, faixas: [[ini, fim]], palavras } em tempo da legenda (timeline = tempo + delta)
function lerTimeline(clipes, { antiga = () => null } = {}) {
  const man = {}, folhas = new Map();
  for (const c of clipes.slice().sort((a, b) => a.ini - b.ini)) {
    const pasta = path.dirname(c.midia), nome = path.basename(c.midia), m = man[pasta] || (man[pasta] = lerManifesto(pasta));
    let velho = false, arq = m.arquivos[nome], cam = arq && m.camadas[arq.camada];
    if (!cam) { const v = antiga(c); if (!v) continue; cam = v; velho = true; arq = { camada: v.raiz, ini: +(c.ini - c.entrada).toFixed(4) }; }
    const a = arq.ini + c.entrada, b = a + (c.fim - c.ini), delta = +(c.ini - a).toFixed(3), k = [pasta, cam.raiz, c.tr, delta].join("|");
    if (!folhas.has(k)) folhas.set(k, { chave: k, pasta, raiz: cam.raiz, camada: cam, tr: c.tr, delta, faixas: [], trechos: [], palavras: [], ajuste: c.ajuste || null });
    if (velho) folhas.get(k).antiga = true;
    const f = folhas.get(k), E = estiloDe(cam), ant = E.antecipa != null ? E.antecipa : 0.1, q = 1 / (cam.fps || 30), comeco = cam.trechos.some((t) => Math.abs(t.ini - a) < q * 1.5);
    f.faixas.push([a, b]); f.trechos.push(...cam.trechos.map((t) => [t.ini, t.ini + t.dur]));
    for (const p of cam.palavras) {
      const s = p.t - ant;
      if (s <= b - q + 1e-4 && (s > a - q + 1e-4 || (comeco && p.t >= a - 0.06)) && !f.palavras.some((x) => x.t === p.t && x.txt === p.txt)) f.palavras.push({ ...p });
    }
  }
  for (const f of folhas.values()) {
    f.palavras.sort((x, y) => x.t - y.t);
    // os trechos inteiros de quando a legenda foi feita (é na beirada deles que o fundo escurecido entra e sai)
    const j = []; for (const [a, b] of f.trechos.sort((x, y) => x[0] - y[0] || x[1] - y[1])) { const u = j[j.length - 1]; if (u && a < u[1] - 0.02) u[1] = Math.max(u[1], b); else j.push([a, b]); }
    f.trechos = j.map(([a, b]) => ({ ini: +a.toFixed(4), dur: +(b - a).toFixed(4) }));
  }
  return [...folhas.values()];
}
// frases pra lista: até a pontuação final ou uma pausa; frase com mais de 16 palavras quebra na vírgula. Devolve [{ folha, ini, fim, palavras }] na ordem da timeline
function frasesDaTela(folhas, { max = 16 } = {}) {
  const out = [];
  for (const f of folhas) {
    const juntas = []; for (const [a, b] of f.faixas.slice().sort((x, y) => x[0] - y[0])) { const u = juntas[juntas.length - 1]; if (u && a - u[1] < 0.05) u[1] = Math.max(u[1], b); else juntas.push([a, b]); }
    let g = [];
    f.palavras.forEach((p, i) => {
      g.push(p); const x = f.palavras[i + 1];
      const solta = x && !juntas.some(([a, b]) => p.t >= a - 0.2 && x.t < b);   // entre uma e outra a legenda some (outra cena, selo)
      if (!x || /[.?!…]["”')]*$/.test(p.txt) || x.t - p.f > 0.6 || solta) {
        while (g.length) {
          let k = g.length;
          if (k > max) { const v = []; g.forEach((y, n) => { if (/[,;:]$/.test(y.txt) && n >= 3 && n < g.length - 3) v.push(n + 1); }); k = v.filter((n) => n <= max).pop() || v[0] || (g.length > max * 1.5 ? max : g.length); }
          const z = g.splice(0, k); out.push({ folha: f, ini: z[0].t + f.delta, fim: z[z.length - 1].f + f.delta, palavras: z });
        }
      }
    });
  }
  return out.sort((a, b) => a.ini - b.ini);
}

const lcs = (a, b) => {
  const n = a.length, m = b.length, T = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0)), pares = [];
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = a[i] === b[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  for (let i = 0, j = 0; i < n && j < m;) if (a[i] === b[j]) { pares.push([i, j]); i++; j++; } else if (T[i + 1][j] >= T[i][j + 1]) i++; else j++;
  return pares;
};
// texto corrigido → palavras com tempo. O que não mudou fica no tempo exato; o trocado herda o tempo do que saiu; o acrescentado divide o tempo do vizinho
function retempoTexto(velhas, texto) {
  const novo = String(texto).split(/\s+/).filter(Boolean); if (!novo.length || !velhas.length) return [];
  const pares = lcs(velhas.map((p) => p.txt), novo).concat([[velhas.length, novo.length]]), out = [];
  const cria = (w, t, f, chave) => { const x = prepararPalavras([{ palavra: normalizar(w).replace(/ /g, ""), bruto: w, t, f }])[0]; return { ...x, chave: !x.censura && (x.chave || !!chave) }; };
  let i = 0, j = 0;
  for (const [pi, pj] of pares) {
    const sai = velhas.slice(i, pi), entra = novo.slice(j, pj);
    if (entra.length && sai.length === entra.length) entra.forEach((w, k) => out.push(cria(w, sai[k].t, sai[k].f, sai[k].chave)));
    else if (entra.length) {
      let t0, t1;
      if (sai.length) { t0 = sai[0].t; t1 = sai[sai.length - 1].f; }
      else if (out.length) {   // só acrescentou: a palavra de antes cede parte do tempo dela (até a próxima começar)
        const u = out[out.length - 1], fim = velhas[pi] ? Math.max(u.f, Math.min(velhas[pi].t, u.f + 0.35 * entra.length)) : u.f + 0.12 * entra.length, d = (fim - u.t) / (entra.length + 1);
        u.f = +(u.t + d).toFixed(3); t0 = u.f; t1 = fim;
      } else { const v = velhas[pi], d = (v.f - v.t) / (entra.length + 1); t0 = v.t; t1 = v.t + d * entra.length; velhas = velhas.slice(); velhas[pi] = { ...v, t: +t1.toFixed(3) }; }
      // o tempo é dividido pelo tamanho de cada palavra
      const tot = entra.reduce((s, w) => s + w.length + 1, 0); let t = t0;
      for (const w of entra) { const f = t + ((t1 - t0) * (w.length + 1)) / tot; out.push(cria(w, t, f, sai.some((p) => p.chave) && sai.length === 1 && w.length > 4)); t = f; }
    }
    if (pi < velhas.length) out.push({ ...velhas[pi] });
    i = pi + 1; j = pj + 1;
  }
  return out;
}

// menor pedaço que muda na tela: compara os blocos antes e depois. faixas = onde esta legenda está na timeline.
// Clipe curto (até `inteiro` s) é refeito inteiro, pra não picotar a trilha
function janelasMudadas(velhas, novas, camada, faixas, { inteiro = 8 } = {}) {
  const E = estiloDe(camada), fps = camada.fps || 30, A = gruposLegenda(velhas, E), B = gruposLegenda(novas, E);
  const ch = (g) => JSON.stringify([g.ini.toFixed(3), g.fim.toFixed(3), [...g].map((p) => [p.txt, p.t, p.f, !!p.chave, !!p.censura])]);
  const pares = lcs(A.map(ch), B.map(ch)).concat([[A.length, B.length]]), jan = []; let i = 0, j = 0;
  for (const [pi, pj] of pares) {
    const m = [...A.slice(i, pi), ...B.slice(j, pj)];
    if (m.length) jan.push([Math.min(...m.map((g) => g.ini)), Math.max(...m.map((g) => g.fim))]);
    i = pi + 1; j = pj + 1;
  }
  const out = [];
  for (const [a, b] of jan) for (const [fa, fb] of faixas) {
    let x = Math.max(fa, a), y = Math.min(fb, b); if (y - x < 0.5 / fps) continue;
    if (fb - fa <= inteiro) { x = fa; y = fb; }
    // na grade de quadros do próprio clipe
    const n0 = Math.floor((x - fa) * fps + 1e-3), n1 = Math.min(Math.round((fb - fa) * fps), Math.ceil((y - fa) * fps - 1e-3));
    out.push([fa + n0 / fps, fa + n1 / fps]);
  }
  out.sort((p, q) => p[0] - q[0]);
  const jun = []; for (const w of out) { const u = jun[jun.length - 1]; if (u && w[0] <= u[1] + 1e-4 && faixas.some(([fa, fb]) => u[0] >= fa - 1e-4 && w[1] <= fb + 1e-4)) u[1] = Math.max(u[1], w[1]); else jun.push(w); }
  return jun.map(([a, b]) => ({ ini: +a.toFixed(4), dur: +(b - a).toFixed(4) }));
}

// leva a correção pra uma lista guardada (palavras.json ou transcrição), achando a frase pelo tempo. faz(p) = palavra no formato da lista.
// Devolve a lista nova, ou null se a frase não está lá
function trocaNaLista(lista, velhas, novas, faz) {
  if (!lista.length || !velhas.length) return null;
  const lp = (s) => normalizar(s).replace(/[^a-z0-9]/g, ""), txt = (x) => lp(x.txt != null ? x.txt : x.bruto);
  const perto = (p, de) => { let m = -1; lista.forEach((x, k) => { if (k < de || Math.abs(x.t - p.t) > 0.4) return; const n = Math.abs(x.t - p.t) + (txt(x) === lp(p.txt) ? 0 : 0.3); if (m < 0 || n < m.n) m = { k, n }; }); return m === -1 ? -1 : m.k; };
  const a = perto(velhas[0], 0); if (a < 0) return null;
  const b = perto(velhas[velhas.length - 1], a); if (b < a) return null;
  const tem = new Set(lista.slice(a, b + 1).map(txt)); if (velhas.filter((p) => tem.has(lp(p.txt))).length < velhas.length / 2) return null;
  return [...lista.slice(0, a), ...novas.map((p) => faz(p, lista[a])), ...lista.slice(b + 1)];
}

// a mesma fala partida em camadas diferentes (b-roll → avatar no meio da frase, cada um com sua fonte) vira UMA frase na lista
// junta quando a fala continua (sem ponto final, pausa curta) ou quando as duas mostram as mesmas palavras ao mesmo tempo
function agrupaFrases(frases, { pausa = 0.6 } = {}) {
  const out = [];
  for (const f of frases) {
    const g = out[out.length - 1], u = g && g.partes[g.partes.length - 1], fimU = u && u.palavras[u.palavras.length - 1];
    if (g && u.folha !== f.folha && fimU && ((!/[.?!…]["”')]*$/.test(fimU.txt) && f.ini - u.fim < pausa) || f.ini < u.fim - 0.02)) { g.partes.push(f); g.fim = Math.max(g.fim, f.fim); }
    else out.push({ ini: f.ini, fim: f.fim, partes: [f] });
  }
  return out;
}
// texto corrigido de uma frase que passa por várias camadas: refaz o tempo no conjunto e devolve as palavras de cada camada (no tempo dela)
// a palavra do corte às vezes está nas duas camadas (fim de uma, começo da outra): conta uma vez só. campo = "palavras" (original) ou "novas"
// A mesma palavra perto (até 0,8 s) em outra camada é a mesma; vale o tempo da cópia mais longa (a curtinha é de correção espremida)
function palavrasDoGrupo(partes, campo = "palavras") {
  const out = [], lp = (s) => normalizar(s).replace(/[^a-z0-9]/g, "");
  partes.forEach((pt, i) => (pt[campo] || []).forEach((p) => {
    const T = p.t + pt.folha.delta, ja = out.find((x) => !x.de.has(i) && x.w === lp(p.txt) && Math.abs(x.T - T) < 0.8);
    if (!ja) { out.push({ p, T, w: lp(p.txt), copias: [p], de: new Set([i]) }); return; }
    ja.copias.push(p); ja.de.add(i); if (p.f - p.t > ja.p.f - ja.p.t) { ja.p = p; ja.T = T; }
  }));
  return out.sort((a, b) => a.T - b.T);
}
const repeteNoCorte = (partes) => palavrasDoGrupo(partes).length < partes.reduce((s, pt) => s + pt.palavras.length, 0);
function retempoGrupo(partes, texto) {
  const velhas = palavrasDoGrupo(partes).map(({ p, T }) => ({ ...p, t: T, f: p.f + T - p.t }));
  const span = partes.map((pt) => (pt.palavras.length ? [pt.palavras[0].t + pt.folha.delta, pt.palavras[pt.palavras.length - 1].f + pt.folha.delta] : null));
  const lim = span.map((s) => (s ? s[0] : Infinity)), out = partes.map(() => []);
  for (const p of retempoTexto(velhas, texto)) {
    // vai pra toda camada que mostrava aquele momento; fora de todas, pra de antes
    let alvo = span.map((s, i) => (s && p.t >= s[0] - 1e-3 && p.t < s[1] - 0.02 ? i : -1)).filter((i) => i >= 0);
    if (!alvo.length) { let i = 0; for (let k = 1; k < partes.length; k++) if (p.t >= lim[k] - 1e-3) i = k; alvo = [i]; }
    for (const i of alvo) { const d = partes[i].folha.delta; out[i].push({ ...p, t: +(p.t - d).toFixed(4), f: +(p.f - d).toFixed(4) }); }
  }
  return out;
}

// ---------- texto do roteiro na transcrição (o whisper só dá o tempo) ----------
// velhas = [{w (texto), n (normalizado), t, f}], novo = [palavras do roteiro]. Casa pelo normalizado; o que o roteiro troca herda o tempo;
// trecho só do áudio sai (alucinação/engasgo); trecho só do roteiro com 3+ palavras sai também (foi cortado na edição)
function casaTexto(velhas, novo, norm, { soltaMax = 2 } = {}) {
  const pares = lcs(velhas.map((p) => p.n), novo.map(norm)).concat([[velhas.length, novo.length]]), out = [], soAudio = [], soRoteiro = [];
  let i = 0, j = 0;
  for (const [pi, pj] of pares) {
    const sai = velhas.slice(i, pi), entra = novo.slice(j, pj);
    if (sai.length && !entra.length && sai.length >= 2 && sai[sai.length - 1].f - sai[0].t > 0.3) soAudio.push({ t: sai[0].t, texto: sai.map((p) => p.w).join(" ") });
    if (entra.length && (sai.length || entra.length <= soltaMax)) {
      let t0, t1;
      if (sai.length) { t0 = sai[0].t; t1 = sai[sai.length - 1].f; }
      else {   // acrescentou pouca coisa: cabe no vão até a próxima palavra, ou divide o tempo da anterior
        const u = out[out.length - 1], prox = velhas[pi];
        if (u && prox && prox.t - u.f >= 0.12 * entra.length) { t0 = u.f; t1 = prox.t; }
        else if (u) { const d = (u.f - u.t) / (entra.length + 1); t1 = u.f; u.f = +(u.t + d).toFixed(3); t0 = u.f; }
        else if (prox) { t0 = Math.max(0, prox.t - 0.25 * entra.length); t1 = prox.t; }
        else continue;
      }
      const tot = entra.reduce((s2, w) => s2 + w.length + 1, 0); let t = t0;
      for (const w of entra) { const f = t + ((t1 - t0) * (w.length + 1)) / tot; out.push({ w, t: +t.toFixed(3), f: +f.toFixed(3) }); t = f; }
    } else if (entra.length) soRoteiro.push({ t: out.length ? out[out.length - 1].f : 0, texto: entra.join(" ") });
    if (pi < velhas.length) out.push({ w: novo[pj], t: velhas[pi].t, f: velhas[pi].f });
    i = pi + 1; j = pj + 1;
  }
  return { out, casou: novo.length ? (pares.length - 1) / novo.length : 0, cobre: velhas.length ? (pares.length - 1) / velhas.length : 0, soAudio, soRoteiro };
}
// palavras = transcrição de UM áudio (já no tempo da sequência); rot = {texto (falado), original (do documento)}
// Devolve as palavras no formato da transcrição, com o texto do original quando ele bate com o falado
function alinhaRoteiro(palavras, rot) {
  const norm = (w) => normalizar(w).replace(/[^a-z0-9]/g, "");
  const div = (s) => String(s || "").replace(/\.{2,}/g, ".").replace(/([.!?,;:])(?=[^\s\d])/g, "$1 ").split(/\s+/).filter((w) => norm(w));
  const vel = palavras.map((p) => ({ w: p.bruto || p.palavra, n: norm(p.palavra || p.bruto), t: p.t, f: p.f })).filter((p) => p.n && p.f - p.t > 0.02);   // duração zero = alucinação do whisper ("se inscreva no canal")
  const fala = div(rot.texto); if (!vel.length || !fala.length) return null;
  const r1 = casaTexto(vel, fala, norm);
  let fin = r1.out, usouOriginal = false;
  const orig = div(rot.original);
  if (orig.length) {   // falado → original: "quatorze" volta a ser "14", "Doutor" volta a ser "Dr."
    const r2 = casaTexto(r1.out.map((p) => ({ ...p, n: norm(p.w) })), orig, norm, { soltaMax: 2 });
    if (r2.cobre >= 0.8)   // quase todo o falado está no original (o original pode ter frases que não foram gravadas)
 { fin = r2.out; usouOriginal = true; }
  }
  return { palavras: fin.map((p) => ({ palavra: norm(p.w), bruto: p.w, t: p.t, f: Math.max(p.f, p.t + 0.04), v: 3, rot: 1 })), casou: r1.casou, usouOriginal, soAudio: r1.soAudio, soRoteiro: r1.soRoteiro };
}
module.exports = { casaTexto, alinhaRoteiro, repeteNoCorte, palavrasDoGrupo, agrupaFrases, retempoGrupo, gruposLegenda, lerManifesto, gravaManifesto, lerTimeline, frasesDaTela, retempoTexto, janelasMudadas, trocaNaLista };
