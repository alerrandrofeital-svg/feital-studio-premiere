// partes/montar.js — 🪄 Montar edição: um botão, um estilo, com plano
// ---------- 🪄 montar edição: um botão, um estilo (perfis tirados das referências) ----------
// Cada estilo só ajusta as opções que já existem nas abas e roda as etapas na ordem.
const ESTILOS_MONTAR = {
  punch: { nome: "Punch rápido", desc: "Cortes bem curtos, câmera alternando aberto/fechado no rosto a cada corte, legenda de uma palavra, b-roll raro e literal, quase sem efeito sonoro, corte seco.",
    campos: { k_limiar: "0.3", k_folga: "0.08", p_sfx: false, r_whoosh: false, p_vol: "20", l_estilo: "impacto", l_estiloAv: "minimal", l_cena: true, l_dest: true, l_auto: true, r_freq: "3", r_tam: "curto", cm_modo: "punch", cm_forca: "medio", rv_ritmo: "3.5", rv_trans: true, rv_ritmoOn: true, rv_selos: false, rv_prob: true }, trans: ["flash"], somNivel: "cheio", dur: 0.2, cada: 3.5 },
  cinema: { nome: "Podcast cinema", desc: "Ritmo mais calmo, câmera seguindo o rosto e aproximando devagar, legenda minimalista no avatar e editorial (serifada itálica) no b-roll, b-roll emocional de vez em quando, flash/light leak nas trocas e som só quando o texto aparece.",
    campos: { k_limiar: "0.45", k_folga: "0.12", p_sfx: false, r_whoosh: false, p_vol: "20", l_estilo: "editorial", l_estiloAv: "minimal", l_cena: true, l_dest: true, l_auto: true, r_freq: "2", r_tam: "longo", cm_modo: "segue", cm_forca: "medio", rv_ritmo: "4.5", rv_trans: true, rv_ritmoOn: true, rv_selos: true, rv_prob: true }, trans: ["flash"], somNivel: "leve", dur: 0.42, cada: 6 },
  tipografico: { nome: "Tipográfico ilustrado", desc: "O mais rápido: b-roll em quase toda frase, legenda de impacto, selos nas palavras fortes, glitch e light leak nas trocas, câmera só acompanhando o rosto. (Os cartões de palavra com ícone ainda vão chegar.)",
    campos: { k_limiar: "0.3", k_folga: "0.08", p_sfx: true, r_whoosh: false, p_vol: "16", l_estilo: "impacto", l_estiloAv: "minimal", l_cena: true, l_dest: true, l_auto: true, r_freq: "1", r_tam: "curto", cm_modo: "centro", cm_forca: "medio", rv_ritmo: "3.5", rv_trans: true, rv_ritmoOn: true, rv_selos: true, rv_prob: true }, trans: ["flash"], somNivel: "cheio", dur: 0.25, cada: 3 },
};
(function () {
  const sel = $("mx_estilo"); sel.innerHTML = "";
  for (const [id, e] of Object.entries(ESTILOS_MONTAR)) { const o = document.createElement("option"); o.value = id; o.textContent = e.nome; sel.appendChild(o); }
  let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_montar") || "{}"); } catch (e) {}
  if (s.estilo && ESTILOS_MONTAR[s.estilo]) sel.value = s.estilo;
  for (const k of ["mx_corte", "mx_avatar", "mx_leg", "mx_broll", "mx_cam", "mx_rev", "mx_plano", "mx_homens"]) if (s[k] != null) $(k).checked = s[k];
  const desc = () => { $("mx_desc").textContent = ESTILOS_MONTAR[sel.value].desc; };
  const salva = () => { const o = { estilo: sel.value }; for (const k of ["mx_corte", "mx_avatar", "mx_leg", "mx_broll", "mx_cam", "mx_rev", "mx_plano", "mx_homens"]) o[k] = $(k).checked; try { localStorage.setItem("meupainel_montar", JSON.stringify(o)); } catch (e) {} desc(); };
  for (const k of ["mx_estilo", "mx_corte", "mx_avatar", "mx_leg", "mx_broll", "mx_cam", "mx_rev", "mx_plano", "mx_homens"]) $(k).addEventListener("change", salva);
  desc();
})();
function aplicaEstiloMontar(id) {
  const e = ESTILOS_MONTAR[id];
  for (const [k, v] of Object.entries(e.campos)) {
    const el = $(k); if (!el) continue;
    if (typeof v === "boolean") el.checked = v; else el.value = v;
    el.dispatchEvent(new Event("change"));   // cada aba guarda o ajuste do jeito dela
  }
  if (e.campos.l_estilo) { try { desenhaEstilos(); carregaPerso(); } catch (er) {} }
  revTransTipos = e.trans && e.trans.length ? e.trans : null; revSomNivel = e.somNivel || "cheio"; revTransDur = e.dur || 0.3; revTransCada = e.cada || 6;
}
let montarPend = null;
const fazMontar = async () => {
  const id = $("mx_estilo").value, E = ESTILOS_MONTAR[id], t0 = Date.now(), feito = [], falhou = [];
  const etapa = async (nome, fn) => {
    log("▶ " + nome, "titulo");
    try { await fn(); feito.push(nome); return true; } catch (e) { log("  " + nome + " falhou: " + e.message, "erro"); falhou.push(nome); return false; }
  };
  aplicaEstiloMontar(id);
  log("Estilo " + E.nome + ": ajustei as opções das abas (corte, legenda, b-roll, câmera, Revisor) pra esse estilo.");
  if (montarPend) { montarPend = null; $("mx_planoBox").style.display = "none"; }
  const revisar0 = $("p_revisar").checked, corte0 = $("p_corte").checked, leg0 = $("p_leg").checked, broll0 = $("p_broll").checked, sfx0 = $("p_sfx").checked;
  const devolve = () => { $("p_revisar").checked = revisar0; $("p_corte").checked = corte0; $("p_leg").checked = leg0; $("p_broll").checked = broll0; $("p_sfx").checked = sfx0; };
  try {
    // 1) primeiro corte: pausas, nível da voz, SFX (se o estilo usa), trilha, legenda, b-roll pela fala, tudo sem parar pra revisar
    $("p_corte").checked = $("mx_corte").checked; $("p_leg").checked = $("mx_leg").checked; $("p_broll").checked = $("mx_broll").checked; $("p_revisar").checked = false;
    // mesma receita do ⚡ Primeiro corte, mas o b-roll entra ANTES da legenda (a legenda fica na trilha de cima, sem roubar a do b-roll)
    if ($("mx_corte").checked) {
      const ok = await etapa("Cortar pausas", async () => { await fazAnalisarCorte(); await fazCortar(); });
      if (!ok) { log("Parei aqui: sem o corte, as outras etapas ficariam fora do lugar.", "aviso"); return; }
    }
    // sequência cortada é nova: esquece o que o Revisor "já fez" numa sequência antiga com o mesmo nome
    try { const nm = (await jsxJson("mp_info()")).nome, f = revFeitos(); if (f[nm]) { delete f[nm]; localStorage.setItem("meupainel_rev_feitos", JSON.stringify(f)); } } catch (e) {}
    await etapa("Nivelar a voz", fazNivelarVoz);
  } finally { devolve(); }
  const st = { id, E, t0, feito, falhou, seqNome: "" }; try { st.seqNome = (await jsxJson("mp_info()")).nome; } catch (e) {}
  // 🎭 avatar antes do b-roll: escolhe, para pra você revisar e exportar, e só depois procura b-roll (fora desses trechos)
  if ($("mx_avatar").checked && await etapa("Escolher os trechos do avatar", fazEscolherAvatar)) { montarPend = st; desenhaPausaAvatar(); return; }
  await fazMontarMeio(st);
};
// a sequência tem que ser a mesma de quando a montagem parou
async function mesmaSequencia(st) { const nm = (await jsxJson("mp_info()")).nome; if (st.seqNome && nm !== st.seqNome) throw new Error("A sequência ativa mudou: abra \"" + st.seqNome + "\" e clique de novo."); }
function desenhaPausaAvatar() {
  const box = $("mx_planoBox"), el = (tag, css, txt) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
  box.innerHTML = ""; box.style.display = "block";
  box.appendChild(el("div", "font-weight:700;margin:2px 0 4px", "🎭 Confira o avatar antes do b-roll"));
  box.appendChild(el("small", "display:block;opacity:.8;margin-bottom:6px", "As frases marcadas estão em \"Trechos do avatar\", logo abaixo. Ajuste o que quiser. Os trechos escolhidos ficam sem b-roll."));
  const bot = (txt, sub, nome, fn) => { const b = el("button", "margin-top:4px", txt); b.appendChild(el("small", "", sub)); b.addEventListener("click", () => tarefa(nome, async () => { const st = montarPend; if (!st) throw new Error("Esta montagem já terminou ou foi parada."); await mesmaSequencia(st); await fn(); st.avatar = st.avatar || fn !== nada; montarPend = null; box.style.display = "none"; box.innerHTML = ""; await fazMontarMeio(st); })); box.appendChild(b); };
  const nada = async () => {};
  bot("💾 Pintar, exportar e seguir", "Vai usar o HeyGen: salva os .mp3 dos trechos e continua", "🪄 Avatar + continuar", fazAvatarTudo);
  bot("🎨 Só pintar e seguir", "O avatar já está na V1 (Dream Face): nada de b-roll em cima dos melhores trechos", "🪄 Avatar + continuar", fazPintarAvatar);
  bot("⏭ Seguir sem avatar", "Não pinta nada; o b-roll pode entrar em qualquer lugar", "🪄 Continuar montagem", nada);
  const p = el("button", "margin-top:4px", "✖ Parar aqui"); p.addEventListener("click", () => { montarPend = null; box.style.display = "none"; box.innerHTML = ""; log("Montagem parada depois do corte. A lista do avatar continua aí embaixo.", "aviso"); }); box.appendChild(p);
  $("caixaAvatar").open = true; if (window.mpAbrirAba) window.mpAbrirAba("cor");
}
// parte do meio: som e escolha dos b-rolls
async function fazMontarMeio(st) {
  const { id, E, t0, feito, falhou } = st;
  const etapa = async (nome, fn) => {
    log("▶ " + nome, "titulo");
    try { await fn(); feito.push(nome); return true; } catch (e) { log("  " + nome + " falhou: " + e.message, "erro"); falhou.push(nome); return false; }
  };
  aplicaEstiloMontar(id);
  const corAntes = ["r_cor_on", "r_cor_modo", "r_cor", "r_cor_tri", "r_freq"].map((k) => [k, k === "r_cor_on" ? "checked" : "value", $(k)[k === "r_cor_on" ? "checked" : "value"]]);
  try {
    if (st.avatar) {
      await etapa("Nivelar a voz de novo (pintar recria os clipes)", fazNivelarVoz);
      $("r_cor_on").checked = true; $("r_cor_modo").value = "fora"; $("r_cor").value = $("v_cor").value; $("r_cor_tri").value = "a0";
    }
    if (E.campos.p_sfx) await etapa("SFX pela fala", fazSfxFala);
    await etapa("Trilha", () => fazTrilha(cfg()));
    if ($("mx_broll").checked) {
      // V1 vazia (só narração): sem b-roll ali ficaria tela preta, então todo espaço fora do avatar recebe um
      let vazia = false; try { vazia = !((await jsxJson("mp_mapaTimeline()")).video || []).some((v) => v.tr === 0 && !v.extra); } catch (e) {}
      if (vazia) $("r_freq").value = "1";
      await etapa("Escolher b-rolls pela fala", async () => { await fazSugerirBroll(); if (vazia) for (const t of auto) if (t.escolha) t.marcado = true; });
    }
  } finally { for (const [k, campo, v] of corAntes) $(k)[campo] = v; }
  montarPend = st;
  // 📋 plano: para aqui e mostra o que vai entrar; o resto só roda no "Continuar"
  if ($("mx_plano").checked) {
    try { await desenhaPlano(); log("📋 Plano pronto (" + Math.round((Date.now() - t0) / 1000) + " s). Confira os b-rolls, troque o que quiser e clique em \"Continuar montagem\".", "ok"); return; }
    catch (e) { log("Não consegui montar o plano (" + e.message + "); sigo direto.", "aviso"); }
  }
  await fazMontar2();
}
// fase 2: coloca b-roll, legenda, câmera e Revisor (depois do plano aprovado)
const fazMontar2 = async () => {
  const st = montarPend; if (!st) throw new Error("Não tem montagem pendente. Clique em 🪄 Montar edição.");
  const { E, feito, falhou } = st, t1 = Date.now();
  try { const nm = (await jsxJson("mp_info()")).nome; if (st.seqNome && nm !== st.seqNome) throw new Error("A sequência ativa mudou: abra \"" + st.seqNome + "\" e clique em Continuar de novo."); } catch (e) { if (/sequência ativa/.test(e.message)) throw e; }
  montarPend = null; $("mx_planoBox").style.display = "none"; $("mx_planoBox").innerHTML = "";
  aplicaEstiloMontar(st.id);
  const etapa = async (nome, fn) => {
    log("▶ " + nome, "titulo");
    try { await fn(); feito.push(nome); return true; } catch (e) { log("  " + nome + " falhou: " + e.message, "erro"); falhou.push(nome); return false; }
  };
  const copia0 = $("rv_copia").checked;
  // selos combinados ANTES dos b-rolls entrarem (a previsão põe os b-rolls de mentira em cima da timeline)
  let selosPlano = [];
  if ($("mx_rev").checked && $("rv_selos").checked) {
    try { const P = st.P || await previsaoPlano(); selosPlano = P.selos.filter((x) => !(st.selosFora || []).some((t) => Math.abs(t - x.t) < 0.3)); } catch (e) { log("  Não consegui prever os selos (" + e.message + ").", "aviso"); }
  }
  const doPlano = (x) => selosPlano.some((s) => Math.abs(s.t - x.t) < 0.3);
  try {
    if ($("mx_broll").checked && auto.some((t) => t.marcado && t.escolha)) await etapa("Colocar b-rolls", fazColocarBroll);
    legBloqueios = selosPlano.map(janelaSelo);
    try { if ($("mx_leg").checked) await etapa("Legenda animada", async () => { $("l_trilha").value = "-2"; await fazLegenda(); }); } finally { legBloqueios = null; }
    // 2) câmera no rosto nos clipes da V1 (avatar / pessoa falando)
    if ($("mx_cam").checked) await etapa("Câmera no rosto (" + $("cm_modo").selectedOptions[0].textContent.split(":")[0].split("(")[0].trim() + ")", () => fazCamera({ soV1: true }));
    // 3) Revisor: telas pretas viram b-roll, transições, selos, punch-in, b-roll com texto; aplica tudo o que ele sugerir
    if ($("mx_rev").checked) {
      $("rv_copia").checked = false;
      await etapa("Revisor (transições, selos, telas pretas, enquadramento)", async () => {
        let palavras = []; try { palavras = (await falaDaSequencia(cfg())).palavras || []; } catch (e) { log("  Sem a fala: selos ficam de fora.", "aviso"); }
        const r = await analisaRevisor(palavras);
        for (const x of rev.sug) x.marcado = x.tipo === "selo" ? doPlano(x) : true;   // só os selos do plano: a legenda já abriu espaço pra eles
        log("  " + r.sug.length + " sugestão(ões); aplicando " + rev.sug.filter((x) => x.marcado).length + ".");
        if (rev.sug.some((x) => x.marcado)) await fazRevAplicar();
      });
    }
  } finally { $("rv_copia").checked = copia0; }
  // 4) o que sobrou pro pente fino
  let resto = [];
  try { const r = await analisaRevisor(rev ? rev.palavras : []); resto = r.sug; } catch (e) {}
  log("🪄 Edição montada no estilo " + E.nome + " (" + Math.round((Date.now() - t1) / 1000) + " s depois do plano). Feito: " + feito.join(" · ") + (falhou.length ? ". Falhou: " + falhou.join(", ") : "") + ".", falhou.length ? "aviso" : "ok");
  if (resto.length) { log("Pro pente fino (" + resto.length + "): " + resto.slice(0, 8).map((x) => fmt(x.t) + " " + x.titulo).join(" · ") + (resto.length > 8 ? " …" : ""), "aviso"); if (window.mpAbrirAba) window.mpAbrirAba("rev"); }
  else log("O Revisor não achou mais nada pra arrumar. Agora é com você: pente fino. ✂️", "ok");
};
// 📋 previsão do plano: põe os b-rolls escolhidos numa cópia do mapa e roda as mesmas regras (cenas, destaques, transições, selos)
async function previsaoPlano() {
  const bruto = await jsxJson("mp_mapaTimeline()"), c = cfg(), mapa = nucleo.mapaComAvatar(bruto, avReserva(bruto.nome));
  const cortes = (mapa.video || []).filter((v) => v.tr === 0 && !v.extra).flatMap((v) => [v.ini, v.fim]);
  const marc = blocosBroll().map((b) => Object.assign({}, b.tr, { dur: b.dur }));   // cenas emendadas = um b-roll só
  const g = nucleo.grudaNosCortes(marc.map((t, i) => ({ k: i, t: t.ini, dur: t.dur })), cortes);
  const tri = parseInt($("r_trilha").value, 10) || 1;
  const falsos = g.map((x, i) => ({ tr: tri, i: 900 + i, ini: x.t, fim: x.t + x.dur, midia: marc[x.k].escolha.caminho, nome: marc[x.k].escolha.caminho.split(/[\\/]/).pop(), fx: [], extra: false }));
  const fake = Object.assign({}, mapa, { video: [...(mapa.video || []), ...falsos] });
  let palavras = []; try { palavras = (await falaDaSequencia(c)).palavras || []; } catch (e) {}
  const cenas = nucleo.cenasDaTimeline(fake);
  const estBr = $("l_estilo").value, estAv = $("l_cena").checked ? $("l_estiloAv").value : estBr;
  const pl = palavras.map((p) => Object.assign({}, p, { txt: p.txt || p.bruto || p.palavra }));
  const temAv = cenas.some((x) => x.tipo === "avatar"), temBr = cenas.some((x) => x.tipo === "broll");
  const ds = $("mx_leg").checked && $("l_cena").checked && $("l_dest").checked && estBr !== "editorial" && temAv && temBr ? nucleo.trechosDestaque($("l_auto").checked ? nucleo.marcarDestaques(pl) : pl, cenas, { cada: 7 }) : [];
  const chaves = ($("rv_chaves").value + "," + ($("l_destaques") ? $("l_destaques").value : "")).split(",").map((x) => x.trim()).filter(Boolean);
  const r = $("mx_rev").checked ? nucleo.revisarTimeline(fake, palavras, { trans: revTransTipos, transCada: revTransCada, chaves, tipos: { transicoes: $("rv_trans").checked, selos: $("rv_selos").checked, ritmo: false, problemas: false } }) : { sug: [] };
  const trans = r.sug.filter((x) => x.tipo === "transicao"), selos = r.sug.filter((x) => x.tipo === "selo" && !ds.some((d) => x.t >= d.ini - 0.3 && x.t < d.fim));
  const dur = Math.max(mapa.duracao || 0, ...cenas.map((x) => x.fim), 1);
  return { dur, cenas, ds, trans, selos, g, marc, estAv, estBr };
}
async function desenhaPlano() {
  const st = montarPend, box = $("mx_planoBox"); if (!st) return;
  const P = await previsaoPlano(); st.selosFora = st.selosFora || []; st.P = P;
  const pc = (t) => (100 * t / P.dur).toFixed(2) + "%", el = (tag, css, txt) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
  box.innerHTML = ""; box.style.display = "block";
  box.appendChild(el("div", "font-weight:700;margin:2px 0 4px", "📋 Plano da montagem (" + st.E.nome + ")"));
  const nSel = P.selos.filter((x) => !st.selosFora.some((t) => Math.abs(t - x.t) < 0.3)).length;
  box.appendChild(el("small", "display:block;opacity:.8;margin-bottom:6px", P.marc.length + " b-roll(s) · " + P.trans.length + " transição(ões) (" + [...new Set(P.trans.map((x) => x.trans))].join(", ") + ") · " + nSel + " selo(s) · " + P.ds.length + " destaque(s) · legenda " + P.estAv + " no avatar e " + P.estBr + " no b-roll" + ($("mx_homens").checked ? " · 👴 b-roll só homens idosos" : "")));
  // régua do tempo: cinza = avatar, roxo = b-roll, laranja = destaque, branco = transição, azul = selo
  const bar = el("div", "position:relative;height:26px;border-radius:5px;background:#2a2a2e;overflow:hidden;margin-bottom:2px");
  for (const c of P.cenas) bar.appendChild(el("div", "position:absolute;top:0;bottom:0;left:" + pc(c.ini) + ";width:" + pc(c.fim - c.ini) + ";background:" + (c.tipo === "avatar" ? "#55555c" : "#8C51FF")));
  for (const d of P.ds) bar.appendChild(el("div", "position:absolute;bottom:0;height:7px;left:" + pc(d.ini) + ";width:" + pc(d.fim - d.ini) + ";background:#ff9a3c"));
  for (const t of P.trans) { const m = el("div", "position:absolute;top:0;bottom:0;width:2px;background:#fff;left:" + pc(t.t)); m.title = "Transição " + t.trans + " em " + fmt(t.t); bar.appendChild(m); }
  for (const s of P.selos) { const m = el("div", "position:absolute;top:2px;width:9px;height:9px;border-radius:50%;background:#55d6ff;left:calc(" + pc(s.t) + " - 4px)"); m.title = "Selo " + s.texto; bar.appendChild(m); }
  box.appendChild(bar);
  box.appendChild(el("small", "display:block;opacity:.6;margin-bottom:6px", "cinza avatar · roxo b-roll · laranja destaque · branco transição · azul selo · 0 a " + fmt(P.dur)));
  // b-rolls: miniatura (clique = galeria pra trocar), fala, liga/desliga
  auto.forEach((tr, i) => {
    if (!tr.escolha && !tr.marcado) return;
    const lin = el("div", "display:flex;gap:6px;align-items:center;margin:3px 0;" + (tr.marcado ? "" : "opacity:.45") + (tr.liga || (auto[i + 1] && auto[i + 1].liga) ? ";background:rgba(140,81,255,.12);border:1px solid #8C51FF;border-radius:6px;padding:2px 4px" : ""));
    const cb = el("input"); cb.type = "checkbox"; cb.checked = tr.marcado; cb.title = "Liga/desliga este b-roll";
    cb.addEventListener("change", () => { marcaGrupo(tr, cb.checked); redesenhaTudo(); });
    const mini = tr.escolha ? quadroScrub(tr.escolha) : el("div", "", "—"); if (!tr.escolha) mini.className = "quadro";
    mini.title = "Clique pra trocar este b-roll"; mini.addEventListener("click", () => abrirGaleria(tr));
    const tx = el("div", "flex:1;min-width:0;font-size:11px;line-height:1.3");
    tx.appendChild(el("b", "", fmt(tr.ini) + " · " + tr.dur.toFixed(1) + " s  ")); tx.appendChild(document.createTextNode(tr.texto));
    tx.appendChild(el("div", "opacity:.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", tr.escolha ? tr.escolha.caminho.split(/[\\/]/).pop() : "sem b-roll"));
    const av = avisoGrupo(i); if (av) tx.appendChild(el("div", "color:" + (av.curto ? "#ffb547" : "#cdbbff"), av.txt));
    lin.appendChild(cb); lin.appendChild(mini); lin.appendChild(tx);
    if (i > 0) { const lk = botaoLiga(i, redesenhaTudo); lk.style.cssText = "width:26px;flex:0 0 26px;align-self:stretch;margin:0;padding:0"; lin.appendChild(lk); }
    box.appendChild(lin);
  });
  // selos e destaques
  if (P.selos.length) {
    const l = el("div", "margin-top:6px;display:flex;flex-wrap:wrap;gap:4px;align-items:center"); l.appendChild(el("small", "opacity:.7", "Selos:"));
    for (const s of P.selos) {
      const fora = st.selosFora.some((t) => Math.abs(t - s.t) < 0.3);
      const ch = el("button", "width:auto;padding:2px 7px;font-size:11px;margin:0;" + (fora ? "opacity:.4;text-decoration:line-through" : ""), fmt(s.t) + " " + s.texto.toUpperCase());
      ch.title = fora ? "Clique pra pôr de volta" : "Clique pra tirar este selo";
      ch.addEventListener("click", () => { st.selosFora = fora ? st.selosFora.filter((t) => Math.abs(t - s.t) >= 0.3) : [...st.selosFora, s.t]; tarefa("Atualizar plano", desenhaPlano); });
      l.appendChild(ch);
    }
    box.appendChild(l);
  }
  if (P.ds.length) box.appendChild(el("small", "display:block;margin-top:5px;opacity:.8", "Destaques (editorial no centro): " + P.ds.map((d) => fmt(d.ini) + " \"" + d.txt + "\"").join(" · ")));
  const bt = el("div", "display:flex;gap:6px;margin-top:8px");
  const ok = el("button", "flex:2;margin:0", "✅ Continuar montagem"); ok.addEventListener("click", () => tarefa("🪄 Continuar montagem", fazMontar2));
  const nao = el("button", "flex:1;margin:0", "✖ Parar aqui"); nao.title = "A sequência fica cortada e com trilha; os b-rolls sugeridos continuam na aba Vídeos";
  nao.addEventListener("click", () => { montarPend = null; box.style.display = "none"; box.innerHTML = ""; log("Montagem parada no plano. Os b-rolls sugeridos estão na aba 🎬 Vídeos.", "aviso"); });
  if ($("mx_leg").checked) {
    const tx = el("button", "flex:1.4;margin:0", ed && ed.previa ? "📝 Texto conferido ✓" : "📝 Conferir o texto");
    tx.title = "Abre a transcrição na aba 💬 Legendas pra você corrigir antes da legenda ser gerada. Depois volte aqui e clique em Continuar.";
    tx.addEventListener("click", () => tarefa("Conferir o texto", async () => { await conferirTexto(); log("Corrigiu? Volte na aba ✂️ Corte e clique em ✅ Continuar montagem.", "aviso"); }));
    bt.appendChild(ok); bt.appendChild(tx); bt.appendChild(nao);
  } else { bt.appendChild(ok); bt.appendChild(nao); }
  box.appendChild(bt);
}
$("bMontar").addEventListener("click", () => tarefa("🪄 Montar edição", fazMontar));
