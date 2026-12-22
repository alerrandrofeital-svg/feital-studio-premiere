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

// Chamada pra ação: "clique no botão abaixo", "toque no link", "assista agora", "garanta o seu"
const CTA = /\b(clique|clica|toque|toca|aperte|aperta)\b.{0,30}\b(botao|link|abaixo|aqui|tela)\b|\b(botao|link) (abaixo|aqui embaixo)\b|\bassist[ae] (agora|o video)\b|\bgaranta\b/;

// palavras = [{palavra, t, f}] no tempo da sequência. Devolve [{id, tipo, t, dur, modelo, dados, rotulo, palavras}]
// t = quando o MOV começa na timeline; "lead" = quanto antes da palavra a animação começa a entrar.
function sugerirPops(palavras, { gap = 8, lead = 0.25, janela = 4, maxCartoes = 3, ocupado = [], repete = 45 } = {}) {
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
  // 2) ícones: palavras do tema; as que caem juntas (até "janela" s) viram um quadro com até maxCartoes cartões
  const hits = [];
  P.forEach((p, i) => {
    const tm = temaDe(p.palavra || p.bruto); if (!tm) return;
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
  return out.sort((a, b) => a.t - b.t);
}

module.exports = { sugerirPops, temaDe, TEMAS_POP: TEMAS };
