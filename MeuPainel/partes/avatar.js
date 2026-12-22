// partes/avatar.js — pintar a seleção e trechos do avatar
// ---------- 🎨 pintar a seleção (cor que o painel consegue ler) ----------
$("bPintarSel").addEventListener("click", () => tarefa("Pintar a seleção", async () => {
  const cor = parseInt($("l_cor").value, 10), sel = await jsxJson("mp_selecaoTrechos()");
  if (!sel.trechos.length) throw new Error("Nenhum clipe selecionado. Selecione os clipes na timeline (Ctrl+clique) e tente de novo.");
  const fps = (await jsxJson("mp_info()")).fps || 30, q = (x) => Math.round(x * fps) / fps;
  const tr = sel.trechos.map((t) => ({ ini: q(t.ini), fim: q(t.fim) })).filter((t) => t.fim > t.ini);
  const r = await jsxJson("mp_pintarTrechos(" + str(JSON.stringify(tr)) + ", " + cor + ", -1)");
  log(tr.length + " trecho(s) pintado(s) de " + (CORES_ROT[cor] || "cor " + cor) + " (" + r.pedacos + " pedaço(s) na V1/A1). Agora a legenda, o b-roll e a exportação por cor enxergam essa cor.", "ok");
  for (const e of r.erros || []) log("  " + e, "aviso");
}));

// ---------- 🎭 trechos do avatar (HeyGen) ----------
(function () { try { const v = localStorage.getItem("meupainel_avcob"); if (v) $("v_cob").value = v; } catch (e) {} })();
$("v_cob").addEventListener("change", () => { try { localStorage.setItem("meupainel_avcob", $("v_cob").value); } catch (e) {} if (av && av.tipo !== "dream") { marcaAv(!av.porIA && av.E != null); desenhaAv(); } });
(function () { try { const v = localStorage.getItem("meupainel_avmeta"); if (v) $("v_meta").value = v; } catch (e) {} })();
$("v_meta").addEventListener("change", () => { try { localStorage.setItem("meupainel_avmeta", $("v_meta").value); } catch (e) {} if (av && av.tipo === "dream") { marcaAv(!av.porIA && av.E != null); desenhaAv(); } });
let av = null; // { palavras, secoes, blocos, lista, info, arq, E (vetores das frases p/ a IA) }
// 🤖 sugestão aprendida com os seus criativos (avatar-modelo.json): "% avatar" ao lado de cada frase
let avModelo = null;
function aplicaIA() {
  if (!av || !av.E || av.E.length !== av.lista.length || !avModelo) return;
  const p = nucleo.probAvatar(av.lista, av.E, av.blocos, avModelo);
  av.lista.forEach((x, i) => { x.ia = p[i]; });
}
// monta a lista e marca: pela IA quando ela está no ar; senão pelas regras
function marcaAv(pelasRegras) {
  const dream = av.tipo === "dream", meta = parseFloat($("v_meta").value), cobertura = dream ? meta : parseFloat($("v_cob").value);
  const mao = new Map((av.lista || []).filter((x) => x.mao != null).map((x) => [x.ini, x.mao]));   // o que você marcou à mão continua valendo
  av.lista = nucleo.trechosAvatar(av.palavras, { secoes: av.secoes, blocos: av.blocos, cobertura });
  av.pedacos = av.lista.map((x) => x.texto);   // o que a IA lê; a lista na tela mostra as frases inteiras
  aplicaIA(); av.lista = nucleo.juntarPedacos(av.lista); const fora = foraAv();
  if (fora.length) { nucleo.marcaLimpos(av.lista, fora); for (const x of av.lista) if (semPedaco(x)) x.marcado = false; }
  av.porIA = !pelasRegras && nucleo.marcarPelaIA(av.lista, cobertura);
  for (const x of av.lista) if (mao.has(x.ini)) x.marcado = x.mao = mao.get(x.ini);
  if (dream) nucleo.completarMeta(av.lista, { meta, blocos: av.blocos, medir: () => trechosAv() });
  nucleo.desmarcaSobras(av.lista, trechosAv());
}
const trechosAv = () => nucleo.semLascas(nucleo.limpaTrechos(nucleo.segmentosAvatar(av.lista, { blocos: av.blocos }), foraAv()), foraAv());
async function iaAvatar() {
  if (!avModelo) avModelo = JSON.parse(fs.readFileSync(path.join(DIR, "avatar-modelo.json"), "utf8"));
  const r = await pedir({ cmd: "frases", textos: av.pedacos });
  av.E = r.vet; marcaAv();
}
// que avatar é este? Dream Face = vídeo inteiro já na V1 (tem loop); HeyGen = gerado depois, só nos trechos escolhidos
async function poeTipoAv(tipo) {
  av.tipo = tipo;
  av.vir = tipo === "heygen" ? null : await viradasSeq({ folga: 0.75 });
}
function seletorTipo(box) {
  const l = document.createElement("select"); l.title = "Que avatar é este?"; l.style.marginBottom = "4px";
  for (const [v, t] of [["dream", "Dream Face: o avatar inteiro já está na V1"], ["heygen", "HeyGen: vou gerar só os trechos escolhidos"]]) { const o = document.createElement("option"); o.value = v; o.textContent = t; l.appendChild(o); }
  l.value = av.tipo;
  l.addEventListener("change", () => tarefa("Trocar o tipo de avatar", async () => {
    const eraRegra = !av.porIA && av.E != null;
    await poeTipoAv(l.value); marcaAv(eraRegra);
    if (av.aoTrocar) av.aoTrocar(av.tipo);
    desenhaAv();
  }));
  box.appendChild(l);
  // quanto de avatar: no Dream Face é a meta (já sem loop); no HeyGen, o máximo
  const orig = $(av.tipo === "dream" ? "v_meta" : "v_cob"), q = document.createElement("select"); q.title = orig.title; q.style.marginBottom = "4px"; q.innerHTML = orig.innerHTML; q.value = orig.value;
  q.addEventListener("change", () => { orig.value = q.value; orig.dispatchEvent(new Event("change")); });
  box.appendChild(q);
}
function desenhaAv() {
  const box = $("v_res"); box.innerHTML = "";
  if (!av) { $("v_acoes").style.display = "none"; return; }
  seletorTipo(box);
  const segs = trechosAv(), durAv = segs.reduce((a, x) => a + x.fim - x.ini, 0);
  const r = document.createElement("div"); r.className = "resumo";
  r.textContent = "Rosa = avatar aparece: " + segs.length + " trecho(s), " + durAv.toFixed(1) + " s" + (av.blocos.length > 1 ? " em " + av.blocos.length + " criativos" : "") + ". O resto vira b-roll.";
  if (av.tipo === "dream") {
    const ps = nucleo.parteAvatar(av.lista, segs, av.blocos), tot = ps.reduce((a, p) => a + p.total, 0), pct = Math.round(100 * durAv / tot), meta = Math.round(100 * parseFloat($("v_meta").value));
    r.textContent = "Avatar " + pct + "% · b-roll " + (100 - pct) + "%  (" + segs.length + " trechos em rosa, " + durAv.toFixed(1) + " s, sem loop)";
    const baixo = ps.filter((p) => p.parte < meta / 100 - 0.05);
    if (baixo.length) { const s = document.createElement("small"); s.style.display = "block"; s.textContent = (ps.length > 1 ? "Criativo " + baixo.map((p) => p.bloco + 1 + " (" + Math.round(100 * p.parte) + "%)").join(", ") + " ficou" : "Ficou") + " abaixo dos " + meta + "%: " + (av.lista.some((x) => x.mao === false) ? "conta o que você desmarcou e os loops." : "o resto tem loop ou sobra menos de 2 s limpos."); r.appendChild(s); }
  }
  box.appendChild(r);
  if (av.lista.some((x) => x.ia != null)) {
    const ri = document.createElement("small"); ri.className = "desc";
    ri.textContent = av.porIA ? "🤖 Marcado pela IA treinada nos seus criativos (ela acerta mais que as regras, mas erra também: passe o olho). O % é a chance de cada frase ser avatar." : "📏 Marcado pelas regras (fala de si, fala com você, chamada). O % é a opinião da IA.";
    const bi = document.createElement("button"); bi.textContent = av.porIA ? "📏 Marcar pelas regras" : "🤖 Marcar pela IA"; bi.style.marginTop = "4px";
    bi.addEventListener("click", () => { marcaAv(av.porIA); desenhaAv(); });
    box.appendChild(ri); box.appendChild(bi);
  }
  let ultimo = "";
  av.lista.forEach((x) => {
    const cab = (av.blocos.length > 1 ? "Criativo " + (x.bloco + 1) + " · " : "") + (x.secao || "");
    if (cab && cab !== ultimo) { const h = document.createElement("small"); h.className = "desc"; h.style.marginTop = "6px"; h.style.color = "#c8b1ff"; h.textContent = cab; box.appendChild(h); ultimo = cab; }
    const d = document.createElement("label"); d.className = "check take";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = x.marcado;
    cb.addEventListener("change", () => { x.marcado = cb.checked; x.mao = cb.checked; x.curta = false; desenhaAv(); });
    const sp = document.createElement("span"); sp.appendChild(botaoTempo(x.ini)); sp.appendChild(document.createTextNode(x.texto + (x.motivo ? "  · " + x.motivo : "")));
    if (x.marcado) sp.style.color = "#ff9ad5";
    // o loop só é assunto da frase quando muda a escolha: combinava com o avatar, mas cai num loop
    if (x.virada && foraAv().length && (x.marcado || (x.ia >= 0.5 && semPedaco(x)))) { const v = document.createElement("small"); v.className = "fraco"; v.style.display = "block"; v.textContent = semPedaco(x) ? "🔁 combina com o avatar, mas cai num loop: ficou pro b-roll" : "🔁 tem loop num pedaço: o b-roll cobre só ele"; sp.appendChild(v); }
    if (x.meta && x.marcado && x.mao == null) { const m = document.createElement("small"); m.className = "fraco"; m.style.display = "block"; m.textContent = "＋ entrou pra chegar na porcentagem"; sp.appendChild(m); }
    if (x.curta && !x.marcado) { const c = document.createElement("small"); c.className = "fraco"; c.style.display = "block"; c.textContent = "menos de 2 s sozinho: ficou pro b-roll"; sp.appendChild(c); }
    if (x.ia != null) { const b = document.createElement("b"); b.textContent = "  🤖 " + Math.round(100 * x.ia) + "%"; b.style.fontWeight = "600"; b.style.color = x.ia >= 0.5 ? "#ff9ad5" : "#9a92b0"; b.title = "Chance de ser avatar, pelo que a IA aprendeu dos seus criativos"; sp.appendChild(b); }
    sp.addEventListener("click", (e) => { e.preventDefault(); jsx("mp_irPara(" + x.ini + ")"); });
    d.appendChild(cb); d.appendChild(sp); box.appendChild(d);
  });
  listaLoops(box);
  $("v_acoes").style.display = segs.length ? "block" : "none";
}
const fazEscolherAvatar = async (tipo) => {
  const c = cfg();
  const { info, arq, palavras } = await falaDaSequencia(c);
  const { clipes } = await jsxJson("mp_clipes()");
  const blocos = nucleo.blocosDeClipes(clipes);
  let secoes = [], pal = palavras;
  const arqSec = arq.replace(/\.json$/, ".secoes.json");
  if (fs.existsSync(arqSec)) secoes = JSON.parse(fs.readFileSync(arqSec, "utf8"));
  else {
    // sequência sem corte: as marcações ainda estão na fala; usa e tira elas das frases
    const mk = nucleo.marcasDeSecao(palavras);
    secoes = mk.map((m) => ({ secao: m.secao, t: m.f }));
    pal = palavras.filter((p) => !mk.some((m) => p.t >= m.t - 0.01 && p.f <= m.f + 0.01));
  }
  if (secoes.length) log("Partes: " + secoes.map((x) => x.secao + " em " + fmt(x.t)).join(", "));
  av = { info, palavras: pal, secoes, blocos, clipes };
  await poeTipoAv(tipo || ((await v1Vazia()) ? "heygen" : "dream"));
  marcaAv();
  desenhaAv(); $("caixaAvatar").open = true;
  try { await iaAvatar(); desenhaAv(); }
  catch (e) { log("🤖 IA do avatar indisponível agora (" + String(e.message || e).slice(0, 120) + "): marquei pelas regras.", "fraco"); }
  log(trechosAv().length + " trecho(s) de avatar escolhidos " + (av.porIA ? "pela IA" : "pelas regras") + ". Revise na lista: clique no tempo pra ir até lá.", "ok");
};
$("bAvAnalisar").addEventListener("click", () => tarefa("Escolher trechos do avatar", () => fazEscolherAvatar()));
const segsAv = async () => {
  if (!av) throw new Error("Clique em Escolher os trechos primeiro.");
  const fps = (await jsxJson("mp_info()")).fps || 30, q = (x) => Math.round(x * fps) / fps;
  if (!av.sil) { av.sil = []; try { for (const cl of av.clipes || []) if (cl.midia && fs.existsSync(cl.midia)) av.sil.push(...await nucleo.detectarSilencios(cl, cfg())); } catch (e) { log("  Não medi as pausas do áudio (" + String(e.message || e).slice(0, 80) + ")."); } }
  const pontas = (x) => { const b = av.blocos && av.blocos[x.bloco]; return b ? { ini: x.ini <= b.ini + 0.001, fim: x.fim >= b.fim - 0.001 } : {}; };   // começo e fim do criativo ficam onde estão
  const brutos = nucleo.segmentosAvatar(av.lista, { blocos: av.blocos });
  const { clipes } = await jsxJson("mp_clipes()");
  return nucleo.semLascas(nucleo.limpaTrechos(nucleo.grudaNosPedacos(nucleo.encaixarNoSilencio(brutos.map((x, i) => ({ ...x, i })), av.sil).map(({ i, ...x }) => ({ ...x, ...(pontas(brutos[i]).ini ? { ini: brutos[i].ini } : {}), ...(pontas(brutos[i]).fim ? { fim: brutos[i].fim } : {}) })), clipes, av.palavras), foraAv()), foraAv()).map((x) => ({ ...x, ini: q(x.ini), fim: q(x.fim) })).filter((x) => x.fim > x.ini);
};
// trechos reservados pro avatar, por sequência: b-roll, legenda e Revisor sabem que ali vai entrar avatar, mesmo com a V1 ainda vazia
const avReservas = () => { try { return JSON.parse(localStorage.getItem("meupainel_avreserva") || "{}"); } catch (e) { return {}; } };
const avReserva = (nome) => avReservas()[nome] || [];
function guardaReserva(nome, segs) {
  const o = avReservas(); delete o[nome]; if (segs && segs.length) o[nome] = segs.map((x) => ({ ini: x.ini, fim: x.fim }));
  const ks = Object.keys(o); for (const k of ks.slice(0, Math.max(0, ks.length - 30))) delete o[k];
  try { localStorage.setItem("meupainel_avreserva", JSON.stringify(o)); } catch (e) {}
}
// pinta de verdade (também usado pelo corte de silêncios, pra levar as cores pra sequência nova)
async function pintaSegs(info, segs, cor) {
  const chaveAntes = arqTransc(info, (await jsxJson("mp_clipes()")).clipes);
  const corResto = cor === 5 ? 3 : 5;
  // pintado antes e agora fora da lista: perde a cor, senão seria exportado junto
  const velhos = (await clipesDaCor(cor, "a", 0)).clipes.map((x) => [x.inicio, x.fim]);
  const sobras = nucleo.subtrair(velhos, segs.map((x) => [x.ini, x.fim])).filter(([a, b]) => b - a > 0.05).map(([ini, fim]) => ({ ini, fim }));
  if (sobras.length) { const l = await jsxJson("mp_pintarTrechos(" + str(JSON.stringify(sobras)) + ", " + corResto + ", -1)"); log("  " + l.trechos + " trecho(s) de antes saíram da lista: tirei a cor deles."); for (const e of l.erros || []) log("  " + e, "aviso"); }
  const r = await jsxJson("mp_pintarTrechos(" + str(JSON.stringify(segs.map((x) => ({ ini: x.ini, fim: x.fim })))) + ", " + cor + ", " + corResto + ")");
  // pintar divide os clipes: a transcrição guardada (com as suas correções) continua valendo, sem transcrever de novo
  try {
    const depois = arqTransc(await jsxJson("mp_info()"), (await jsxJson("mp_clipes()")).clipes);
    for (const ext of [".json", ".wav", ".secoes.json"]) { const de = chaveAntes.replace(/\.json$/, ext), para = depois.replace(/\.json$/, ext); if (de !== para && fs.existsSync(de)) fs.copyFileSync(de, para); }
  } catch (e) { log("  Não consegui reaproveitar a transcrição (" + e.message + ").", "fraco"); }
  guardaReserva(info.nome, segs);
  return r;
}
const fazPintarAvatar = async () => {
  const segs = await segsAv(), cor = parseInt($("v_cor").value, 10);
  if (!segs.length) throw new Error("Nenhuma frase marcada. Marque pelo menos uma na lista.");
  const info = await jsxJson("mp_info()");
  if (info.nome !== av.info.nome) throw new Error("A lista é da sequência \"" + av.info.nome + "\" e a aberta é \"" + info.nome + "\". Abra a certa ou clique em Escolher os trechos de novo.");
  const r = await pintaSegs(info, segs, cor);
  log(r.trechos + " trecho(s) de avatar na cor " + CORES_ROT[cor] + " (" + r.pedacos + " pedaço(s) na V1/A1, bin \"Avatar (trechos)\").", "ok");
  for (const e of r.erros || []) log("  " + e, "aviso");
  return segs;
};
$("bAvPintar").addEventListener("click", () => tarefa("Pintar trechos do avatar", fazPintarAvatar));
const fazAvatarTudo = async () => { await fazPintarAvatar(); await fazExportarCor({ tc: { tipo: "a", idx: 0 }, etq: etqAvatar() }); };
$("bAvTudo").addEventListener("click", () => tarefa("Pintar e exportar o avatar", fazAvatarTudo));
(function () { try { const o = JSON.parse(localStorage.getItem("meupainel_avexp") || "{}"); if (o.junto != null) $("v_junto").checked = o.junto; if (o.pausa != null) $("v_pausa").value = o.pausa;
  if (o.primeiro != null) $("v_primeiro").value = o.primeiro; if (o.sufixo != null) $("v_sufixo").value = o.sufixo; if (o.pasta != null) $("v_pasta").value = o.pasta;
  if (o.cor != null) $("v_cor").value = o.cor; if (o.trilha != null) $("v_trilha").value = o.trilha; if (o.etiqueta != null) $("v_etiqueta").value = o.etiqueta; } catch (e) {} })();
const CORES_ROT = ["Violeta","Íris","Caribe","Lavanda","Cerúleo","Floresta","Rosa","Manga","Roxo","Azul","Verde-azulado","Magenta","Bronzeado","Verde","Marrom","Amarelo"];
const pintaSelCor = () => { const o = $("v_cor").selectedOptions[0]; $("v_cor").style.color = o ? o.style.color : ""; };
const etiquetaAv = () => ($("v_etiqueta").value.trim() || ($("v_cor").value === "6" ? "avatar" : CORES_ROT[+$("v_cor").value].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")));
// nome dos arquivos: "C175" + complemento; os criativos seguintes vão numerando (C176, C177...)
const nomeAv = () => {
  const txt = ($("v_primeiro").value || $("e_primeiro").value || "C1").trim(), m = /^(.*?)(\d+)$/.exec(txt);
  return { pre: m ? m[1] : txt + "_", num0: m ? parseInt(m[2], 10) : 1, suf: $("v_sufixo").value.trim() };
};
const etqAvatar = () => $("v_etiqueta").value.trim() || "avatar";   // na etapa do avatar o nome diz "avatar", seja qual for a cor
const exemploAv = () => { const n = nomeAv(), ex = (e) => "Ex.: " + n.pre + n.num0 + n.suf + "_" + e + ".mp3, " + n.pre + (n.num0 + 1) + n.suf + "_" + e + ".mp3…"; $("v_exemplo").textContent = ex(etiquetaAv()); $("v_exemploAv").textContent = ex(etqAvatar()); };
const salvaAv = () => { try { localStorage.setItem("meupainel_avexp", JSON.stringify({ junto: $("v_junto").checked, pausa: $("v_pausa").value, primeiro: $("v_primeiro").value, sufixo: $("v_sufixo").value, pasta: $("v_pasta").value,
  cor: $("v_cor").value, trilha: $("v_trilha").value, etiqueta: $("v_etiqueta").value })); } catch (e) {} };
for (const k of ["v_junto", "v_pausa", "v_primeiro", "v_sufixo", "v_pasta", "v_cor", "v_trilha", "v_etiqueta"]) $(k).addEventListener("change", () => { pintaSelCor(); exemploAv(); salvaAv(); });
$("v_etiqueta").addEventListener("input", exemploAv);
pintaSelCor();
const trilhaCor = () => { const v = $("v_trilha").value; return { tipo: v[0], idx: parseInt(v.slice(1), 10) || 0 }; };
$("bCores").addEventListener("click", () => tarefa("Cores usadas", async () => {
  const t = trilhaCor(), r = await clipesDaCor(-99, t.tipo, t.idx);
  const cont = {}; for (const c of r.todos) cont[c.rot] = (cont[c.rot] || 0) + 1;
  const txt = Object.keys(cont).map(Number).sort((a, b) => cont[b] - cont[a]).map((k) => (CORES_ROT[k] || "sem cor") + ": " + cont[k]).join(" · ");
  $("v_coresUsadas").textContent = "Na " + r.fonte + ": " + (txt || "nada");
  log("Cores na " + r.fonte + ": " + (txt || "nada"));
}));
$("v_pastaBtn").addEventListener("click", async () => {
  const p = await escolhePasta("Pasta dos áudios do avatar", $("v_pasta").value);
  if (p) { $("v_pasta").value = p; salvaAv(); log("Áudios do avatar vão pra: " + p, "ok"); }
});
$("v_abrir").addEventListener("click", () => { const p = $("v_pasta").value.trim(); if (p && fs.existsSync(p)) require("child_process").exec('explorer "' + p + '"'); else log("Escolha uma pasta que exista (📁).", "aviso"); });
for (const k of ["v_primeiro", "v_sufixo"]) $(k).addEventListener("input", exemploAv);
exemploAv();
// cor e código também aparecem na aba Corte, do lado da lista: são os mesmos campos da aba Exportar
$("v_corAv").innerHTML = $("v_cor").innerHTML;
for (const [a, b] of [["v_corAv", "v_cor"], ["v_codAv", "v_primeiro"]]) {
  $(a).value = $(b).value;
  const copia = (de, para) => () => { if ($(para).value !== $(de).value) { $(para).value = $(de).value; $(para).dispatchEvent(new Event("input")); $(para).dispatchEvent(new Event("change")); } };
  for (const ev of ["input", "change"]) { $(a).addEventListener(ev, copia(a, b)); $(b).addEventListener(ev, copia(b, a)); }
}
const fazExportarCor = async (op = {}) => {
  const c = cfg(), info = await jsxJson("mp_info()");
  const corN = parseInt($("v_cor").value, 10), corNome = CORES_ROT[corN], tc = op.tc || trilhaCor(), etq = op.etq || etiquetaAv();
  const r = await clipesDaCor(corN, tc.tipo, tc.idx);
  if (!r.clipes.length) throw new Error("Não achei clipes " + corNome + " na " + r.fonte + ". Clique em 🔍 pra ver as cores dessa trilha.");
  const blocos = nucleo.blocosRosa(r.clipes).filter((b) => b.fim - b.ini > 0.2);   // lasca de 1 quadro não vira arquivo
  const criativos = nucleo.blocosDeClipes(r.todos);   // criativos = grupos de clipes separados por espaço vazio
  // partes (H1/H2/corpo) guardadas no corte, se houver
  let secoes = [];
  try { const arq = arqTransc(info, (await jsxJson("mp_clipes()")).clipes).replace(/\.json$/, ".secoes.json"); if (fs.existsSync(arq)) secoes = JSON.parse(fs.readFileSync(arq, "utf8")); } catch (e) {}
  const secaoEm = (t) => { let sc = "corpo"; for (const x of [...secoes].sort((a, b) => a.t - b.t)) if (x.t <= t + 0.05) sc = x.secao; return sc; };
  const { pre, num0, suf } = nomeAv();
  const raiz = info.projeto ? path.dirname(info.projeto) : path.join(require("os").homedir(), "Documents");
  const escolhida = $("v_pasta").value.trim();
  const pasta = escolhida ? escolhida : path.join(raiz, "Trechos por cor", info.nome.replace(/[\\/:*?"<>|]/g, "_") + "-" + carimbo());
  fs.mkdirSync(pasta, { recursive: true });
  log(r.clipes.length + " pedaço(s) " + corNome + " na " + r.fonte + " → " + blocos.length + " bloco(s)" + (criativos.length > 1 ? " em " + criativos.length + " criativos" : ""));
  const cont = {}, linhas = [];
  const criDe0 = (b) => Math.max(0, criativos.findIndex((cr) => b.ini >= cr.ini - 0.05 && b.ini < cr.fim + 0.05));
  {
    const previstos = new Set(), cnt = {};
    for (const b of blocos) {
      if ($("v_junto").checked) previstos.add(pre + (num0 + criDe0(b)) + suf + "_" + etq + ".mp3");
      else { const ch = pre + (num0 + criDe0(b)) + suf + "_" + secaoEm(b.ini); cnt[ch] = (cnt[ch] || 0) + 1; previstos.add(ch + "_" + etq + "_" + cnt[ch] + ".mp3"); }
    }
    const ja = [...previstos].filter((n) => fs.existsSync(path.join(pasta, n)));
    if (ja.length && !window.confirm("Já existem nesta pasta:\n" + ja.join("\n") + "\n\nSubstituir?")) { log("Exportação cancelada (os arquivos já existiam em " + pasta + ").", "aviso"); return; }
  }
  const criDe = (b) => Math.max(0, criativos.findIndex((cr) => b.ini >= cr.ini - 0.05 && b.ini < cr.fim + 0.05));
  if ($("v_junto").checked) {
    // um .mp3 por criativo: todos os blocos rosa dele em ordem, com uma pausa curta entre eles
    const pausa = parseFloat($("v_pausa").value) || 0, porCri = {};
    for (const b of blocos) (porCri[criDe(b)] = porCri[criDe(b)] || []).push(b);
    for (const k of Object.keys(porCri).map(Number).sort((a, b) => a - b)) {
      const nome = pre + (num0 + k) + suf + "_" + etq + ".mp3", pedacos = [], marcas = [];
      let cursor = 0;
      porCri[k].forEach((b, j) => {
        if (j > 0) cursor += pausa;
        marcas.push("  bloco " + (j + 1) + ": começa em " + cursor.toFixed(2) + " s do .mp3  (na timeline: " + fmt(b.ini) + " – " + fmt(b.fim) + ", " + secaoEm(b.ini) + ")");
        b.clipes.forEach((i, q) => {
          const cl = r.clipes[i]; if (!cl.midia) return;
          pedacos.push({ clipe: i, ini: cl.entrada, fim: cl.saida, t: q === 0 ? cursor : undefined });
          cursor += cl.saida - cl.entrada;
        });
      });
      if (!pedacos.length) { log("  " + nome + ": mídia não encontrada", "aviso"); continue; }
      const dur = await nucleo.audioDosPedacos(pedacos, r.clipes, path.join(pasta, nome), c);
      linhas.push(nome + "  (" + porCri[k].length + " bloco(s), " + dur.toFixed(1) + " s)", ...marcas, "");
      log("  " + nome + " · " + porCri[k].length + " bloco(s) · " + dur.toFixed(1) + " s");
    }
    fs.writeFileSync(path.join(pasta, escolhida ? "trechos-" + etq + "-" + carimbo() + ".txt" : "trechos.txt"), linhas.join("\r\n"), "utf8");
    log(Object.keys(porCri).length + " .mp3 (um por criativo) em " + pasta, "ok");
    try { require("child_process").exec('explorer "' + pasta + '"'); } catch (e) {}
    return;
  }
  for (const b of blocos) {
    const k = criDe(b);
    const chave = pre + (num0 + k) + suf + "_" + secaoEm(b.ini);
    cont[chave] = (cont[chave] || 0) + 1;
    const nome = chave + "_" + etq + "_" + cont[chave] + ".mp3";
    const pedacos = b.clipes.map((i) => ({ clipe: i, ini: r.clipes[i].entrada, fim: r.clipes[i].saida })).filter((p) => r.clipes[p.clipe].midia);
    if (!pedacos.length) { log("  " + nome + ": mídia não encontrada", "aviso"); continue; }
    const dur = await nucleo.audioDosPedacos(pedacos, r.clipes, path.join(pasta, nome), c);
    linhas.push(nome + "  (" + fmt(b.ini) + " – " + fmt(b.fim) + ", " + dur.toFixed(1) + " s, " + b.clipes.length + " pedaço(s))");
    log("  " + nome + " · " + dur.toFixed(1) + " s");
  }
  fs.writeFileSync(path.join(pasta, escolhida ? "trechos-" + etq + "-" + carimbo() + ".txt" : "trechos.txt"), linhas.join("\r\n"), "utf8");
  log(linhas.length + " .mp3 (" + corNome + ") em " + pasta, "ok");
  try { require("child_process").exec('explorer "' + pasta + '"'); } catch (e) {}
};
$("bAvExportar").addEventListener("click", () => tarefa("Exportar trechos por cor (.mp3)", () => fazExportarCor()));

// ---------- 🧩 encaixar os vídeos do avatar (HeyGen) ----------
try { $("v_encPasta").value = localStorage.getItem("meupainel_encPasta") || ""; } catch (e) {}
const salvaEnc = () => { try { localStorage.setItem("meupainel_encPasta", $("v_encPasta").value.trim()); } catch (e) {} };
$("v_encPasta").addEventListener("change", salvaEnc);
$("v_encPastaBtn").addEventListener("click", async () => { const p = await escolhePasta("Pasta com os vídeos do avatar", $("v_encPasta").value || $("v_pasta").value); if (p) { $("v_encPasta").value = p; salvaEnc(); } });
const fazEncaixarAvatar = async () => {
  const c = cfg(), info = await jsxJson("mp_info()"), pasta = $("v_encPasta").value.trim();
  if (!pasta || !fs.existsSync(pasta)) throw new Error("Escolha a pasta com os vídeos do avatar (📁).");
  const videos = fs.readdirSync(pasta).filter((f) => /\.(mp4|mov|mkv|webm|m4v)$/i.test(f)).map((f) => path.join(pasta, f));
  if (!videos.length) throw new Error("Não achei vídeos (.mp4/.mov) em " + pasta + ".");
  const corN = parseInt($("v_cor").value, 10), tc = trilhaCor(), r = await clipesDaCor(corN, tc.tipo, tc.idx);
  if (!r.clipes.length) throw new Error("Não achei clipes " + CORES_ROT[corN] + " na " + r.fonte + ". Pinte os trechos do avatar primeiro.");
  const blocos = nucleo.blocosRosa(r.clipes).filter((b) => b.fim - b.ini > 0.2);
  log(blocos.length + " trecho(s) " + CORES_ROT[corN] + " na " + r.fonte + "; lendo o som de " + videos.length + " vídeo(s)…");
  // som dos vídeos + tamanho da imagem (pra preencher o quadro com zoom, sem faixa)
  const ffprobe = path.join(path.dirname(c.ffmpeg || "ffmpeg"), "ffprobe.exe");
  const sons = [], tam = [];
  for (const v of videos) {
    sons.push(await nucleo.lerAudio(v, c.ffmpeg || "ffmpeg"));
    let w = 0, h = 0; try { [w, h] = String(await nucleo.rodar(fs.existsSync(ffprobe) ? ffprobe : "ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", v])).trim().split(",").map(Number); } catch (e) {}
    tam.push({ w, h });
  }
  // som de cada trecho da timeline, procurado em todos os vídeos
  const tmp = path.join(require("os").tmpdir(), "FeitalStudio-encaixe-" + carimbo()); fs.mkdirSync(tmp, { recursive: true });
  let nWav = 0;
  const acha = async (b) => {
    const pedacos = b.clipes.map((k) => ({ clipe: k, ini: r.clipes[k].entrada, fim: r.clipes[k].saida })).filter((p) => r.clipes[p.clipe].midia);
    if (!pedacos.length) return videos.map(() => null);
    const wav = path.join(tmp, "trecho-" + ++nWav + ".wav");
    await nucleo.audioDosPedacos(pedacos, r.clipes, wav, c);
    const som = await nucleo.lerAudio(wav, c.ffmpeg || "ffmpeg");
    await new Promise((ok) => setTimeout(ok, 0));
    return sons.map((v) => (v.length >= som.length ? nucleo.acharTrecho(som, v) : null));
  };
  // trecho que não casa inteiro (o avatar foi gerado em partes, ou de outro corte): tenta pedaço por pedaço
  const trechos = [], achados = [];
  for (const b of blocos) {
    const linha = await acha(b), melhor = Math.max(-1, ...linha.map((a) => (a ? a.nota : -1)));
    if (melhor >= 0.6 || b.clipes.length < 2) { trechos.push(b); achados.push(linha); continue; }
    const partes = b.clipes.map((k) => ({ ini: r.clipes[k].inicio, fim: r.clipes[k].fim, clipes: [k] })).filter((x) => x.fim - x.ini > 0.2);
    log("  " + fmt(b.ini) + " (" + (b.fim - b.ini).toFixed(1) + " s) não casou inteiro (nota " + Math.max(0, melhor).toFixed(2) + "): procuro cada um dos " + partes.length + " pedaços.");
    for (const x of partes) { trechos.push(x); achados.push(await acha(x)); }
  }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  const pares = nucleo.escolherPares(trechos, achados);
  const lista = [], semPar = [];
  for (const p of pares) {
    const quando = fmt(p.ini) + " (" + (p.fim - p.ini).toFixed(1) + " s)";
    if (p.video < 0) { log("  " + quando + ": não achei em nenhum vídeo (melhor nota " + Math.max(0, p.nota).toFixed(2) + "): tirei a cor, o b-roll cobre", "aviso"); semPar.push({ ini: p.ini, fim: p.fim }); continue; }
    const v = videos[p.video], durV = sons[p.video].length / nucleo.SR_ENCAIXE, ate = Math.min(p.off + (p.fim - p.ini), durV);
    const t = tam[p.video], escala = t.w && t.h ? +(Math.max(info.largura / t.w, info.altura / t.h) * 100).toFixed(1) : 0;
    lista.push({ arq: v.replace(/\\/g, "/"), de: p.off, ate, t: p.ini, nome: "avatar " + (p.i + 1) + " - " + path.basename(v), escala });
    log("  " + quando + " → " + path.basename(v) + " em " + fmt(p.off) + " (nota " + p.nota.toFixed(2) + ")" + (p.repete != null ? " ⚠ mesmo pedaço do trecho " + (p.repete + 1) : "") + (ate < p.off + (p.fim - p.ini) - 0.05 ? " ⚠ o vídeo acaba antes do trecho" : ""));
  }
  if (!lista.length) throw new Error("Nenhum trecho casou com os vídeos. Confira se são os vídeos feitos com os áudios exportados daqui.");
  // trecho que não achou o vídeo: sai do rosa, senão fica tela preta (o b-roll não entra no rosa)
  if (semPar.length) try { await jsxJson("mp_pintarTrechos(" + str(JSON.stringify(semPar)) + ", " + (corN === 5 ? 3 : 5) + ", -1)"); } catch (e) { log("  Não consegui tirar a cor dos trechos sem vídeo (" + e.message + ").", "aviso"); }
  const res = await jsxJson("mp_encaixarAvatar(" + str(JSON.stringify(lista)) + ", 0, false)");
  for (const e of res.erros || []) log("  " + e, "aviso");
  log("🧩 " + res.feitos + " de " + trechos.length + " trecho(s) do avatar na V1 (bin \"Avatar (encaixado)\"). Refaça a legenda pra ela ficar no estilo do avatar nesses trechos.", res.feitos === blocos.length ? "ok" : "aviso");
};
$("bAvEncaixar").addEventListener("click", () => tarefa("Encaixar os vídeos do avatar", fazEncaixarAvatar));
