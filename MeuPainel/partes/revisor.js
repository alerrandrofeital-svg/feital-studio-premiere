// partes/revisor.js — Revisor: analisar a timeline
// ---------- 🔎 Revisor da timeline ----------
const RV_CAMPOS = ["rv_ritmo", "rv_gancho", "rv_trans", "rv_ritmoOn", "rv_selos", "rv_prob", "rv_fala", "rv_chaves", "rv_auto", "rv_copia"];
(function () { let o = {}; try { o = JSON.parse(localStorage.getItem("meupainel_rev") || "{}"); } catch (e) {}
  for (const k of RV_CAMPOS) if (o[k] != null) { if ($(k).type === "checkbox") $(k).checked = o[k]; else $(k).value = o[k]; } })();
for (const k of RV_CAMPOS) $(k).addEventListener("change", () => { const o = {}; for (const x of RV_CAMPOS) o[x] = $(x).type === "checkbox" ? $(x).checked : $(x).value; try { localStorage.setItem("meupainel_rev", JSON.stringify(o)); } catch (e) {} });
const RV_ICONE = { texto: "🔤", enquadre: "🖼️", transicao: "✨", som: "🔊", ritmo: "⏱️", selo: "🏷️", piscando: "⚠️", buraco: "⬛", virada: "🔁", legenda: "💬" };
const RV_COR = { texto: 4, enquadre: 4, transicao: 2, som: 6, ritmo: 3, selo: 7, piscando: 1, buraco: 1, virada: 1, legenda: 5 };   // cores dos marcadores do Premiere
const RV_CORCSS = { texto: "#ffe08a", enquadre: "#ffe08a", transicao: "#c8a6ff", som: "#8fb0ff", ritmo: "#ffb36b", selo: "#6fe3e3", piscando: "#ff7d7d", buraco: "#ff7d7d", virada: "#ff7d7d", legenda: "#e6e6e6" };
const revTextos = new Map();   // arquivo → [nota de texto, nota de verde], pra não perguntar de novo pra IA a cada conferida
let rev = null, revAss = "";   // { mapa, palavras, sug, resumo }
const chaveSug = (x) => x.tipo + "@" + x.t.toFixed(1) + (x.arq ? "@" + norm(x.arq) : "");   // texto/enquadre: o clipe certo (outro no mesmo lugar é outra sugestão)
const revFeitos = () => { try { return JSON.parse(localStorage.getItem("meupainel_rev_feitos") || "{}"); } catch (e) { return {}; } };
const guardaFeitos = (seq, lista) => { const f = revFeitos(); f[seq] = [...new Set([...(f[seq] || []), ...lista.map(chaveSug)])]; try { localStorage.setItem("meupainel_rev_feitos", JSON.stringify(f)); } catch (e) {} };
// a fala já transcrita desta sequência, sem transcrever nada (a conferida em tempo real não pode pesar)
async function falaPronta() {
  try {
    const arq = arqTransc(await jsxJson("mp_info()"), (await jsxJson("mp_clipes()")).clipes);
    const p = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, "utf8")) : [];
    return p.length && (p[0].v === 3 || (p[0].v === 2 && "chave" in p[0])) ? nucleo.tiraNaoFala(p) : [];
  } catch (e) { return []; }
}
// leve = conferida em tempo real: não liga a IA de busca só pra isso
async function analisaRevisor(palavras, { leve } = {}) {
  const mapa = await jsxJson("mp_mapaTimeline()");
  const chaves = ($("rv_chaves").value + "," + ($("l_destaques") ? $("l_destaques").value : "")).split(",").map((x) => x.trim()).filter(Boolean);
  const gancho = parseFloat($("rv_gancho").value) || 0;
  const c = cfg(), dims = {};
  for (const v of mapa.video) if (v.midia && !v.extra && !dims[v.midia] && fs.existsSync(v.midia)) dims[v.midia] = nucleo.dimensoesVideo(v.midia, c);
  // nota de "texto na tela" dos b-rolls que já estão na timeline (precisa do índice de IA)
  let textos = {}, textoForte = 0.022, verdes = {}, verdeForte = 0.03;
  if ($("rv_prob").checked && c.python && fs.existsSync(c.python)) {
    const todos = [...new Set(mapa.video.filter((v) => v.midia && !v.extra).map((v) => v.midia))], falta = leve ? todos.filter((x) => !revTextos.has(x)) : todos;
    if (falta.length && (!leve || srv)) try { const rt = await pedir({ cmd: "texto", caminhos: falta }); revTextos.forte = rt.forte; revTextos.verdeForte = rt.verdeForte; for (const x of falta) revTextos.set(x, [(rt.texto || {})[x], (rt.verde || {})[x]]); } catch (e) {}
    textoForte = revTextos.forte || textoForte; verdeForte = revTextos.verdeForte || verdeForte;
    for (const x of todos) { const [a, b] = revTextos.get(x) || []; if (a != null) textos[x] = a; if (b != null) verdes[x] = b; }
  }
  const r = nucleo.revisarTimeline(mapa, palavras, { dims, textos, textoForte, verdes, verdeForte, trans: revTransTipos, transCada: revTransCada, maxPlano: parseFloat($("rv_ritmo").value) || 4.5, gancho, maxGancho: 3, chaves,
    tipos: { transicoes: $("rv_trans").checked, ritmo: $("rv_ritmoOn").checked, selos: $("rv_selos").checked, problemas: $("rv_prob").checked } });
  // avatar que ainda não chegou (trechos reservados): a entrada e a saída dele também ganham transição, como no plano.
  // Só flash/luz, que são clipes por cima; os outros tipos precisam do clipe do avatar na timeline.
  const res = avReserva(mapa.nome);
  if (res.length && $("rv_trans").checked) {
    const t = nucleo.revisarTimeline(nucleo.mapaComAvatar(mapa, res), palavras, { trans: revTransTipos, transCada: revTransCada, tipos: { transicoes: true, ritmo: false, selos: false, problemas: false } }).sug.filter((x) => x.tipo === "transicao");
    if (t.every((x) => x.trans === "flash" || x.trans === "luz")) r.sug = [...r.sug.filter((x) => x.tipo !== "transicao"), ...t].sort((a, b) => a.t - b.t);
  }
  const feitos = new Set(revFeitos()[mapa.nome] || []);
  r.sug = r.sug.filter((x) => !feitos.has(chaveSug(x)));
  // tela preta que é o lugar do avatar (HeyGen ainda não chegou): avisa, mas não tapa com b-roll
  r.sug = nucleo.separaReserva(r.sug, avReserva(mapa.nome));
  // avatar em vai-e-volta (Dream Face) com a virada à mostra. Não passa pelos "feitos": se o b-roll sair dali, avisa de novo
  if ($("rv_prob").checked) {
    const vir = await viradasSeq({ mapa, leve });
    for (const v of nucleo.viradasVisiveis(mapa, vir.viradas, { voltas: vir.voltas })) r.sug.push({ tipo: "virada", marcado: true, t: v.t, ini: v.ini, dur: v.dur, titulo: v.volta ? "Loop: avatar anda pra trás por " + v.dur.toFixed(1) + " s" : "Loop do avatar aparecendo",
      detalhe: (v.volta ? "" : v.forca < 1.6 ? "Ele está quase parado, então aparece pouco. " : "O movimento se desfaz de trás pra frente. ") + "Cubro com b-roll de " + fmt(v.ini) + " a " + fmt(v.ini + v.dur) + "." });
    r.sug.sort((a, b) => a.t - b.t);
  }
  const desmarcadas = new Set(rev ? rev.sug.filter((x) => !x.marcado).map(chaveSug) : []);
  for (const x of r.sug) if (desmarcadas.has(chaveSug(x))) x.marcado = false;
  rev = { mapa, palavras, sug: r.sug, resumo: r.resumo, quando: Date.now() };
  try { revAss = (await jsxJson("mp_assinaturaTimeline()")).ass; } catch (e) {}
  desenhaRev();
  return r;
}
// medidor da meta ⅓ avatar / ⅓ b-roll / ⅓ cartões, com os trechos longos sem cartão nenhum
function medidorTercos(m) {
  const d = document.createElement("div"); d.style.cssText = "margin:6px 0 8px";
  if (!m.total) return d;
  const PARTES = [["avatar", "👤 Avatar", "#8c51ff"], ["broll", "🎞️ B-roll", "#516fff"], ["cartoes", "🃏 Cartões", "#f08c00"]];
  const barra = document.createElement("div"); barra.style.cssText = "display:flex;height:12px;border-radius:6px;overflow:hidden;background:#333;position:relative";
  for (const [k, , cor] of PARTES) { const s = document.createElement("div"); s.style.cssText = "width:" + m.pct[k] + "%;background:" + cor; barra.appendChild(s); }
  for (const x of [33.3, 66.6]) { const t = document.createElement("div"); t.style.cssText = "position:absolute;top:0;bottom:0;left:" + x + "%;width:1px;background:rgba(255,255,255,.7)"; barra.appendChild(t); }
  const leg = document.createElement("small"); leg.style.cssText = "display:block;margin-top:3px";
  leg.textContent = PARTES.map(([k, nome]) => nome + " " + m.pct[k] + "%").join(" · ") + "  (meta: ⅓ cada)";
  const longe = PARTES.map(([k, nome]) => [nome, m.pct[k] - 33]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  const dica = document.createElement("small"); dica.className = "fraco"; dica.style.display = "block";
  dica.textContent = Math.abs(longe[1]) <= 8 ? "Bem equilibrado 🎉" : longe[0].replace(/^\S+ /, "") + (longe[1] > 0 ? " sobrando " : " faltando ") + Math.abs(longe[1]) + " pontos." + (m.buracos.length ? " Trechos longos sem cartão:" : "");
  d.appendChild(barra); d.appendChild(leg); d.appendChild(dica);
  if (m.buracos.length) { const l = document.createElement("div"); l.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;margin-top:3px";
    for (const b of m.buracos.slice(0, 12)) { const w = document.createElement("span"); w.appendChild(botaoTempo(b.ini)); const sm = document.createElement("small"); sm.textContent = b.dur.toFixed(0) + " s"; w.appendChild(sm); l.appendChild(w); }
    if (m.buracos.length > 12) { const sm = document.createElement("small"); sm.textContent = "+" + (m.buracos.length - 12); l.appendChild(sm); }
    d.appendChild(l);
    const bt = document.createElement("button"); bt.style.cssText = "margin-top:5px"; bt.textContent = "✨ Sugerir animações nesses trechos";
    bt.title = "Abre a ferramenta Animações (Feital Pop) só com sugestões dentro dos trechos sem cartão";
    bt.addEventListener("click", () => tarefa("Sugerir animações nos trechos sem cartão", async () => {
      const n = await popSugerir({ so: m.buracos.map((b) => [b.ini, b.fim]) });
      if (window.mpAbrirAba) window.mpAbrirAba("pop");
      if (!n) log("A fala desses trechos não tem palavra de tema, número, lista nem CTA. Ali vale um cartão feito à mão.", "aviso");
    }));
    d.appendChild(bt); }
  d.title = "Em cada instante conta o que aparece por cima: cartão/selo/animação, senão b-roll, senão o avatar. Legenda e flash não contam.";
  return d;
}
function desenhaRev() {
  const box = $("rv_lista"); box.innerHTML = "";
  if (!rev) { $("rv_acoes").style.display = "none"; return; }
  const r = document.createElement("div"); r.className = "resumo";
  const cont = {}; for (const x of rev.sug) cont[x.tipo] = (cont[x.tipo] || 0) + 1;
  r.textContent = rev.resumo.planos + " plano(s) · média " + (rev.resumo.media || 0).toFixed(1) + " s por plano" + (rev.resumo.criativos > 1 ? " · " + rev.resumo.criativos + " criativos" : "") +
    " · " + (rev.sug.length ? rev.sug.length + " sugestão(ões): " + Object.keys(cont).map((k) => RV_ICONE[k] + " " + cont[k]).join("  ") : "nada a sugerir 🎉");
  box.appendChild(r);
  try { box.appendChild(medidorTercos(nucleo.medirTercos(nucleo.mapaComAvatar(rev.mapa, avReserva(rev.mapa.nome))))); } catch (e) {}
  rev.sug.forEach((x) => {
    const d = document.createElement("label"); d.className = "check take"; d.title = x.detalhe;
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = x.marcado;
    cb.addEventListener("change", () => { x.marcado = cb.checked; });
    const sp = document.createElement("span");
    const b = document.createElement("b"); b.textContent = RV_ICONE[x.tipo] + " " + x.titulo; b.style.color = RV_CORCSS[x.tipo];
    const sm = document.createElement("small"); sm.className = "fraco"; sm.style.display = "block"; sm.textContent = x.detalhe;
    sp.appendChild(botaoTempo(x.t)); sp.appendChild(b); sp.appendChild(sm);
    sp.addEventListener("click", (e) => { e.preventDefault(); jsx("mp_irPara(" + x.t + ")"); });
    d.appendChild(cb); d.appendChild(sp); box.appendChild(d);
  });
  $("rv_acoes").style.display = rev.sug.length ? "block" : "none";
}
const fazRevisar = async (opc = {}) => {
  let palavras = [];
  if ($("rv_fala").checked) {
    try { palavras = (await falaDaSequencia(cfg())).palavras || []; }
    catch (e) { log("Sem a fala (" + e.message + "). Sigo só com a timeline: selos ficam de fora.", "aviso"); }
  }
  const r = await analisaRevisor(palavras);
  log("Timeline lida: " + r.resumo.planos + " plano(s), " + r.sug.length + " sugestão(ões). Clique numa linha pra ir até o ponto; desmarque o que não quiser e clique em 📍 Marcar na timeline.", "ok");
};
$("bRevisar").addEventListener("click", () => tarefa("Revisor da timeline", () => fazRevisar()));
$("bRevMarcar").addEventListener("click", () => tarefa("Marcar sugestões", async () => {
  if (!rev) throw new Error("Clique em Analisar a timeline primeiro.");
  const l = rev.sug.filter((x) => x.marcado).map((x) => ({ t: x.t, dur: x.dur || 0, nome: x.titulo, coment: x.detalhe, cor: RV_COR[x.tipo] }));
  if (!l.length) throw new Error("Nenhuma sugestão marcada.");
  const r = await jsxJson("mp_marcarRevisor(" + str(JSON.stringify(l)) + ")");
  log(r.feitos + " marcador(es) na timeline" + (r.tirados ? " (troquei os " + r.tirados + " antigos do Revisor)" : "") + ". Roxo = transição, laranja = ritmo, ciano = selo, azul = som, vermelho = problema.", "ok");
  for (const e of r.erros || []) log("  " + e, "aviso");
  try { revAss = (await jsxJson("mp_assinaturaTimeline()")).ass; } catch (e) {}
}));
$("bRevLimpar").addEventListener("click", () => tarefa("Tirar marcadores do Revisor", async () => {
  const r = await jsxJson("mp_limparRevisor()");
  log(r.tirados + " marcador(es) do Revisor tirado(s). Os seus marcadores continuam lá.", "ok");
}));

// b-roll pela fala de cada janela {ini, d}: busca no índice, pula o que já está em "usados" (nome do arquivo), entra preenchendo a tela
async function brollsPara(janelas, usados, c, info) {
  const lista = [], ideias = nucleo.lerIdeias(c.ideias);
  if (!srv) log("Carregando a IA de busca (uns segundos)…");
  for (const [k, j] of janelas.entries()) {
    const texto = (rev ? rev.palavras : []).filter((p) => p.t >= j.ini - 0.2 && p.t < j.ini + j.d).map((p) => p.bruto || p.palavra).join(" ");
    const ideia = nucleo.ideiaPara(texto, ideias, k), q = ideia ? ideia.q : nucleo.consultaDe(texto || "pessoa");
    const ops = await opcoesPara({ q, dur: j.d, pasta: ideia ? ideia.pasta : "" }, new Set(), 40);
    const op = ops.find((o) => !usados.has(norm(o.caminho)));
    if (!op) { log("  " + fmt(j.ini) + ": nada no índice para \"" + q + "\"", "aviso"); continue; }
    usados.add(norm(op.caminho));
    lista.push({ arquivo: op.caminho, t: +j.ini.toFixed(3), dur: +j.d.toFixed(3), ini: iniDo(op, j.d), escala: nucleo.escalaCobre(nucleo.dimensoesVideo(op.caminho, c), info.largura, info.altura) });
    log("  " + fmt(j.ini) + " \"" + q + "\" → " + path.basename(op.caminho));
  }
  return lista;
}

let revTransTipos = null;   // tipos de transição que o Revisor reveza (o 🪄 Montar edição escolhe pelo estilo)
