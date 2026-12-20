// nucleo/revisor.js — Revisor: sugestões sobre a timeline
const { normalizar } = require("./base.js");
const { ehNumero } = require("./sons.js");
const { escalaCobre } = require("./camera.js");

// ===== 🔎 Revisor: olha a timeline inteira (mapa do mp_mapaTimeline + fala) e sugere pós-produção =====
// Regras do editor: corte a cada ~3–4,5 s (mais rápido no gancho), nenhum corte < 0,5 s piscando, nenhum buraco de 1–2 quadros,
// transição com whoosh na troca avatar ↔ b-roll, selo (fundo escurecido + pop/ding) em números e palavras fortes.
const REV_TRANS = ["flash"];   // flash de câmera é o padrão (os outros ficam pra escolher na aba Transições)
const REV_TRANS_NOME = { deslize: "deslize com desfoque", zoomin: "zoom in", zoomout: "zoom out", luz: "light leak", glitch: "glitch", flash: "flash" };
// qual transição combina com cada troca (ordem de preferência)
const REV_TRANS_CTX = { entraBroll: ["zoomin", "deslize", "luz", "flash", "glitch", "zoomout"], voltaAvatar: ["zoomout", "flash", "luz", "deslize", "glitch", "zoomin"], brollBroll: ["deslize", "glitch", "flash", "luz", "zoomin", "zoomout"] };
const REV_FX_TRANS = /AE\.ADBE Offset|AE\.ADBE Geometry|AE\.ADBE Motion Blur|Glitch/i;
const REV_SOM_TRANS = /whoosh|swoosh|woosh|transi|swish|riser|hit|impact|slide|shutter|boom|glitch|blast|drop|zoom|creak|slowdown|teleport|-rev\b/i;
function revisarTimeline(mapa, palavras = [], { maxPlano = 4.5, gancho = 5, maxGancho = 3, chaves = [], tipos = {}, dims = {}, textos = {}, textoForte = 0.022, verdes = {}, verdeForte = 0.03, trans = null, transCada = 6 } = {}) {
  const fps = mapa.fps || 30, q = 1 / fps, sug = [];
  const vis = (mapa.video || []).filter((c) => !c.extra && c.midia && c.fim - c.ini > 0.0005);
  const legendas = (mapa.video || []).filter((c) => c.extra && /legenda/i.test(c.nome + " " + c.midia));
  const luzes = (mapa.video || []).filter((c) => c.extra && !/legenda|selo-/i.test(c.nome + " " + c.midia));
  if (!vis.length) return { sug, resumo: { planos: 0 }, segs: [] };
  // 1) o que aparece em cada instante: o clipe mais de cima
  const bordas = [...new Set(vis.flatMap((c) => [+c.ini.toFixed(4), +c.fim.toFixed(4)]))].sort((a, b) => a - b);
  const segs = [];
  for (let k = 0; k + 1 < bordas.length; k++) {
    const a = bordas[k], b = bordas[k + 1]; if (b - a < 0.0005) continue;
    const m = (a + b) / 2; let top = null;
    for (const c of vis) if (c.ini <= m && c.fim > m && (!top || c.tr > top.tr)) top = c;
    const u = segs[segs.length - 1], chave = top ? top.tr + ":" + top.i : "";
    if (u && u.chave === chave && Math.abs(u.fim - a) < 0.001) u.fim = b; else segs.push({ ini: a, fim: b, clipe: top, chave });
  }
  // 2) criativos = pedaços separados por espaço vazio de 1 s ou mais
  const blocos = [], fala = (mapa.audio || []).filter((c) => c.tr === 0).sort((a, b) => a.ini - b.ini);
  const fonteBlocos = fala.length ? fala.map((c) => ({ ini: c.ini, fim: c.fim })) : segs.filter((x) => x.clipe);
  for (const sg of fonteBlocos) {
    const u = blocos[blocos.length - 1];
    if (u && sg.ini - u.fim < 1.0) u.fim = Math.max(u.fim, sg.fim); else blocos.push({ ini: sg.ini, fim: sg.fim });
  }
  // avatar = clipe de vídeo que começa junto de um trecho "avatar ..." da A1 (ou, sem isso, o que está na V1)
  const temAvatarNaFala = fala.some((c) => /^avatar/i.test(c.nome));
  const ehAvatar = (c) => (temAvatarNaFala ? fala.some((f) => /^avatar/i.test(f.nome) && Math.abs(f.ini - c.ini) < 0.15 && Math.abs(f.fim - c.fim) < 0.15) : c.tr === 0);
  const blocoDe = (t) => blocos.find((b) => t >= b.ini - 0.01 && t <= b.fim + 0.01);
  const naBorda = (t) => blocos.some((b) => Math.abs(t - b.ini) < 0.05 || Math.abs(t - b.fim) < 0.05);
  const add = (x) => sug.push(Object.assign({ marcado: true, dur: 0 }, x, { t: +x.t.toFixed(3) }));
  const falaEm = (a, b) => palavras.filter((p) => p.t >= a && p.t < b).map((p) => p.bruto || p.palavra).join(" ");
  const inicioFrasePerto = (t, raio) => { let m = null; palavras.forEach((p, k) => { const ini = k === 0 || p.t - palavras[k - 1].f > 0.25; if (ini && Math.abs(p.t - t) <= raio && (!m || Math.abs(p.t - t) < Math.abs(m - t))) m = p.t; }); return m; };
  const desc = (c) => (c ? "V" + (c.tr + 1) + " · " + (c.nome || "clipe") : "nada");
  // 3) buracos e cortes piscando
  if (tipos.problemas !== false) {
    segs.forEach((sg, k) => {
      const d = sg.fim - sg.ini;
      if (!sg.clipe && blocoDe(sg.ini + d / 2)) {
        if (d < 1.0) add({ tipo: "buraco", t: sg.ini, dur: d, titulo: "Buraco preto de " + Math.max(1, Math.round(d * fps)) + " quadro(s)", detalhe: "Entre " + desc(segs[k - 1] && segs[k - 1].clipe) + " e " + desc(segs[k + 1] && segs[k + 1].clipe) + ". Estique um dos clipes pra fechar." });
        else add({ tipo: "buraco", tela: true, t: sg.ini, dur: d, titulo: "Tela preta por " + d.toFixed(1) + " s", detalhe: "Tem fala mas nenhum vídeo aqui: falta b-roll ou avatar." + (palavras.length ? " Fala: \"" + falaEm(sg.ini, Math.min(sg.fim, sg.ini + 3)).slice(0, 70) + "\"" : "") });
      }
      else if (sg.clipe && d < 0.5 && !naBorda(sg.ini) && !naBorda(sg.fim)) {
        const qd = Math.max(1, Math.round(d * fps));
        add({ tipo: "piscando", t: sg.ini, dur: d, titulo: qd <= 3 ? "Pisca " + qd + " quadro(s) de " + (sg.clipe.nome || "clipe") : "Corte piscando (" + d.toFixed(2) + " s)",
          detalhe: qd <= 3 ? desc(sg.clipe) + " aparece entre dois clipes (vão de " + qd + " quadro(s)). Feche o vão." : desc(sg.clipe) + " aparece por menos de meio segundo. Estique ou tire." });
      }
    });
  }
  // 4) planos longos demais
  if (tipos.ritmo !== false) {
    for (const sg of segs) {
      if (!sg.clipe) continue;
      const b = blocoDe(sg.ini), noGancho = b && sg.ini - b.ini < gancho, lim = noGancho ? maxGancho : maxPlano, d = sg.fim - sg.ini;
      if (d <= lim + 0.3) continue;
      // mais de 3 min sem corte nenhum é vídeo já pronto (ou material cru): um aviso só, em vez de centenas de zooms
      if (d > 180) { add({ tipo: "ritmo", aviso: true, t: sg.ini, dur: d, seg: +sg.ini.toFixed(3), titulo: "Trecho de " + Math.round(d / 60) + " min sem corte", detalhe: "Parece um vídeo já pronto, então não mexo nele. Se for material cru, corte primeiro. " + desc(sg.clipe) }); continue; }
      const n = Math.ceil(d / lim) - 1, avatar = ehAvatar(sg.clipe);
      for (let k = 1; k <= n; k++) {
        let t = sg.ini + (d * k) / (n + 1);
        const f = inicioFrasePerto(t, 0.9); if (f != null && f > sg.ini + 0.6 && f < sg.fim - 0.6) t = f;
        const jaZoom = sg.clipe.escAnim || sg.clipe.fx.some((m) => /Geometry/i.test(m));
        add({ tipo: "ritmo", t, dur: 0, ate: +sg.fim.toFixed(3), seg: +sg.ini.toFixed(3), avatar, titulo: "Plano parado " + d.toFixed(1) + " s" + (noGancho ? " no gancho" : ""),
          detalhe: (avatar ? (jaZoom ? "Cubra com b-roll ou cartão" : "Punch-in (110–115%) ou cubra com b-roll") : "Troque de b-roll ou dê um zoom") + " aqui." + (palavras.length ? " Fala: \"" + falaEm(t - 0.3, t + 2.2).slice(0, 70) + "\"" : "") });
      }
    }
  }
  // 5) transições na troca de trilha (avatar ↔ b-roll) que ainda não têm efeito nem som
  if (tipos.transicoes !== false) {
    let n = 0, ultimo = -1e9, ultTipo = "";
    for (let k = 1; k < segs.length; k++) {
      const A = segs[k - 1], B = segs[k], t = B.ini;
      if (!A.clipe || !B.clipe || naBorda(t) || t - ultimo < 1.5 || A.fim - A.ini < 0.5 || B.fim - B.ini < 0.5) continue;
      // troca avatar ↔ b-roll (ou de trilha) sempre; entre dois b-rolls, só quando começa frase nova e a última transição ficou pra trás (~6 s)
      // corte seco entre dois pedaços do avatar: não é troca de cena (fica com o punch-in da câmera), sem flash
      if (A.clipe.tr === B.clipe.tr && ehAvatar(A.clipe) && ehAvatar(B.clipe)) continue;
      const troca = A.clipe.tr !== B.clipe.tr || ehAvatar(A.clipe) !== ehAvatar(B.clipe);
      // entre b-rolls: a cada transCada s quando começa frase; ou, sem pausa de frase, depois de 1,6× isso
      // som tocando no corte = o corte já foi tratado (mesmo que o efeito seja só um zoom no Transformar)
      const temSom = (mapa.audio || []).some((c) => c.ini <= t + 0.2 && (c.fim != null ? c.fim >= t - 0.05 : c.ini >= t - 0.8) && REV_SOM_TRANS.test(c.nome + " " + c.midia));
      if (temSom) { ultimo = t; continue; }   // transição que já existe conta no espaçamento (antes da regra de distância)
      if (!troca && (t - ultimo < transCada || (inicioFrasePerto(t, 0.35) == null && t - ultimo < transCada * 1.6))) continue;
      // efeito de transição de verdade (o Transformar sozinho pode ser só câmera/punch-in, não conta)
      const borda = (c, lado) => (c[lado] || (c.fxIni ? [] : c.fx)).some((m) => REV_FX_TRANS.test(m) && !/Geometry/i.test(m));   // só efeito com chave neste corte
      const temFx = borda(A.clipe, "fxFim") || borda(B.clipe, "fxIni") || luzes.some((c) => c.ini <= t + 0.2 && c.fim >= t - 0.2);
      ultimo = t;
      if (temFx) { add({ tipo: "som", t, titulo: "Transição sem whoosh", detalhe: "Já tem efeito no corte, falta o som no pico." }); continue; }
      // escolhe pelo tipo de troca, entre os permitidos, sem repetir a anterior (alterna entre as 2 melhores)
      const lt = trans && trans.length ? trans : REV_TRANS;
      const ctx = ehAvatar(A.clipe) && !ehAvatar(B.clipe) ? "entraBroll" : ehAvatar(B.clipe) && !ehAvatar(A.clipe) ? "voltaAvatar" : "brollBroll";
      let cand = REV_TRANS_CTX[ctx].filter((x) => lt.includes(x) && x !== ultTipo); if (!cand.length) cand = lt.slice();
      const tipo = cand[n++ % Math.min(2, cand.length)]; ultTipo = tipo;
      add({ tipo: "transicao", trans: tipo, t, titulo: "Transição: " + REV_TRANS_NOME[tipo] + (temSom ? "" : " + whoosh"), detalhe: (ehAvatar(B.clipe) ? "Volta pro avatar" : ehAvatar(A.clipe) ? "Sai do avatar pro b-roll" : "Troca de b-roll em frase nova") + " (" + desc(A.clipe) + " → " + desc(B.clipe) + ")." });
    }
  }
  // 6) selos: números e palavras-chave faladas
  if (tipos.selos !== false && palavras.length) {
    const ch = new Set(chaves.map((c) => normalizar(c)).filter(Boolean));
    const unid = /^(reais|real|mil|milhao|milhoes|porcento|por|cento|dias|anos|quilos|kg|minutos|horas|semanas|meses|vezes|%)$/;
    let ultimo = -1e9;
    for (let k = 0; k < palavras.length; k++) {
      const p = palavras[k], num = ehNumero(p.palavra) && !/^(real|reais)$/.test(p.palavra), chave = ch.has(p.palavra);
      if (!num && !chave) continue;
      if (p.t - ultimo < 3.0) continue;
      let fimK = k; if (num) while (fimK + 1 < palavras.length && (ehNumero(palavras[fimK + 1].palavra) || unid.test(palavras[fimK + 1].palavra) || palavras[fimK + 1].palavra === "e") && palavras[fimK + 1].t - palavras[fimK].f < 0.4) fimK++;
      while (fimK > k && /^(e|por)$/.test(palavras[fimK].palavra)) fimK--;
      const texto = palavras.slice(k, fimK + 1).map((x) => x.bruto || x.palavra).join(" ").replace(/[.,!?;:]+$/, "");
      if (num && /^(um|uma|dois|duas)$/i.test(texto)) continue;   // "um" solto não é número de verdade
      const t = p.t, d = require("./selos.js").duracaoSelo(palavras, k, fimK);
      if (!d) continue;   // rápido demais pra ler: fica na legenda
      const temGrafico = (mapa.video || []).some((c) => c.tr > 0 && (!c.midia || /^selo-|legenda-destaque/i.test(c.nome)) && c.ini <= t + 0.3 && c.fim > t);   // destaque em editorial já é o "selo" daquele trecho
      if (temGrafico) continue;
      ultimo = t;
      add({ tipo: "selo", t, dur: d, texto, num, titulo: "Selo: \"" + texto.toUpperCase() + "\"", detalhe: (num ? "Número falado" : "Palavra-chave") + ". Selo grande com o fundo escurecido (~50%) e " + (num ? "ding" : "pop") + "." });
    }
  }
  // 7) enquadramento: vídeo que não preenche o quadro (tarja) ou com zoom exagerado (corta demais)
  if (tipos.problemas !== false && mapa.largura && mapa.altura) {
    const vistos = new Set();
    for (const c of vis) {
      const dm = dims[c.midia]; if (!dm || c.escAnim || /\.(png|jpe?g|webp|gif|psd)$/i.test(c.midia)) continue;
      const W = mapa.largura, H = mapa.altura, ideal = escalaCobre(dm, W, H), mostra = { w: (dm.w * c.escala) / 100, h: (dm.h * c.escala) / 100 };
      const pequeno = mostra.w < W - 4 || mostra.h < H - 4, grande = c.escala > ideal * 1.6;
      if (!pequeno && !grande) continue;
      const chave = c.tr + ":" + c.i; if (vistos.has(chave)) continue; vistos.add(chave);
      add({ tipo: "enquadre", arq: c.midia, t: Math.max(c.ini, 0), dur: c.fim - c.ini, tr: c.tr, ini: c.ini, escala: ideal,
        titulo: pequeno ? "Não preenche a tela (" + Math.round(c.escala) + "%)" : "Zoom exagerado (" + Math.round(c.escala) + "%)",
        detalhe: desc(c) + " tem " + dm.w + "×" + dm.h + (pequeno ? " e deixa tarja preta" : " e mostra só o miolo") + ". Escala ideal pra preencher sem tarja: " + ideal + "%." });
    }
  }
  // 8) b-roll com texto queimado na tela (legenda de TikTok, título): briga com a legenda e os selos
  if (tipos.problemas !== false) {
    const vistos = new Set();
    for (const c of vis) {
      const nt = textos[c.midia], nv = verdes[c.midia], verde = nv != null && nv >= verdeForte;
      if (ehAvatar(c) || !(verde || (nt != null && nt >= textoForte))) continue;
      const chave = c.tr + ":" + c.i; if (vistos.has(chave)) continue; vistos.add(chave);
      if (verde) add({ tipo: "texto", arq: c.midia, t: c.ini, dur: c.fim - c.ini, tr: c.tr, ini: c.ini, fim: c.fim, titulo: "B-roll com fundo verde", detalhe: desc(c) + " é chroma key / fundo liso (nota " + nv.toFixed(3) + "), não um b-roll pronto. Aplicar troca por outro." });
      else add({ tipo: "texto", arq: c.midia, t: c.ini, dur: c.fim - c.ini, tr: c.tr, ini: c.ini, fim: c.fim, titulo: "B-roll com texto na tela", detalhe: desc(c) + " tem texto escrito na imagem (nota " + nt.toFixed(3) + ") e briga com a legenda e os selos. Aplicar troca por outro b-roll sem texto." });
    }
  }
  // 9) sem legenda
  if (tipos.problemas !== false && palavras.length > 20 && !legendas.length && !(mapa.video || []).some((c) => c.tr > 0 && !c.midia)) {
    add({ tipo: "legenda", t: blocos[0] ? blocos[0].ini : 0, titulo: "Sem legenda", detalhe: "Não achei legenda na timeline. Gere na aba 💬 Legendas." });
  }
  sug.sort((a, b) => a.t - b.t);
  const planos = segs.filter((x) => x.clipe), durVis = planos.reduce((a, x) => a + x.fim - x.ini, 0);
  return { sug, segs, blocos, resumo: { planos: planos.length, media: planos.length ? durVis / planos.length : 0, criativos: blocos.length, duracao: durVis } };
}

module.exports = { revisarTimeline };
