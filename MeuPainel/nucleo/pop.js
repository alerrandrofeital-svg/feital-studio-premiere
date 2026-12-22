// Acabamento com o Feital Pop: lê a fala e sugere animações por cima do vídeo.
//  - "icone": cartões com ícone (preset "cartoes") nas palavras do tema (remédio, dinheiro, próstata, chá…);
//    palavras do mesmo tema perto umas das outras viram cartões do mesmo quadro, cada um entrando na sua palavra.
//  - "cta": seta "Clique no botão abaixo" (preset "cta-seta") quando a fala chama pra ação.
// Números e palavras de impacto ficam com os selos do Revisor (não repete aqui).
const sem = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9$%]/g, "");

// [ícone do Feital Pop, cor do ícone, palavra (sem acento, minúscula)]
const VERDE = "#1fa857", VERMELHO = "#e03131", ROXO = "#8c51ff", AZUL = "#1c7ed6", LARANJA = "#f08c00";
const TEMAS = [
  ["dinheiro", VERDE, /^(dinheiro|reais|caro|caros|preco|precos|pagar|pagou|pagando|gastar|gastou|gasto|gastos|economiza\w*|fortuna)$/],
  ["comprimido", VERMELHO, /^(remedio|remedios|comprimido|comprimidos|pilula|pilulas|capsula|capsulas|farmacia|farmacias|medicamento|medicamentos)$/],
  ["medico", AZUL, /^(medico|medica|medicos|doutor|doutora|urologista|cardiologista|consulta)$/],
  ["coracao", VERMELHO, /^(coracao|infarto|cardiaco|cardiaca)$/],
  ["cerebro", ROXO, /^(cerebro|memoria|esquecimento|esquecendo|demencia|alzheimer|neuronios)$/],
  ["prostata", VERMELHO, /^(prostata|prostatas)$/],
  ["bexiga", AZUL, /^(bexiga|urina|urinar|xixi)$/],
  ["rim", VERMELHO, /^(rim|rins|renal)$/],
  ["joelho", LARANJA, /^(joelho|joelhos|articulacao|articulacoes)$/],
  ["coluna", LARANJA, /^(coluna|lombar)$/],
  ["musculo", LARANJA, /^(musculo|musculos|muscular)$/],
  ["dor", VERMELHO, /^(dor|dores|doi|doem|doendo|dolorido|dolorida)$/],
  ["lua", ROXO, /^(insonia|madrugada|madrugadas)$/],
  ["alerta", LARANJA, /^(cuidado|perigo|perigoso|perigosa|atencao|alerta|risco|riscos)$/],
  ["termometro", VERMELHO, /^(febre|inflamacao|inflamada|inflamado|inchada|inchado|inchaco)$/],
  ["seringa", AZUL, /^(injecao|injecoes|cirurgia|cirurgias)$/],
  ["vaso", VERMELHO, /^(veia|veias|circulacao|sangue|arteria|arterias)$/],
  ["bateria", VERDE, /^(energia|cansaco|cansado|cansada|disposicao|fadiga)$/],
  ["fogo", LARANJA, /^(queimacao|ardencia|ardor)$/],
  ["caneca", VERDE, /^(cha|chas|cafe)$/],
  ["gengibre", VERDE, /^(gengibre)$/],
  ["limao", VERDE, /^(limao|limoes)$/],
  ["alho", VERDE, /^(alho)$/],
  ["folha", VERDE, /^(erva|ervas|folha|folhas|natural|naturais|planta|plantas)$/],
  ["copo", VERDE, /^(suco|sucos)$/],
  ["gota", AZUL, /^(agua|gotas)$/],
  ["panela", VERDE, /^(receita|receitas)$/],
];
function temaDe(palavra) {
  const s = sem(palavra);
  for (const [icone, cor, re] of TEMAS) if (re.test(s)) return { icone, cor };
  return null;
}
// texto do cartão: a palavra falada, em maiúscula, sem pontuação nas pontas
const textoCartao = (p) => String(p.bruto || p.palavra || "").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").toUpperCase();

// Números falados (o roteiro do TTS vem por extenso): "trezentos e cinquenta", "noventa e sete", "dois mil", "14"
const NUM = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15,
  dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100,
  duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600,
  setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900 };
// lê um número a partir de ws[i] (palavras já sem acento). Devolve { n, fim } (fim = primeira palavra depois do número) ou null
function lerNumero(ws, i) {
  let total = 0, atual = 0, j = i, achou = false;
  if (/^\d+([.,]\d+)?$/.test(ws[j] || "")) return { n: parseFloat(ws[j].replace(",", ".")), fim: j + 1 };
  if (/^\d+%$/.test(ws[j] || "")) return { n: parseFloat(ws[j]), fim: j + 1, pct: true };
  while (j < ws.length) {
    const w = ws[j];
    if (w in NUM) { atual += NUM[w]; achou = true; j++; continue; }
    if (w === "mil") { total += (atual || 1) * 1000; atual = 0; achou = true; j++; continue; }
    if (w === "e" && achou && (ws[j + 1] in NUM)) { j++; continue; }
    break;
  }
  return achou ? { n: total + atual, fim: j } : null;
}
const UNIDADE = { dias: " dias", semanas: " semanas", meses: " meses", minutos: " minutos", horas: " horas", anos: " anos", vezes: " vezes" };
// "noventa por cento", "trezentos reais", "de trezentos e cinquenta reais por noventa e sete", "sete dias"
function numerosDaFala(P, lead) {
  const ws = P.map((p) => sem(p.palavra || p.bruto)), out = [];
  for (let i = 0; i < ws.length; i++) {
    if (i > 0 && lerNumero(ws, i - 1) && lerNumero(ws, i - 1).fim > i) continue;   // meio de um número que já foi lido
    const a = lerNumero(ws, i); if (!a || a.n < 2) continue;
    let d = null, rot = "";
    const depois = ws[a.fim], depois2 = ws[a.fim + 1];
    if (a.pct || (depois === "por" && depois2 === "cento")) { d = { antes: "", depois: "%", de: 0, ate: a.n }; rot = a.n + "%"; }
    else if (depois === "reais" || depois === "real") {
      const b = ws[a.fim + 1] === "por" ? lerNumero(ws, a.fim + 2) : null;
      if (b && b.n < a.n) { d = { cima: "De R$ " + a.n + " por", antes: "R$ ", depois: "", de: a.n, ate: b.n, fundo: "caixa", corCaixa: "#ffffff", corTexto: "#111111", corNumero: "#0e8a44", escuro: 0 }; rot = "R$ " + a.n + " → R$ " + b.n; }
      else { d = { antes: "R$ ", depois: "", de: 0, ate: a.n }; rot = "R$ " + a.n; }
    } else if (UNIDADE[depois]) { d = { antes: "", depois: UNIDADE[depois], de: 1, ate: a.n }; rot = a.n + UNIDADE[depois]; }
    if (!d) continue;
    const t = Math.max(0, P[i].t - lead);
    out.push({ id: "num-" + i, tipo: "numero", t: +t.toFixed(3), dur: 3.5, modelo: "numero-conta", palavras: [i],
      dados: { cima: "", baixo: "", casas: 0, entra: lead, para: lead + 1.2, duracao: 3.5, ...d }, rotulo: "🔢 " + rot });
    i = a.fim;
  }
  return out;
}

// Enumerações: "a vontade de urinar, o gotejamento, as noites mal dormidas" ou "ferva a água, coloque o gengibre, espere".
// Pedaços curtos separados por vírgula (3 a 7, cada um com até 6 palavras, em até 14 s) viram a lista que marca;
// cada item entra quando começa a ser falado.
const SINTOMA = /^(dor|dores|ardencia|ardor|queimacao|inchaco|inchada|inchado|gotejamento|urinar|urina|xixi|jato|insonia|cansaco|fadiga|formigamento|vontade|noites|madrugada|febre|incha\w*|travad\w*|fraco|fraca)$/;
const PREPARO = /^(ferva|coloque|misture|adicione|espere|deixe|coe|bata|corte|amasse|tome|beba|aqueca|desligue|junte|pique|rale)$/;
function listasDaFala(P, lead) {
  const pedacos = []; let atual = [];
  P.forEach((p, i) => {
    atual.push(i);
    const b = String(p.bruto || p.palavra || "");
    if (/[,.;:!?]$/.test(b)) { pedacos.push({ idx: atual, fecha: b.slice(-1) }); atual = []; }
  });
  if (atual.length) pedacos.push({ idx: atual, fecha: "." });
  const limpa = (idx) => idx.map((i) => String(P[i].bruto || P[i].palavra)).join(" ").replace(/[,.;:!?]+$/, "").replace(/^(e|ou)\s+/i, "").replace(/^(a|o|as|os|um|uma|do|da|dos|das|de)\s+/i, "").trim().replace(/^./, (c) => c.toUpperCase());
  const out = [];
  for (let k = 0; k < pedacos.length; k++) {
    const run = [];
    for (let j = k; j < pedacos.length && run.length < 7; j++) {
      const pc = pedacos[j];
      if (pc.idx.length > 8 || (pc.idx.length > 6 && pc.fecha === ",")) break;   // o último pedaço pode ser um pouco maior
      run.push(pc);
      if (pc.fecha !== ",") break;
    }
    if (run.length < 3 || P[run[run.length - 1].idx[0]].t - P[run[0].idx[0]].t > 14) continue;
    const palavras = run.flatMap((r) => r.idx.map((i) => sem(P[i].palavra || P[i].bruto)));
    const preparo = run.filter((r) => PREPARO.test(sem(P[r.idx[0]].palavra || P[r.idx[0]].bruto))).length >= 2;
    const sintomas = palavras.filter((w) => SINTOMA.test(w)).length >= 2;
    if (!preparo && !sintomas) continue;   // enumeração qualquer ("ontem, hoje, amanhã") não vira lista
    const t = Math.max(0, P[run[0].idx[0]].t - lead), ult = P[run[run.length - 1].idx[0]].t - t;
    const dur = +Math.min(9, Math.max(3.5, ult + 2.2)).toFixed(2);
    const itens = run.map((r) => ({ texto: limpa(r.idx).slice(0, 60), marca: preparo ? "numero" : "certo", entra: +(P[r.idx[0]].t - t).toFixed(3) }));
    out.push({ id: "lista-" + run[0].idx[0], tipo: "lista", t: +t.toFixed(3), dur, modelo: "lista-marcando", palavras: run.map((r) => r.idx[0]),
      dados: { titulo: preparo ? "MODO DE PREPARO" : "SINTOMAS", itens, duracao: dur }, rotulo: "📋 " + itens.map((x) => x.texto).join(" · ") });
    k += run.length - 1;
  }
  return out;
}

// Chamada pra ação: "clique no botão abaixo", "toque no link", "assista agora", "garanta o seu"
const CTA = /\b(clique|clica|toque|toca|aperte|aperta)\b.{0,30}\b(botao|link|abaixo|aqui|tela)\b|\b(botao|link) (abaixo|aqui embaixo)\b|\bassist[ae] (agora|o video)\b|\bgaranta\b/;

// palavras = [{palavra, t, f}] no tempo da sequência. Devolve [{id, tipo, t, dur, modelo, dados, rotulo, palavras}]
// t = quando o MOV começa na timeline; "lead" = quanto antes da palavra a animação começa a entrar.
function sugerirPops(palavras, { gap = 8, lead = 0.25, janela = 4, maxCartoes = 3, ocupado = [], repete = 45, icones = null } = {}) {   // icones = os que o Feital Pop tem (null = todos)
  const P = (palavras || []).filter((p) => p && isFinite(p.t)), out = [];
  if (!P.length) return out;
  const livre = (a, b) => !ocupado.some(([x, y]) => a < y && b > x) && !out.some((o) => a < o.t + o.dur + gap && b + gap > o.t);
  // 1) CTA: a primeira chamada da segunda metade (ou a última de todas, se só tiver no começo)
  const fim = P[P.length - 1].f || P[P.length - 1].t;
  for (let i = 0; i < P.length; i++) {
    if (!/^(clique|clica|toque|toca|aperte|aperta|botao|link|assista|assiste|garanta)$/.test(sem(P[i].palavra || P[i].bruto))) continue;
    if (!CTA.test(P.slice(i, i + 8).map((p) => sem(p.palavra || p.bruto)).join(" "))) continue;
    if (P[i].t < fim * 0.5 && i < P.length - 1) continue;
    const t = Math.max(0, P[i].t - lead);
    if (ocupado.some(([x, y]) => t < y && t + 4 > x)) break;   // já tem selo/animação ali
    out.push({ id: "cta-" + i, tipo: "cta", t: +t.toFixed(3), dur: 4, modelo: "cta-seta", palavras: [i],
      dados: { texto: "Clique no botão abaixo", destaque: "botão abaixo", entra: lead, entraSeta: lead + 0.4, duracao: 4 },
      rotulo: "👉 Clique no botão abaixo" });
    break;
  }
  // 2) listas (sintomas, modo de preparo) e números (porcentagem, preço, dias): vêm antes dos ícones
  for (const x of listasDaFala(P, lead)) if (livre(x.t, x.t + x.dur)) out.push(x);
  for (const x of numerosDaFala(P, lead)) if (livre(x.t, x.t + x.dur)) out.push(x);
  // 3) ícones: palavras do tema; as que caem juntas (até "janela" s) viram um quadro com até maxCartoes cartões
  const hits = [];
  P.forEach((p, i) => {
    const tm = temaDe(p.palavra || p.bruto); if (!tm || (icones && !icones.includes(tm.icone))) return;
    const h = { i, t: p.t, ...tm, texto: textoCartao(p) }, u = hits[hits.length - 1];
    if (u && u.icone === h.icone && h.t - u.t < 1.2) hits[hits.length - 1] = h;   // "gastou dinheiro": fica a segunda (quase sempre o substantivo)
    else hits.push(h);
  });
  // o mesmo ícone só volta depois de "repete" s (senão a próstata aparece a cada frase)
  const visto = {};
  hits.splice(0, hits.length, ...hits.filter((h) => { if (visto[h.icone] != null && h.t - visto[h.icone] < repete) return false; visto[h.icone] = h.t; return true; }));
  for (let k = 0; k < hits.length; k++) {
    const g = [hits[k]];
    for (let j = k + 1; j < hits.length && hits[j].t - hits[k].t <= janela && g.length < maxCartoes; j++) {
      const u = g[g.length - 1];
      if (hits[j].t - u.t >= 0.6 && !g.some((x) => x.icone === hits[j].icone)) g.push(hits[j]);
    }
    const t = Math.max(0, g[0].t - lead), ultimo = g[g.length - 1].t - t;
    const dur = +Math.min(6, Math.max(2.8, ultimo + 2.2)).toFixed(2);
    if (!livre(t, t + dur)) continue;
    out.push({ id: "ico-" + g[0].i, tipo: "icone", t: +t.toFixed(3), dur, modelo: "cartoes", palavras: g.map((x) => x.i),
      dados: { titulo: "", ligacao: "nada", duracao: dur, posY: 30,
        cartoes: g.map((x) => ({ texto: x.texto.slice(0, 40), icone: x.icone, cor: x.cor, entra: +(x.t - t).toFixed(3) })) },
      rotulo: "🃏 " + g.map((x) => x.texto).join(" + ") });
    k = hits.findIndex((h) => h.t > t + dur + gap) - 1;
    if (k < -1) break;
  }
  // nenhuma animação passa do fim da fala (+0,5 s): o CTA de 4 s deixava 2,5 s de tela preta no fim do vídeo
  const fimFala = (P[P.length - 1].f || P[P.length - 1].t) + 0.5;
  for (const o of out) if (o.t + o.dur > fimFala) {
    o.dur = +Math.max(1.5, fimFala - o.t).toFixed(2);
    if (o.dados && "duracao" in o.dados) o.dados.duracao = o.dur;
  }
  return out.sort((a, b) => a.t - b.t);
}

module.exports = { sugerirPops, temaDe, lerNumero, TEMAS_POP: TEMAS };
