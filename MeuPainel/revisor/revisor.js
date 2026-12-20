// revisor/revisor.js — janela "Feital Revisor": mostra o que o painel Feital Studio achou na timeline e pede pra ele aplicar.
// Não mexe na timeline sozinha: tudo passa por partes/revisor-ponte.js, no painel principal.
(() => {
  const $ = (id) => document.getElementById(id), cep = window.__adobe_cep__, PAINEL = "br.feital.meupainel.painel";
  const OPCOES = ["rv_ritmo", "rv_gancho", "rv_trans", "rv_ritmoOn", "rv_selos", "rv_prob", "rv_copia", "rv_chaves", "rv_auto"], ORDEM = ["Avatar", "Imagem", "Corte", "Transições", "Som", "Selos", "Legenda", "Outros"];
  let est = null, seqAberta = null, filtro = "", chegou = 0, abri = false, desenhado = "";
  const nasceu = Date.now();
  const pede = (cmd, x) => { try { cep.dispatchEvent({ type: "feital.revisor.pede", scope: "APPLICATION", appId: "PPRO", extensionId: "br.feital.meupainel.revisor", data: JSON.stringify({ cmd, ...x }) }); } catch (e) {} };
  const jsx = (c) => new Promise((ok) => cep.evalScript(c, (r) => { try { ok(JSON.parse(r)); } catch (e) { ok({ ok: false }); } }));
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const SVG = "http://www.w3.org/2000/svg";
  const ic = (n) => { const s = document.createElementNS(SVG, "svg"), u = document.createElementNS(SVG, "use"); s.setAttribute("class", "i"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-" + n); s.appendChild(u); return s; };
  const tc = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"), hora = (q) => { const d = new Date(q); return d.getHours() + "h" + String(d.getMinutes()).padStart(2, "0"); };
  const ha = (q) => { const s = Math.max(0, Math.round((Date.now() - q) / 1000)); return s < 60 ? "há " + s + " s" : s < 3600 ? "há " + Math.floor(s / 60) + " min" : "às " + hora(q); };
  const abrePainel = () => { try { cep.requestOpenExtension(PAINEL, ""); } catch (e) {} };
  const ligado = () => !!est && Date.now() - chegou < 9000, aMesma = () => !!(est && est.rev && seqAberta && est.rev.seq === seqAberta.nome);
  const lista = () => (aMesma() ? est.rev.sug : []), prontos = () => lista().filter((x) => x.marcado && !x.mao);

  function marca(ks, on) { const s = new Set(ks); for (const x of est.rev.sug) if (s.has(x.k)) x.marcado = on; pede("marcar", { ks, on }); desenha(); }
  // os pontos do mesmo plano parado viram uma linha só
  function junta(l) {
    const s = [], porSeg = new Map();
    for (const x of l) { const j = x.seg != null && porSeg.get(x.seg); if (j) j.itens.push(x); else { const n = { ...x, itens: [x] }; s.push(n); if (x.seg != null) porSeg.set(x.seg, n); } }
    return s;
  }
  function achado(x) {
    const ks = x.itens.map((i) => i.k), n = ks.length, tempos = x.itens.map((i) => tc(i.t)), dize = n === 1 ? x.detalhe : n + " pontos pra trocar ou dar zoom: " + tempos.slice(0, 6).join(", ") + (n > 6 ? "…" : "") + ".";
    const d = el("div", "achado" + (x.mao ? " mao" : "")), corpo = el(x.mao ? "div" : "label", "corpo"), h = el("strong", "", x.titulo), p = el("p"), id = "a-" + x.k;
    if (x.mao) { h.appendChild(el("i", "", " · ajuste seu")); d.appendChild(ic("mao")); }
    else { const c = el("input"); c.type = "checkbox"; c.id = id; c.checked = x.itens.every((i) => i.marcado); c.disabled = est.ocupado; c.addEventListener("change", () => marca(ks, c.checked)); d.appendChild(c); corpo.htmlFor = id; }
    p.appendChild(el("span", "tc", tc(x.t))); p.appendChild(document.createTextNode(dize)); p.title = x.detalhe;
    corpo.appendChild(h); corpo.appendChild(p); d.appendChild(corpo);
    const ir = el("button", "icone"); ir.title = "Levar a agulha até " + tc(x.t); ir.setAttribute("aria-label", ir.title); ir.appendChild(ic("alvo"));
    ir.addEventListener("click", () => jsx("mp_irPara(" + Number(x.t) + ")")); d.appendChild(ir);
    return d;
  }
  function cartaoVazio(titulo, texto, ok, botoes = []) {
    const v = el("div", "vazio"); if (ok) { const s = el("span", "selo-ok"); s.appendChild(ic("check")); v.appendChild(s); }
    v.appendChild(el("h2", "", titulo)); v.appendChild(el("p", "", texto));
    if (botoes.length) { const a = el("div", "acoes"); for (const [txt, fn] of botoes) { const b = el("button", "btn forte", txt); b.addEventListener("click", fn); a.appendChild(b); } v.appendChild(a); }
    return v;
  }
  function desenhaLista() {
    const box = $("lista"), nav = $("filtros"), rola = document.scrollingElement.scrollTop, foco = document.activeElement && document.activeElement.id;
    box.textContent = ""; nav.textContent = "";
    if (!ligado()) return box.appendChild(cartaoVazio("Esperando o Feital Studio", "O Revisor usa o painel principal pra ler a timeline. Ele precisa estar aberto, pode ser numa aba atrás.", false, [["Abrir o Feital Studio", abrePainel]]));
    if (!seqAberta) return box.appendChild(cartaoVazio("Nenhuma sequência aberta", "Abra uma sequência na timeline pra eu conferir."));
    if (!aMesma()) return box.appendChild(est.ocupado ? cartaoVazio("Já confiro", "O Feital Studio está no meio de uma tarefa.") : cartaoVazio(est.opc.rv_auto ? "Lendo a timeline…" : "Ainda não conferi esta", est.opc.rv_auto ? "Leva alguns segundos. Pra ouvir a fala e sugerir selos, confira agora." : "Vou olhar as imagens, os cortes, as transições, os sons e a fala.", false, [["Conferir agora", () => pede("conferir")]]));
    const todos = lista();
    if (!todos.length) return box.appendChild(cartaoVazio("Nada pra arrumar", est.rev.comFala ? "Imagens, cortes, transições, sons e fala conferidos." : "Imagens, cortes, transições e sons conferidos. Pra ver os selos eu preciso ouvir a fala: use a seta lá em cima.", true, [["Ir pra Exportar", () => { pede("aba", { nome: "exp" }); abrePainel(); }]]));
    const linhas = junta(todos), grupos = ORDEM.map((g) => [g, linhas.filter((x) => x.grupo === g)]).filter(([, l]) => l.length);
    if (filtro && !grupos.some(([g]) => g === filtro)) filtro = "";
    if (grupos.length > 1) for (const [g, n] of [["", linhas.length], ...grupos.map(([g, l]) => [g, l.length])]) {
      const b = el("button", "filtro", (g || "Tudo") + " · " + n); b.id = "f-" + g; b.setAttribute("aria-pressed", String(g === filtro)); b.addEventListener("click", () => { filtro = g; desenha(); }); nav.appendChild(b);
    }
    for (const [g, l] of grupos) {
      if (filtro && g !== filtro) continue;
      const cab = el("div", "grupo"), faz = l.filter((x) => !x.mao), tudo = faz.every((x) => x.itens.every((i) => i.marcado)); cab.appendChild(el("h2", "", g));
      if (faz.length > 1) { const b = el("button", "", tudo ? "desmarcar todos" : "marcar todos"); b.id = "g-" + g; b.disabled = est.ocupado; b.setAttribute("aria-label", b.textContent + " em " + g); b.addEventListener("click", () => marca(faz.flatMap((x) => x.itens.map((i) => i.k)), !tudo)); cab.appendChild(b); }
      box.appendChild(cab); for (const x of l) box.appendChild(achado(x));
    }
    document.scrollingElement.scrollTop = rola; if (foco && $(foco)) $(foco).focus({ preventScroll: true });
  }
  function desenhaRecado() {
    const r = $("recado"), u = est && est.ultimo; r.className = "recado"; r.textContent = ""; r.hidden = true;
    if (!ligado()) return;
    if (est.ocupado) { r.hidden = false; r.textContent = !est.passo || est.passo.startsWith("—") ? est.tarefa + "…" : est.passo; return; }
    if (est.erro) { r.hidden = false; r.className = "recado erro"; r.textContent = est.erro; return; }
    if (!u || !aMesma() || u.seq !== est.rev.seq) return;
    const de = Object.entries(u.cont).map(([g, n]) => n + " em " + g.toLowerCase()).join(", ");
    r.hidden = false; r.className = "recado ok"; r.appendChild(el("b", "", u.n + (u.n === 1 ? " correção aplicada" : " correções aplicadas")));
    r.appendChild(document.createTextNode(" às " + hora(u.quando) + (de ? ": " + de : "") + "." + (u.n < u.pedidos ? " Não consegui " + (u.pedidos - u.n) + ": o motivo está no log do Feital Studio." : "")));
    if (u.copia) { const b = el("button", "", "Abrir a cópia de antes"); b.title = u.copia; b.addEventListener("click", () => pede("copia", { nome: u.copia })); r.appendChild(b); }
  }
  function tempo() { $("seqInfo").textContent = !seqAberta ? "" : (aMesma() ? "conferida " + ha(est.rev.quando) + " · " : "") + tc(seqAberta.duracao || 0); }
  function desenha() {
    const on = ligado(), oc = on && est.ocupado, auto = on && est.opc.rv_auto, n = prontos().length;
    $("seqNome").textContent = $("seqNome").title = seqAberta ? seqAberta.nome : "Nenhuma sequência"; tempo();
    for (const k of OPCOES) { const e = $(k); e.disabled = !on; if (est && (e.type === "checkbox" || document.activeElement !== e)) { if (e.type === "checkbox") e.checked = !!est.opc[k]; else e.value = est.opc[k]; } }
    $("pulso").className = "pulso" + (oc ? " vai" : auto ? " on" : "");
    $("vivoNome").textContent = oc ? "Trabalhando…" : auto ? "Conferindo em tempo real" : "Tempo real desligado";
    $("vivoInfo").textContent = auto || oc ? "confere de novo quando a timeline muda" : "use a seta pra conferir quando quiser";
    for (const id of ["bConferir", "bMarcadores", "bTirar"]) $(id).disabled = !on || oc || !seqAberta;
    if (!lista().some((x) => x.marcado)) $("bMarcadores").disabled = true;
    $("rodape").hidden = !on || !lista().some((x) => !x.mao); $("bAplicar").disabled = oc || !n;
    $("aplicarTxt").textContent = !n ? "Marque o que aplicar" : "Aplicar " + n + (n === 1 ? " correção" : " correções");
    $("dica").textContent = est && est.opc.rv_copia ? "Guardo uma cópia da sequência antes. Ctrl+Z também desfaz." : "Ctrl+Z desfaz passo a passo.";
    desenhaRecado(); desenhaLista();
  }
  // só redesenha quando algo mudou de verdade (senão a lista pisca e perde o foco)
  function seMudou() { const a = JSON.stringify([ligado(), seqAberta, est]); if (a !== desenhado) { desenhado = a; desenha(); } else tempo(); }

  cep.addEventListener("feital.revisor.estado", (ev) => {
    let d = ev.data; try { if (typeof d === "string") d = JSON.parse(d); } catch (e) { return; }
    if (d && d.opc) { est = d; chegou = Date.now(); seMudou(); }
  });
  async function volta() {
    if (document.hidden) return;
    pede("oi");
    if (!est || !est.ocupado) { const i = await jsx("mp_info()"); seqAberta = i.ok ? { nome: i.nome, duracao: i.duracao } : null; }
    if (!ligado() && !abri && Date.now() - nasceu > 9000) { abri = true; abrePainel(); }   // o painel principal não está aberto: abre uma vez só
    seMudou();
  }
  for (const k of OPCOES) $(k).addEventListener("change", () => { const e = $(k), valor = e.type === "checkbox" ? e.checked : e.value; if (est) est.opc[k] = valor; pede("opcao", { id: k, valor }); desenha(); });
  $("bAjustes").addEventListener("click", () => { const a = $("ajustes"); a.hidden = !a.hidden; $("bAjustes").setAttribute("aria-expanded", String(!a.hidden)); });
  $("bConferir").addEventListener("click", () => pede("conferir"));
  $("bMarcadores").addEventListener("click", () => pede("marcadores"));
  $("bTirar").addEventListener("click", () => pede("limparMarcadores"));
  $("bAplicar").addEventListener("click", () => { const ks = prontos().map((x) => x.k); if (ks.length) { $("bAplicar").disabled = true; pede("aplicar", { ks }); } });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pede("tchau"); else volta(); });
  window.addEventListener("beforeunload", () => pede("tchau"));
  setInterval(volta, 3000); desenha(); volta();
})();
