// nucleo/corte.js — corte de silêncio e de takes repetidos

// Frases: quebra na pontuação ou quando tem uma pausa de verdade (>= 0,6 s) entre duas palavras
function frasesDe(palavras, silencios = []) {
  const pausas = silencios.filter(([a, b]) => b - a >= 0.6).map(([a, b]) => (a + b) / 2);
  const fr = []; let g = [];
  palavras.forEach((p, i) => {
    g.push(p); const prox = palavras[i + 1];
    const temPausa = prox && pausas.some((m) => m > p.t && m < prox.t);
    if (!prox || /[.!?…]$/.test(p.bruto) || temPausa || prox.t - p.f > 1.0) { fr.push(g); g = []; }
  });
  return fr;
}
function repeteTake(a, b) {
  // a = frase anterior, b = a seguinte: "a" é um take descartado se "b" recomeça a mesma fala
  const A = a.map((p) => (typeof p === "string" ? p : p.palavra)), B = b.map((p) => (typeof p === "string" ? p : p.palavra));
  if (!A.length || !B.length) return false;
  const k = Math.min(3, A.length, B.length);
  const comecoIgual = k >= 2 && A.slice(0, k).join(" ") === B.slice(0, k).join(" ");
  const sb = new Set(B), comuns = A.filter((w) => sb.has(w)).length;
  const fragmento = A.length <= 5 && A.every((w, i) => B[i] === w);           // começou, errou e recomeçou
  return fragmento || (comecoIgual && comuns / A.length >= 0.5) || (A.length >= 4 && comuns / A.length >= 0.8);
}
// tira de cada intervalo os pedaços de "corta"
function subtrair(iv, corta) {
  let r = iv.map((x) => x.slice());
  for (const [a, b] of corta) {
    const n = [];
    for (const [x, y] of r) {
      if (b <= x || a >= y) { n.push([x, y]); continue; }
      if (a > x) n.push([x, a]);
      if (b < y) n.push([b, y]);
    }
    r = n;
  }
  return r.filter(([x, y]) => y - x > 0.05);
}
function planoDeCorte(palavras, clipes, { silencios = [], blocos = null, limiar = 0.45, folga = 0.12, takes = true, desligados = [], marcas = [] } = {}) {
  const tiradas = [];
  if (blocos && blocos.length) blocos.forEach((f, i) => {
    const prox = blocos[i + 1], prox2 = blocos[i + 2];
    const viaProx = prox && repeteTake(f.palavras, prox.palavras), viaProx2 = !viaProx && prox2 && f.palavras.length <= 6 && repeteTake(f.palavras, prox2.palavras);
    if (!takes || !(viaProx || viaProx2)) return;
    const id = f.ini.toFixed(2);
    if (!desligados.includes(id)) tiradas.push({ id, t: f.ini, f: (viaProx ? prox : blocos[i + 1]).ini, texto: f.texto });
  });
  const frases = blocos && blocos.length ? [] : frasesDe(palavras, silencios);
  frases.forEach((f, i) => {
    const prox = frases[i + 1], prox2 = frases[i + 2];
    const viaProx = prox && repeteTake(f, prox), viaProx2 = !viaProx && prox2 && f.length <= 6 && repeteTake(f, prox2);
    if (!takes || !(viaProx || viaProx2)) return;
    const id = f[0].t.toFixed(2);
    if (desligados.includes(id)) return;
    // tira do começo do take errado até o começo da frase seguinte (o whisper erra o fim das palavras)
    const ate = prox ? prox[0].t : f[f.length - 1].f;
    tiradas.push({ id, t: f[0].t, f: ate, texto: f.map((p) => p.bruto).join(" ") });
  });
  // o que fica: cada clipe inteiro, menos as pausas longas (deixando um respiro) e menos os takes tirados
  const corta = silencios.filter(([a, b]) => b - a >= limiar).map(([a, b]) => [a + folga, b - folga]).filter(([a, b]) => b > a);
  for (const t of tiradas) corta.push([t.t - 0.05, t.f - 0.05]);
  for (const m of marcas) corta.push([m.t - 0.06, m.f + 0.1]);   // "hook 1", "hook 2", "corpo" falados
  corta.sort((x, y) => x[0] - y[0]);
  const manter = [];
  clipes.forEach((c, idx) => {
    for (const [x, y] of subtrair([[c.inicio, c.fim]], corta).filter(([x, y]) => y - x >= 0.2)) manter.push({ clipe: idx, ini: +(c.entrada + (x - c.inicio)).toFixed(3), fim: +(c.entrada + (y - c.inicio)).toFixed(3), t: x });
  });
  manter.sort((a, b) => a.t - b.t);
  const durAntes = clipes.reduce((s, c) => s + (c.fim - c.inicio), 0);
  const durDepois = manter.reduce((s, m) => s + (m.fim - m.ini), 0);
  const pausas = corta.length - tiradas.length;
  return { manter, tiradas, durAntes, durDepois, pausas };
}
// Agrupa clipes da linha do tempo em blocos (um por criativo): espaço >= minEspaco separa os blocos
function blocosDeClipes(clipes, minEspaco = 1.0) {
  const ord = clipes.map((c, i) => ({ ...c, i })).sort((a, b) => a.inicio - b.inicio), out = [];
  for (const c of ord) {
    const u = out[out.length - 1];
    if (u && c.inicio - u.fim < minEspaco) { u.fim = Math.max(u.fim, c.fim); u.clipes.push(c.i); }
    else out.push({ ini: c.inicio, fim: c.fim, clipes: [c.i] });
  }
  return out;
}
// Onde cada pedaço do corte vai: cada criativo continua no lugar onde começava (ou logo depois do anterior,
// com pelo menos "espaco" s de folga). Devolve os pedaços com t (início na sequência nova).
function posicionarPedacos(manter, clipes, { espaco = 2.0, fps = 30 } = {}) {
  const q = (x) => Math.round(x * fps) / fps, blocos = blocosDeClipes(clipes);
  const doBloco = (ci) => blocos.findIndex((b) => b.clipes.includes(ci));
  let cursor = 0, blocoAtual = -1;
  return manter.map((m) => {
    const b = doBloco(m.clipe);
    if (b !== blocoAtual) { cursor = blocoAtual < 0 ? q(blocos[b].ini) : q(Math.max(blocos[b].ini, cursor + espaco)); blocoAtual = b; }
    const t = cursor; cursor = q(cursor + (m.fim - m.ini));
    return { ...m, t, t0: m.t };
  });
}

// Criativos "hook + corpo": na timeline vem H1 ··· H2 ··· CORPO, de novo pra cada criativo.
// Bloco curto (< hookMax s) é hook; os hooks antes de um corpo são daquele corpo.
// Devolve [{hooks:[índices], corpo: índice | null}] (corpo null = hooks sobrando no fim, sem corpo depois).
function criativosHookCorpo(pecas, { hookMax = 20 } = {}) {
  const out = []; let hooks = [];
  pecas.forEach((p, i) => {
    if (p.fim - p.ini < hookMax) hooks.push(i);
    else { out.push({ hooks, corpo: i }); hooks = []; }
  });
  if (hooks.length) out.push({ hooks, corpo: null });
  return out;
}
// Código do criativo no nome do arquivo: "01 - C25 (2) - H1 - ... .mp3" → "C25"; "C107V2_DEZ..." → "C107V2"
function codigoDoNome(nome) {
  const m = /(?:^|[^A-Za-z0-9])(C\d+(?:V\d+)?)(?![0-9])/i.exec(String(nome || ""));
  return m ? m[1].toUpperCase() : "";
}

module.exports = { frasesDe, repeteTake, subtrair, planoDeCorte, blocosDeClipes, posicionarPedacos, criativosHookCorpo, codigoDoNome };
