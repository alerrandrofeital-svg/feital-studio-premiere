// partes/revisor-aplicar.js — Revisor: aplicar o que foi aprovado
// ---------- ✅ aplicar o que foi aprovado ----------
const fazRevAplicar = async (opc = {}) => {
  if (!rev) throw new Error("Clique em Analisar a timeline primeiro.");
  const c = cfg(), info = await jsxJson("mp_info()");
  if (info.nome !== rev.mapa.nome) throw new Error("A sequência aberta mudou (" + info.nome + "). Analise de novo.");
  const sel = rev.sug.filter((x) => x.marcado), de = (t) => sel.filter((x) => x.tipo === t && !x.aviso), feitos = [];
  if (!sel.length) throw new Error("Nenhuma sugestão marcada.");
  let copia = "";
  if ($("rv_copia").checked) { const cp = await jsxJson("mp_copiaSeguranca()"); copia = cp.nome; log("Cópia de segurança: \"" + cp.nome + "\" (no painel Projeto).", "ok"); }
  const sfx = [];   // {arquivo, t} — todos os sons entram juntos no fim
  // 0) enquadramento: escala que preenche o quadro
  const enq = de("enquadre");
  if (enq.length) {
    const r = await jsxJson("mp_escalaClipes(" + str(JSON.stringify(enq.map((x) => ({ tr: x.tr, ini: x.ini, escala: x.escala })))) + ")");
    log(r.feitos + " clipe(s) reenquadrado(s) pra preencher a tela", "ok");
    for (const e of r.erros || []) log("  " + e, "aviso");
    feitos.push(...enq);
  }
  // 1) telas pretas → b-roll do índice, em pedaços de até 4 s; b-roll com texto na tela → troca por outro (mesmo lugar e trilha)
  const telas = sel.filter((x) => (x.tipo === "buraco" && x.tela) || x.tipo === "virada"), comTexto = de("texto");
  if (comTexto.length && (!c.python || !c.indice || !fs.existsSync(c.python))) log("B-roll com texto: " + IA_AUSENTE, "aviso");
  else if (comTexto.length) {
    await atualizaUsadosSeq();
    const r0 = await jsxJson("mp_tirarClipes(" + str(JSON.stringify(comTexto.map((x) => ({ tr: x.tr, ini: x.ini })))) + ")");
    for (const e of r0.erros || []) log("  " + e, "aviso");
    const fps = info.fps || 30, qa = (v) => Math.round(v * fps) / fps;
    const porTrilha = {};
    for (const x of comTexto) (porTrilha[x.tr] = porTrilha[x.tr] || []).push({ ini: qa(x.ini), d: qa(x.fim) - qa(x.ini) });
    const usadosT = new Set([...usadosSeq, ...rev.mapa.video.filter((v) => v.midia).map((v) => norm(v.midia))]);
    for (const [tri, jan] of Object.entries(porTrilha)) {
      const lista = await brollsPara(jan, usadosT, c, info);
      if (!lista.length) continue;
      const r = await jsxJson("mp_colocarBrolls(" + str(JSON.stringify(lista)) + ", " + tri + ")");
      log(r.colocados + " b-roll(s) com texto trocado(s) por outro sem texto (V" + r.trilha + ")", "ok");
      for (const e of r.erros || []) log("  " + e, "aviso");
      registraUso(lista.map((x) => x.arquivo));
    }
    feitos.push(...comTexto);
  }
  if (telas.length) {
    if (!c.python || !c.indice || !fs.existsSync(c.python)) log("Telas pretas e voltas do avatar: " + IA_AUSENTE, "aviso");
    else {
      if (!srv) log("Carregando a IA de busca (uns segundos)…");
      await atualizaUsadosSeq();
      // o que já está na sequência (caminho normalizado) não entra de novo
      const usados = new Set([...usadosSeq, ...rev.mapa.video.filter((v) => v.midia).map((v) => norm(v.midia))]), jan = [];
      for (const x of telas) {
        // pedaços em quadros inteiros (sem sobrar 1 quadro preto entre um e outro)
        const fps = info.fps || 30, qa = (v) => Math.round(v * fps) / fps, n = Math.max(1, Math.ceil(x.dur / 4));
        const de0 = x.tipo === "virada" ? x.ini : x.t, bordas = Array.from({ length: n + 1 }, (_, k) => qa(de0 + (x.dur * k) / n));
        for (let k = 0; k < n; k++) jan.push({ ini: bordas[k], d: +(bordas[k + 1] - bordas[k]).toFixed(4) });
      }
      const lista = await brollsPara(jan, usados, c, info);
      if (lista.length) {
        const tri = parseInt($("r_trilha").value, 10);
        const r = await jsxJson("mp_colocarBrolls(" + str(JSON.stringify(lista)) + ", " + tri + ")");
        log(r.colocados + " b-roll(s) nas telas pretas e nas voltas do avatar (V" + r.trilha + ")" + (r.pulados ? ", " + r.pulados + " pulado(s)" : ""), "ok");
        for (const e of r.erros || []) log("  " + e, "aviso");
        registraUso(lista.map((x) => x.arquivo)); feitos.push(...telas);
      }
    }
  }
  // 2) planos parados → punch-in que segura até o próximo ponto (alterna fecha/abre dentro do mesmo plano)
  const ritmo = de("ritmo").sort((a, b) => a.t - b.t);
  if (ritmo.length) {
    const pontos = [], porSeg = {};
    for (const x of ritmo) (porSeg[x.seg] = porSeg[x.seg] || []).push(x);
    for (const l of Object.values(porSeg)) l.forEach((x, k) => { if (k % 2 === 0) pontos.push({ t: x.t, ate: l[k + 1] ? l[k + 1].t : x.ate, m: x.avatar ? 1.12 : 1.1 }); });
    const r = await jsxJson("mp_zoomPontos(" + str(JSON.stringify(pontos)) + ")");
    log(r.feitos + " punch-in(s) nos planos parados (Transformar, sem mexer nas chaves que já existiam)", "ok");
    for (const e of r.erros || []) log("  " + e, "aviso");
    feitos.push(...ritmo);
  }
  // 3) transições (efeito nos dois lados do corte) + whoosh no pico
  const trans = de("transicao");
  if (trans.length) {
    const fx = trans.filter((x) => x.trans !== "luz" && x.trans !== "flash").map((x) => ({ t: x.t, tipo: x.trans, d: revTransDur }));
    if (fx.length) { const r = await jsxJson("mp_transicoes(" + str(JSON.stringify(fx)) + ")"); log(r.feitos + " transição(ões) nos clipes", "ok"); for (const e of r.erros || []) log("  " + e, "aviso"); }
    await sobreposicoesTransicao(trans, c, info);
    const kit = kitAtual(c);
    for (const x of trans) sfx.push(...sonsTrans(x.trans, c, x.t, kit));
    feitos.push(...trans);
  }
  for (const x of de("som")) { const l = sonsTrans("deslize", c, x.t); if (l.length) { sfx.push(...l); feitos.push(x); } }
  // 4) selos: renderiza tudo de uma vez e põe numa trilha nova no topo, com ding (número) ou pop (palavra)
  const selos = de("selo");
  if (selos.length) {
    if (!c.hyperframes || !fs.existsSync(c.hyperframes)) log("Selos: não achei o HyperFrames (" + c.hyperframes + ").", "aviso");
    else {
      const pasta = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "selos"); fs.mkdirSync(pasta, { recursive: true });
      const t0 = Date.now();
      // com legenda na tela, o selo sobe (não briga com ela)
      const temLeg = rev.mapa.video.some((v) => /legenda/i.test((v.nome || "") + " " + (v.midia || "")) && selos.some((x) => { const a = x.t + 0.03, b = x.t + nucleo.durSelo(x) - 0.03; return v.ini < b && v.fim > a; }));   // tempo real do selo, sem a folga
      log("  " + (temLeg ? "Tem legenda embaixo de algum selo: os selos sobem pro alto da tela." : "Nenhuma legenda embaixo dos selos: eles ficam no centro."));
      const pecas = await nucleo.renderizarSelos({ selos, largura: info.largura, altura: info.altura, fps: info.fps, pasta, cfg: c, log, topo: temLeg ? 27 : 66 });
      log("  render dos selos pronto em " + Math.round((Date.now() - t0) / 1000) + " s", "ok");
      const tt = await jsxJson("mp_trilhaTopo()");
      const r = await jsxJson("mp_colocarVideos(" + str(JSON.stringify(pecas)) + ", " + (tt.trilha - 1) + ", \"Selos\")");
      log(r.colocados + " selo(s) na V" + r.trilha + (tt.criada ? " (trilha nova)" : ""), "ok");
      for (const e of r.erros || []) log("  " + e, "aviso");
      for (const x of selos) { const a = (/\b(reais|real|dinheiro)\b|r\$/i.test(x.texto || "") && somBanco("dinheiro")) || path.join(c.pastaSfx || "", x.num ? "ding.wav" : "pop.wav"); if (fs.existsSync(a)) sfx.push({ arquivo: a, t: x.t + 0.05 }); }   // valor em reais = som de dinheiro
      feitos.push(...selos);
    }
  }
  // 5) sons (whoosh no pico do corte, ding/pop no selo)
  if (sfx.length) {
    const pico = await sonsNoPico(sfx.filter((x) => x.pico), c), resto = await prepLista(sfx.filter((x) => !x.pico).map(({ arquivo, t }) => ({ arquivo, t })), c);
    if (sfx.some((x) => x.camada > 0)) await jsxJson("mp_garanteAudio(" + (c.trilha + 2) + ")");   // reforço (impacto) numa trilha embaixo
    const r = await jsxJson("mp_inserir(" + str(JSON.stringify([...pico, ...resto])) + ", " + c.trilha + ", \"SFX\", true)");
    log(r.inseridos + " som(ns) na A" + (c.trilha + 1) + " (whoosh nas transições, ding/pop nos selos)", "ok");
  }
  const manuais = sel.filter(soAviso);
  if (manuais.length) log(manuais.length + " sugestão(ões) ficam com você (cortes piscando, buracos de quadros, legenda): são ajustes de corte que o painel não faz sozinho.", "aviso");
  guardaFeitos(rev.mapa.nome, feitos);
  try { await jsxJson("mp_limparRevisor()"); } catch (e) {}
  await analisaRevisor(rev.palavras);
  log("Pronto: " + feitos.length + " sugestão(ões) aplicadas. Ctrl+Z desfaz passo a passo" + ($("rv_copia").checked ? ", e a cópia de segurança está no painel Projeto" : "") + ".", "ok");
  return { feitos, copia };
};
$("bRevAplicar").addEventListener("click", () => tarefa("Aplicar sugestões do Revisor", () => fazRevAplicar()));
// "tempo real": a cada 5 s compara a impressão digital da timeline e reanalisa se mudou (sem transcrever de novo)
let revLendo = false;
setInterval(async () => {
  if (revLendo) return;
  const naAba = rev && $("aba-rev").classList.contains("on"); if (!$("rv_auto").checked || ocupado || (!naAba && !janelaRevisor())) return;
  let a = ""; try { a = (await jsxJson("mp_assinaturaTimeline()")).ass; } catch (e) { return; }
  if (!a || a === revAss) return;
  revLendo = true;
  try {
    const mesma = rev && revAss.split("|")[0] === a.split("|")[0], pronta = await falaPronta();   // outra sequência: a fala de antes não serve
    if (ocupado) return;
    const r = await analisaRevisor(pronta.length || !mesma ? pronta : rev.palavras, { leve: true }); if (naAba) log("🔎 Timeline mudou: " + r.sug.length + " sugestão(ões) agora.", "fraco");
  } catch (e) { revAss = a; } finally { revLendo = false; }
}, 5000);
