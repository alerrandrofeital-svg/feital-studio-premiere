// nucleo/avatar.js — trechos do avatar: regras e % aprendido

// Frases em que o avatar aparece: quando a pessoa fala de si, fala com quem assiste ou chama pra ação.
// Escolhe pelo contexto (não por número fixo), até "cobertura" do tempo de fala de cada criativo.
const AV_SI = ["eu", "me", "mim", "meu", "minha", "meus", "minhas", "comigo"];
const AV_VOCE = ["voce", "voces", "te", "ti", "contigo", "seu", "sua", "seus", "suas", "olha", "escuta", "imagina", "repara", "sabia"];
const AV_VOCE_FR = ["presta atencao", "deixa eu", "vou te", "quero te", "vem comigo", "fica ate o final", "se voce", "pra voce"];
const AV_CTA = ["clique", "clica", "toque", "toca", "link", "garanta", "garante", "aproveite", "aproveita", "compre", "botao", "saiba mais", "agora mesmo", "peca o seu", "pede o seu", "garantir"];
function trechosAvatar(palavras, { secoes = [], blocos = [], cobertura = 0.45 } = {}) {
  const inicios = secoes.map((s) => s.t).sort((a, b) => a - b);
  const secaoEm = (t) => { let s = secoes.length ? "corpo" : ""; for (const x of [...secoes].sort((a, b) => a.t - b.t)) if (x.t <= t + 0.01) s = x.secao; return s; };
  const blocoEm = (t) => { const i = blocos.findIndex((b) => t >= b.ini - 0.05 && t < b.fim + 0.05); return i < 0 ? 0 : i; };
  // frases, quebrando também onde começa uma seção
  const frases = [];
  // frases curtas: quebra no ponto, na vírgula (se já tem 1,5 s), em pausa > 0,5 s ou a cada ~7 s
  const curtas = []; let gg = [];
  palavras.forEach((p, i) => {
    gg.push(p); const prox = palavras[i + 1], dur = p.f - gg[0].t;
    if (!prox || /[.!?…]$/.test(p.bruto) || (/[,;:]$/.test(p.bruto) && dur >= 1.5) || prox.t - p.f > 0.5 || dur >= 7) { curtas.push(gg); gg = []; }
  });
  for (const f of curtas) {
    let g = [];
    for (const p of f) { if (g.length && inicios.some((t) => t > g[g.length - 1].t && t <= p.t + 0.01)) { frases.push(g); g = []; } g.push(p); }
    if (g.length) frases.push(g);
  }
  const lista = frases.map((f) => {
    const ws = f.map((p) => p.palavra), txt = " " + ws.join(" ") + " ";
    const si = ws.filter((w) => AV_SI.includes(w)).length;
    const voce = ws.filter((w) => AV_VOCE.includes(w)).length + AV_VOCE_FR.filter((x) => txt.includes(" " + x + " ")).length;
    const cta = AV_CTA.filter((x) => txt.includes(" " + x + " ")).length;
    const motivo = cta ? "chamada" : voce ? "fala com você" : si ? "fala de si" : "";
    return { ini: f[0].t, fim: f[f.length - 1].f, texto: f.map((p) => p.bruto).join(" ").replace(/\s+/g, " ").trim(), secao: secaoEm(f[0].t), bloco: blocoEm(f[0].t),
      pontos: si + voce * 2 + cta * 3, motivo, marcado: false };
  });
  // por criativo: as frases com mais pontos até a cobertura (o melhor trecho entra mesmo passando)
  const nb = Math.max(1, ...lista.map((x) => x.bloco + 1));
  for (let b = 0; b < nb; b++) {
    const fr = lista.filter((x) => x.bloco === b), total = fr.reduce((s, x) => s + x.fim - x.ini, 0);
    let usado = 0;
    for (const x of fr.filter((x) => x.pontos > 0).sort((a, c) => c.pontos - a.pontos || a.ini - c.ini)) {
      const d = x.fim - x.ini;
      if (usado > 0 && usado + d > total * cobertura) continue;
      x.marcado = true; usado += d;
    }
  }
  return lista;
}
// Junta frases marcadas vizinhas num trecho só (com uma folguinha) — é o que vira avatar.
function segmentosAvatar(lista, { respiro = 0.12, sobra = 0.6, blocos = [] } = {}) {
  // frases marcadas em seguida = um trecho só, com os respiros dentro (nada de pausa sem cor no meio)
  const segs = [];
  lista.forEach((x, i) => {
    if (!x.marcado) return;
    const u = segs[segs.length - 1], ant = lista[i - 1];
    if (u && ant && ant.marcado && ant.bloco === x.bloco && ant.secao === x.secao) { if (x.mao) u.mao = true; u.fim = x.fim; u.b = i; u.texto += " " + x.texto; return; }
    segs.push({ ini: x.ini, fim: x.fim, texto: x.texto, secao: x.secao, bloco: x.bloco, a: i, b: i, ...(x.mao ? { mao: true } : {}) });
  });
  // pontas: a pausa depois da última palavra fica com o avatar (o whisper encurta o fim das palavras), até quase a próxima frase
  return segs.map(({ a, b, ...s }) => {
    const ant = lista[a - 1], prox = lista[b + 1], bl = blocos[s.bloco], vz = (x) => x && x.bloco === s.bloco;
    let ini = s.ini - respiro, fim = s.fim + sobra;
    if (vz(ant)) ini = Math.max(ini, s.ini - Math.max(0, s.ini - ant.fim) / 2);
    if (vz(prox)) fim = Math.min(fim, prox.ini - Math.min(respiro, Math.max(0, prox.ini - s.fim) / 2));
    if (bl) { if (!vz(ant) && ini - bl.ini < 0.5) ini = bl.ini; if (!vz(prox) && bl.fim - fim < 0.5) fim = bl.fim; ini = Math.max(ini, bl.ini); fim = Math.min(fim, bl.fim); }
    return { ...s, ini: +Math.max(0, ini).toFixed(3), fim: +Math.max(fim, s.ini).toFixed(3) };
  });
}
// nada de avatar ou b-roll piscando: nos 289 criativos de estudo só 6% dos trechos de avatar e 2% dos b-rolls entre dois avatares têm menos de 2 s.
// Espaço curto entre dois trechos vira avatar; se tem virada do Dream Face ali, o b-roll cresce. Trecho curto sai (menos o que você marcou à mão).
function semLascas(segs, fora = [], { min = 2 } = {}) {
  const dur = (s) => s.fim - s.ini, preso = (a, b) => fora.some(([x, y]) => Math.min(b, y) - Math.max(a, x) > 0.02);
  let l = segs.map((s) => ({ ...s })).sort((a, b) => a.ini - b.ini);
  for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i], vao = b.ini - a.fim;
    if (a.bloco !== b.bloco || a.secao !== b.secao || vao <= 0.02 || vao >= min) continue;
    if (!preso(a.fim, b.ini)) { l.splice(i - 1, 2, { ...a, fim: b.fim, texto: [a.texto, b.texto].filter(Boolean).join(" "), ...(a.mao || b.mao ? { mao: true } : {}) }); i--; continue; }
    const curto = dur(a) <= dur(b) ? a : b;
    if (dur(curto) < min && !curto.mao) { l = l.filter((x) => x !== curto); i = Math.max(0, i - 2); continue; }
    const falta = min - vao, maior = curto === a ? b : a, tira = Math.min(falta, Math.max(0, dur(maior) - min)); if (maior === a) a.fim = +(a.fim - tira).toFixed(3); else b.ini = +(b.ini + tira).toFixed(3);
  }
  const fica = l.filter((s) => s.mao || dur(s) >= min - 0.001);
  return fica.length || !l.length ? fica : [l.reduce((m, s) => (dur(s) > dur(m) ? s : m))];
}
// a lista mostra o que vai valer: frase que ficou sem nenhum pedaço de avatar sai da marcação
function desmarcaSobras(lista, segs) {
  for (const x of lista) if (x.marcado && !x.mao && !segs.some((s) => Math.min(s.fim, x.fim) - Math.max(s.ini, x.ini) > 0.3)) { x.marcado = false; x.curta = true; }
  return lista;
}
// pausa no meio da frase ("Isso... não... é idade") não é fim de frase: junta os pedaços até a pontuação.
// Roda DEPOIS da nota da IA (ela aprendeu com os pedaços curtos); a nota da frase é a média dos pedaços pelo tempo.
function juntarPedacos(lista, { pausa = 1.5, maximo = 12 } = {}) {
  const out = [];
  for (const x of lista) {
    const u = out[out.length - 1];
    if (u && u.bloco === x.bloco && u.secao === x.secao && !/[.!?…,;:]["”')]*$/.test(u.texto) && x.ini - u.fim < pausa && x.fim - u.ini <= maximo) {
      const du = u.peso, dx = x.fim - x.ini;
      if (u.ia != null && x.ia != null) u.ia = (u.ia * du + x.ia * dx) / Math.max(0.001, du + dx);
      u.peso = du + dx; u.fim = x.fim; u.texto += " " + x.texto; u.pontos += x.pontos; u.marcado = u.marcado || x.marcado;
      if (x.motivo === "chamada" || !u.motivo) u.motivo = x.motivo || u.motivo;
    } else out.push({ ...x, peso: x.fim - x.ini });
  }
  return out.map(({ peso, ...x }) => x);
}
// leva trechos da sequência original pra sequência cortada (pedaços com t0 = lugar antigo, t = lugar novo)
function levarTrechos(trechos, pedacos, junta = 0.07) {
  const out = [];
  for (const s of trechos) {
    const meus = [];
    for (const p of pedacos) {
      const d = p.fim - p.ini, a = Math.max(s.ini, p.t0), b = Math.min(s.fim, p.t0 + d); if (b - a < 0.02) continue;
      const x = p.t + a - p.t0, y = p.t + b - p.t0, u = meus[meus.length - 1];
      if (u && x - u.fim <= junta) u.fim = y; else meus.push({ ini: x, fim: y });
    }
    out.push(...meus);
  }
  return out.filter((x) => x.fim - x.ini > 0.1).map((x) => ({ ini: +x.ini.toFixed(3), fim: +x.fim.toFixed(3) }));
}
// Junta os clipes rosa colados (só emendas do corte entre eles) em blocos: [{ini, fim, clipes:[i...]}]
function blocosRosa(clipes, juntarAte = 0.15) {
  const ord = clipes.map((c, i) => ({ ...c, i })).sort((a, b) => a.inicio - b.inicio), out = [];
  for (const c of ord) {
    const u = out[out.length - 1];
    if (u && c.inicio - u.fim <= juntarAte) { u.fim = Math.max(u.fim, c.fim); u.clipes.push(c.i); }
    else out.push({ ini: c.inicio, fim: c.fim, clipes: [c.i] });
  }
  return out;
}
// Recorta os trechos de b-roll pra caberem só nos intervalos permitidos ([[ini, fim], ...]).
// Cada trecho fica com o maior pedaço permitido; some se sobrar menos que minDur.
function limitarTrechos(trechos, permitidos, minDur = 1.0) {
  const iv = [...permitidos].sort((a, b) => a[0] - b[0]), juntos = [];
  for (const [a, b] of iv) { const u = juntos[juntos.length - 1]; if (u && a - u[1] <= 0.06) u[1] = Math.max(u[1], b); else juntos.push([a, b]); }
  const out = [];
  for (const t of trechos) {
    let melhor = null;
    for (const [a, b] of juntos) { const x = Math.max(a, t.ini), y = Math.min(b, t.fim); if (y - x > 0 && (!melhor || y - x > melhor[1] - melhor[0])) melhor = [x, y]; }
    if (melhor && melhor[1] - melhor[0] >= minDur) out.push({ ...t, ini: +melhor[0].toFixed(3), fim: +melhor[1].toFixed(3), dur: +(melhor[1] - melhor[0]).toFixed(3), cortado: melhor[0] > t.ini + 0.01 || melhor[1] < t.fim - 0.01 });
  }
  return out;
}
// "% avatar" aprendido com os seus criativos (avatar-aprende/treinar.py): regressão logística sobre
// o texto da frase (vetor multilíngue), as vizinhas e a posição no criativo. E = vetores das frases, na ordem de `lista`.
function probAvatar(lista, E, blocos, M) {
  const MOT = M.motivos, dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  const porBloco = {}; lista.forEach((x, i) => (porBloco[x.bloco] = porBloco[x.bloco] || []).push(i));
  const out = new Array(lista.length).fill(null);
  for (const [b, ids] of Object.entries(porBloco)) {
    const B = blocos[+b] || { ini: lista[ids[0]].ini, fim: lista[ids[ids.length - 1]].fim }, n = ids.length;
    ids.forEach((i, k) => {
      const x = lista[i], d = Math.max(0.01, x.fim - x.ini);
      const num = [(x.ini - B.ini) / Math.max(1, B.fim - B.ini), Math.min(x.ini - B.ini, 60) / 60, Math.min(B.fim - x.fim, 60) / 60, Math.min(d, 10) / 10,
        k === 0 ? 1 : 0, k === n - 1 ? 1 : 0, k <= 1 ? 1 : 0, Math.min(x.pontos || 0, 6) / 6, ...MOT.map((m) => (x.motivo === m ? 1 : 0))];
      let z = M.vies;
      num.forEach((v, j) => { z += ((v - M.media[j]) / (M.escala[j] || 1)) * M.pesos_num[j]; });
      z += dot(E[i], M.pesos_txt);
      const a = k > 0 ? E[ids[k - 1]] : null, c = k < n - 1 ? E[ids[k + 1]] : null;
      if (a || c) { const v = E[i].map((_, j) => ((a ? a[j] : 0) + (c ? c[j] : 0)) / 2); z += dot(v, M.pesos_viz); }
      out[i] = 1 / (1 + Math.exp(-z));
    });
  }
  return out;
}

// marca as frases pela nota da IA: só as que passam de 50%, das mais certas pras menos, até a cobertura pedida por criativo
// (nos 380 criativos de estudo: regras F1 0,41 · IA 0,50–0,52). Sem nota da IA a marcação das regras fica como está.
function marcarPelaIA(lista, cobertura = 0.45, minimo = 0.5) {
  if (!lista.length || lista.some((x) => x.ia == null)) return false;
  for (const b of new Set(lista.map((x) => x.bloco))) {
    const fr = lista.filter((x) => x.bloco === b), total = fr.reduce((s, x) => s + x.fim - x.ini, 0); let usado = 0;
    for (const x of fr) x.marcado = false;
    const suja = (x) => (x.limpo == null ? 0 : 0.15 * (1 - Math.min(1, x.limpo / Math.max(0.01, x.fim - x.ini))));   // virada do Dream Face no meio: prefere a frase limpa
    const nota = (x) => x.ia + (x.motivo === "chamada" ? 0.3 : 0) - suja(x);   // chamada pra ação é lugar de avatar: empurrão na nota
    const ordem = [...fr].sort((a, c) => nota(c) - nota(a) || a.ini - c.ini);
    for (const x of ordem) {
      if (x.limpo != null && x.limpo < Math.min(1.2, x.fim - x.ini - 0.02)) continue;   // sem pedaço limpo que preste: fica pro b-roll
      if (nota(x) < minimo && usado > 0) break;   // criativo sem nenhuma frase acima de 50%: fica só a melhor
      const d = x.fim - x.ini; if (usado > 0 && usado + d > total * cobertura) continue;
      x.marcado = true; usado += d;
    }
    // frase curtinha sozinha entre duas de avatar: entra junto, pra não picar o trecho
    fr.forEach((x, i) => { if (!x.marcado && x.fim - x.ini < 1.2 && fr[i - 1] && fr[i + 1] && fr[i - 1].marcado && fr[i + 1].marcado) x.marcado = true; });
  }
  return true;
}
// quanto da tela é avatar, por criativo: [{bloco, total, avatar, parte}]
function parteAvatar(lista, segs, blocos = []) {
  return [...new Set(lista.map((x) => x.bloco))].map((b) => {
    const fr = lista.filter((x) => x.bloco === b), B = blocos[b] || { ini: fr[0].ini, fim: fr[fr.length - 1].fim };
    const total = Math.max(0.01, B.fim - B.ini), avatar = segs.filter((s) => s.bloco === b).reduce((a, s) => a + s.fim - s.ini, 0);
    return { bloco: b, total, avatar, parte: avatar / total };
  });
}
// Dream Face: a meta é quanto o avatar aparece DE VERDADE, já sem os loops. "medir" devolve os trechos finais (limpos) da lista.
// 1º o avatar limpo: frase que não acrescenta pedaço limpo não entra. 2º a meta: entram as próximas melhores, emendando nas que já estão.
function completarMeta(lista, { meta, blocos = [], medir }) {
  const ids = [...new Set(lista.map((x) => x.bloco))];
  const tempo = (b) => parteAvatar(lista, medir(lista), blocos).find((p) => p.bloco === b);
  for (const b of ids) {
    const fr = lista.filter((x) => x.bloco === b); let p = tempo(b); const naoDeu = new Set();
    const nota = (x) => (x.ia != null ? x.ia : Math.min(x.pontos || 0, 6) / 12) + (x.motivo === "chamada" ? 0.3 : 0);
    const livre = (x) => x && !x.marcado && x.mao !== false && !naoDeu.has(x);
    while (p.parte < meta) {
      let entrou = false;
      const viz = (i) => (fr[i - 1] && fr[i - 1].marcado) || (fr[i + 1] && fr[i + 1].marcado);
      const ordem = fr.map((x, i) => ({ x, i, n: nota(x) + (viz(i) ? 0.1 : 0) })).filter((o) => livre(o.x)).sort((a, c) => c.n - a.n || a.x.ini - c.x.ini);
      for (const { x, i } of ordem) {
        // sozinha ela pode ser curta demais: tenta também junto com a vizinha
        for (const grupo of [[x], [x, fr[i + 1]], [fr[i - 1], x]]) {
          if (!grupo.every(livre)) continue;
          for (const g of grupo) g.marcado = true;
          const q = tempo(b);
          if (q.avatar - p.avatar >= 0.5 && Math.abs(q.parte - meta) < Math.abs(p.parte - meta)) { for (const g of grupo) g.meta = true; p = q; entrou = true; break; }
          for (const g of grupo) g.marcado = false;
        }
        if (entrou) { for (const k of [i - 2, i - 1, i + 1, i + 2]) naoDeu.delete(fr[k]); break; }
        naoDeu.add(x);
      }
      if (!entrou) break;
    }
  }
  return parteAvatar(lista, medir(lista), blocos);
}
// tela preta que cai no lugar do avatar: a parte reservada vira "Falta o avatar"; o que sobra (≥ 1 s) continua tela preta, pra receber b-roll
function separaReserva(sug, reserva) {
  if (!reserva || !reserva.length) return sug;
  const { subtrair } = require("./corte.js"), seg = reserva.map((s) => [s.ini, s.fim]);
  return sug.flatMap((x) => {
    if (x.tipo !== "buraco" || !x.tela) return [x];
    const livre = subtrair([[x.t, x.t + x.dur]], seg), falta = x.dur - livre.reduce((a, [i, f]) => a + f - i, 0);
    if (falta < 0.2) return [x];
    const dono = seg.find(([a, b]) => Math.min(b, x.t + x.dur) - Math.max(a, x.t) > 0.05);
    return [{ ...x, tela: false, t: Math.max(x.t, dono[0]), dur: +falta.toFixed(3), titulo: "Falta o avatar por " + falta.toFixed(1) + " s", detalhe: "Espaço reservado: coloque aqui o vídeo do avatar na V1." },
      ...livre.filter(([a, b]) => b - a >= 1).map(([a, b]) => ({ ...x, t: +a.toFixed(3), dur: +(b - a).toFixed(3), titulo: "Tela preta por " + (b - a).toFixed(1) + " s" }))];
  });
}
// espaço reservado pro avatar que ainda vai chegar (HeyGen): entra no mapa como se já tivesse um clipe na V1
function mapaComAvatar(mapa, segs) {
  const v1 = (mapa.video || []).filter((c) => c.tr === 0 && !c.extra);
  const novos = (segs || []).filter((s) => !v1.some((c) => Math.min(c.fim, s.fim) - Math.max(c.ini, s.ini) > 0.05))
    .map((s, i) => ({ tr: 0, i: 800 + i, ini: s.ini, fim: s.fim, midia: "avatar (a chegar)", nome: "avatar (a chegar)", fx: [], extra: false }));
  return novos.length ? { ...mapa, video: [...(mapa.video || []), ...novos] } : mapa;
}

// o whisper erra o tempo das palavras por alguns centésimos: puxa cada borda pra dentro da pausa real mais perto
function encaixarNoSilencio(segs, silencios, perto = 0.35, margem = 0.05) {
  const cabe = (t) => {
    let m = null; for (const [a, b] of silencios) { const d = t < a ? a - t : t > b ? t - b : 0; if (d <= perto && (!m || d < m.d)) m = { a, b, d }; }
    if (!m) return t; const g = Math.min(margem, (m.b - m.a) / 2); return +Math.min(Math.max(t, m.a + g), m.b - g).toFixed(3);
  };
  return segs.map((s) => ({ ...s, ini: cabe(s.ini), fim: cabe(s.fim) })).filter((s) => s.fim > s.ini);
}

// as pontas do trecho encostam no corte mais perto: nada de quadrinho verde (respiro) sobrando do lado do rosa, nem rosa invadindo
// um tiquinho do pedaço vizinho. Nunca passa por cima de uma palavra. Pausa sem fala entre dois trechos rosa também vira rosa.
function grudaNosPedacos(segs, clipes, palavras = [], { raio = 0.5, dentro = 0.12, junta = 1.0 } = {}) {
  const cortes = [...new Set(clipes.flatMap((c) => [c.inicio, c.fim]))], meio = palavras.map((p) => (p.t + p.f) / 2);
  const fala = (a, b) => { const x = Math.min(a, b), y = Math.max(a, b); return meio.some((m) => m > x && m < y); };
  const gruda = (t, fora) => {   // fora = -1 no começo do trecho (pra trás), +1 no fim (pra frente)
    let m = t, d = Infinity;
    for (const c of cortes) { const dif = (c - t) * fora, ab = Math.abs(c - t); if (ab < d && (dif >= 0 ? ab <= raio : ab <= dentro) && !fala(c, t)) { m = c; d = ab; } }
    return m;
  };
  const out = segs.map((s) => ({ ...s, ini: gruda(s.ini, -1), fim: gruda(s.fim, 1) })).filter((s) => s.fim > s.ini).sort((a, b) => a.ini - b.ini);
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1], b = out[i];
    if (b.ini < a.fim) b.ini = a.fim; else if (b.ini - a.fim <= junta && !fala(a.fim, b.ini)) a.fim = b.ini;
  }
  return out.filter((s) => s.fim > s.ini);
}
// b-roll em TUDO que não é avatar: reparte os trechos pelos espaços livres ([[ini, fim]]) sem deixar buraco no começo, no meio ou no fim.
// Sobra curta (menos de "min") entra no vizinho; trecho que esticou demais vira dois.
function cobreLivres(trechos, livres, palavras = [], { min = 1.0, max = 6, fps = 0 } = {}) {
  const q = (x) => +(fps ? Math.round(x * fps) / fps : x).toFixed(4), juntos = [], out = [];
  for (const [a, b] of [...livres].sort((x, y) => x[0] - y[0])) { const u = juntos[juntos.length - 1]; if (u && a - u[1] <= 0.06) u[1] = Math.max(u[1], b); else juntos.push([a, b]); }
  const dur = (x) => x.fim - x.ini;
  for (const [a, b] of juntos) {
    if (b - a < 0.3) continue;
    let g = trechos.filter((t) => Math.min(t.fim, b) - Math.max(t.ini, a) > 0.02).map((t) => ({ ...t, de: t, ini: Math.max(t.ini, a), fim: Math.min(t.fim, b) })).sort((x, y) => x.ini - y.ini);
    if (!g.length) { const m = (a + b) / 2, t = [...trechos].sort((x, y) => Math.abs((x.ini + x.fim) / 2 - m) - Math.abs((y.ini + y.fim) / 2 - m))[0]; if (!t) continue; g = [{ ...t, de: t }]; }
    g[0].ini = a; g[g.length - 1].fim = b; for (let i = 0; i < g.length - 1; i++) g[i].fim = g[i + 1].ini;
    for (let i = 0; i < g.length && g.length > 1;) {
      if (dur(g[i]) >= min) { i++; continue; }
      const e = g[i - 1], d = g[i + 1], praTras = e && (!d || dur(e) <= dur(d));
      if (praTras) e.fim = g[i].fim; else d.ini = g[i].ini;
      g.splice(i, 1); i = Math.max(0, i - 1);
    }
    for (const t of g) {
      const n = Math.max(1, Math.ceil(dur(t) / max - 0.001)), passo = dur(t) / n;
      for (let k = 0; k < n; k++) {
        const ini = q(t.ini + k * passo), fim = q(k === n - 1 ? t.fim : t.ini + (k + 1) * passo), { de, ...x } = t;
        const ws = palavras.filter((p) => (p.t + p.f) / 2 >= ini && (p.t + p.f) / 2 < fim).map((p) => p.bruto).join(" ").replace(/\s+/g, " ").trim();
        out.push({ ...x, texto: ws || t.texto, ini, fim, dur: +(fim - ini).toFixed(4), cortado: ini > de.ini + 0.05 || fim < de.fim - 0.05 });
      }
    }
  }
  return out;
}

module.exports = { semLascas, desmarcaSobras, grudaNosPedacos, cobreLivres, encaixarNoSilencio, juntarPedacos, levarTrechos, separaReserva, marcarPelaIA, parteAvatar, completarMeta, mapaComAvatar, trechosAvatar, segmentosAvatar, blocosRosa, limitarTrechos, probAvatar };
