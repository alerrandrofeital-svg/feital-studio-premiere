// partes/montar.js — 🪄 Montar edição: um botão, um estilo, com plano
// ---------- 🪄 montar edição: um botão, um estilo (perfis tirados das referências) ----------
// Cada estilo só ajusta as opções que já existem nas abas e roda as etapas na ordem.
const ESTILOS_MONTAR = {
  punch: { nome: "Punch rápido", desc: "Cortes bem curtos, câmera alternando aberto/fechado no rosto a cada corte, legenda minimalista com editorial nos destaques, b-roll raro e literal, quase sem efeito sonoro, corte seco.",
    campos: { k_limiar: "0.3", k_folga: "0.08", p_sfx: false, r_whoosh: false, p_vol: "20", l_estilo: "minimal", l_estiloAv: "minimal", l_cena: true, l_dest: true, l_auto: true, r_freq: "3", r_tam: "curto", cm_modo: "punch", cm_forca: "medio", rv_ritmo: "3.5", rv_trans: true, rv_ritmoOn: true, rv_selos: false, rv_prob: true }, trans: ["flash"], somNivel: "cheio", dur: 0.2, cada: 3.5 },
  cinema: { nome: "Podcast cinema", desc: "Ritmo mais calmo, câmera seguindo o rosto e aproximando devagar, legenda minimalista com editorial (serifada itálica) nos destaques, b-roll emocional de vez em quando, flash/light leak nas trocas e som só quando o texto aparece.",
    campos: { k_limiar: "0.45", k_folga: "0.12", p_sfx: false, r_whoosh: false, p_vol: "20", l_estilo: "minimal", l_estiloAv: "minimal", l_cena: true, l_dest: true, l_auto: true, r_freq: "2", r_tam: "longo", cm_modo: "segue", cm_forca: "medio", rv_ritmo: "4.5", rv_trans: true, rv_ritmoOn: true, rv_selos: true, rv_prob: true }, trans: ["flash"], somNivel: "leve", dur: 0.42, cada: 6 },
  tipografico: { nome: "Tipográfico ilustrado", desc: "O mais rápido: b-roll em quase toda frase, legenda minimalista com editorial nos destaques, selos nas palavras fortes, glitch e light leak nas trocas, câmera estável no rosto (um enquadramento por trecho). (Os cartões de palavra com ícone ainda vão chegar.)",
    campos: { k_limiar: "0.3", k_folga: "0.08", p_sfx: true, r_whoosh: false, p_vol: "16", l_estilo: "minimal", l_estiloAv: "minimal", l_cena: true, l_dest: true, l_auto: true, r_freq: "1", r_tam: "curto", cm_modo: "estavel", cm_forca: "medio", rv_ritmo: "3.5", rv_trans: true, rv_ritmoOn: true, rv_selos: true, rv_prob: true }, trans: ["flash"], somNivel: "cheio", dur: 0.25, cada: 3 },
};
let mxAjuste = {};   // o que você mudou por cima do estilo, na trilha
(function () {
  const sel = $("mx_estilo"); sel.innerHTML = "";
  for (const [id, e] of Object.entries(ESTILOS_MONTAR)) { const o = document.createElement("option"); o.value = id; o.textContent = e.nome; sel.appendChild(o); }
  let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_montar") || "{}"); } catch (e) {}
  if (s.estilo && ESTILOS_MONTAR[s.estilo]) sel.value = s.estilo;
  let era = sel.value; mxAjuste = s.ajuste || {};
  for (const k of ["mx_corte", "mx_avatar", "mx_som", "mx_leg", "mx_broll", "mx_cam", "mx_rev", "mx_pop", "mx_plano", "mx_homens", "mx_p_corte", "mx_p_avatar", "mx_p_broll", "mx_p_leg", "mx_p_som"]) if (s[k] != null) $(k).checked = s[k];
  const desc = () => { $("mx_desc").textContent = ESTILOS_MONTAR[sel.value].desc; };
  const salva = () => { if (sel.value !== era) { era = sel.value; mxAjuste = {}; } const o = { estilo: sel.value, ajuste: mxAjuste }; for (const k of ["mx_corte", "mx_avatar", "mx_som", "mx_leg", "mx_broll", "mx_cam", "mx_rev", "mx_pop", "mx_plano", "mx_homens", "mx_p_corte", "mx_p_avatar", "mx_p_broll", "mx_p_leg", "mx_p_som"]) o[k] = $(k).checked; try { localStorage.setItem("meupainel_montar", JSON.stringify(o)); } catch (e) {} desc(); };
  for (const k of ["mx_estilo", "mx_corte", "mx_avatar", "mx_som", "mx_leg", "mx_broll", "mx_cam", "mx_rev", "mx_pop", "mx_plano", "mx_homens", "mx_p_corte", "mx_p_avatar", "mx_p_broll", "mx_p_leg", "mx_p_som"]) $(k).addEventListener("change", salva);
  desc();
})();
function aplicaEstiloMontar(id) {
  const e = ESTILOS_MONTAR[id];
  for (const [k, v] of Object.entries({ ...e.campos, ...mxAjuste })) {
    const el = $(k); if (!el) continue;
    if (typeof v === "boolean") el.checked = v; else el.value = v;
    el.dispatchEvent(new Event("change"));   // cada aba guarda o ajuste do jeito dela
  }
  if (e.campos.l_estilo) { try { desenhaEstilos(); carregaPerso(); } catch (er) {} }
  varsEstilo(e);
}
function varsEstilo(e) { revTransTipos = e.trans && e.trans.length ? e.trans : null; revSomNivel = e.somNivel || "cheio"; revTransDur = e.dur || 0.3; revTransCada = e.cada || 6; }
let montarPend = null;   // a montagem em andamento (também guardada no PC, pra continuar depois de fechar o Premiere)
const MX_CHAVE = "meupainel_montagem";
const mxArq = () => { try { return typeof fs !== "undefined" && fs ? path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "montagem.json") : null; } catch (e) { return null; } };
const valorDe = (el) => (el.type === "checkbox" ? el.checked : el.value);
function guardaMontagem() {
  // os ajustes do estilo (com o que você mudou) vão junto: nem toda aba guarda os dela ao fechar o Premiere
  if (montarPend) { montarPend.campos = {}; for (const k of Object.keys(ESTILOS_MONTAR[montarPend.id].campos)) if ($(k)) montarPend.campos[k] = valorDe($(k)); }
  // vai num arquivo: com a lista de b-roll inteira passa dos ~5 MB que o painel guarda sozinho
  const a = mxArq();
  try {
    if (!a) { if (montarPend) localStorage.setItem(MX_CHAVE, JSON.stringify(montarPend)); else localStorage.removeItem(MX_CHAVE); }
    else {
      fs.mkdirSync(path.dirname(a), { recursive: true });
      if (montarPend) { fs.writeFileSync(a + ".novo", JSON.stringify(montarPend)); fs.renameSync(a + ".novo", a); } else if (fs.existsSync(a)) fs.unlinkSync(a);
      localStorage.removeItem(MX_CHAVE);
    }
  }
  catch (e) { log("  Não consegui guardar o ponto da montagem (" + e.message + "). Se fechar o Premiere, ela não continua.", "aviso"); }
}
const noPlano = () => !!(montarPend && montarPend.atual === "broll" && montarPend.fase === "escolha");
const elM = (tag, css, txt) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
// as frases do avatar moram na aba Corte; na pausa elas vêm pra dentro da etapa
function levaFrases(box) { box.appendChild($("v_res")); box.appendChild($("v_nome")); }
function devolveFrases() { const a = $("v_acoes"); if (!a.parentNode || $("v_res").parentNode !== $("mx_planoBox")) return; a.parentNode.insertBefore($("v_res"), a); a.insertBefore($("v_nome"), a.firstChild); $("v_nome").style.display = ""; }
const caixaMontar = (mostra) => { devolveFrases(); $("mx_principal").innerHTML = ""; const b = $("mx_planoBox"); b.innerHTML = ""; b.style.display = mostra ? "block" : "none"; return b; };
// parou pra você decidir: leva a tela até o quadro
const mostraCaixa = () => { if (window.mpAbrirAba) window.mpAbrirAba("ini"); if (typeof desenhaTrilha === "function") desenhaTrilha(); const b = $("mx_planoBox"); if (b.scrollIntoView) b.scrollIntoView({ block: "start" }); };
const nomeEt = (k) => nucleo.etapaInfo(k).nome;
// a montagem trabalha sempre na mesma sequência: se outra estiver aberta, abre a certa
async function mesmaSequencia(st) {
  const info = await jsxJson("mp_info()");
  if (st.projeto && info.projeto && info.projeto.toLowerCase() !== st.projeto.toLowerCase()) throw new Error("Esta montagem é do projeto \"" + path.basename(st.projeto) + "\". Abra ele e clique de novo.");
  if (info.id !== st.seqId) {
    let r; try { r = await jsxJson("mp_abrirSeq(" + str(st.seqId) + ", " + str(st.seqNome) + ")"); }
    catch (e) { throw new Error("A sequência desta montagem (\"" + st.seqNome + "\") não existe mais no projeto. Clique em \"Parar a montagem\" e comece de novo na sequência certa."); } log("Abri a sequência \"" + r.nome + "\", que é a da montagem.", "aviso"); st.seqId = r.id; st.seqNome = r.nome; }
}
// antes de cada etapa: cópia da sequência + o que o painel sabia. É dela que sai o "Refazer".
async function guardaPonto(st, k) {
  const sn = { avatar: st.avatar, som: st.som, selosPostos: st.selosPostos, feitos: revFeitos()[st.seqNome] || [], reserva: avReserva(st.seqNome) };
  if (k === "corte") Object.assign(sn, { id: st.seqId, nome: st.seqNome, original: true });   // o corte já cria uma sequência nova: o ponto é a original
  else { const r = await jsxJson("mp_pontoEtapa(" + str("cópia antes " + nucleo.etapaInfo(k).de) + ")"); Object.assign(sn, { id: r.id, nome: r.nome }); st.copias.push(r.id); }
  st.snap[k] = sn; guardaMontagem();
}
// um passo dentro da etapa: se falhar, anota (a etapa para pra você ver)
async function passo(st, nome, fn) {
  log("▶ " + nome, "titulo");
  try { await fn(); st.feito.push(nome); return true; } catch (e) { log("  " + nome + " falhou: " + e.message, "erro"); st.erros.push(nome + ": " + e.message); return false; }
}
const v1Vazia = async () => { try { return !((await jsxJson("mp_mapaTimeline()")).video || []).some((v) => v.tr === 0 && !v.extra); } catch (e) { return false; } };
function poeFeitos(nome, lista) { const f = revFeitos(); if (lista.length) f[nome] = lista; else delete f[nome]; try { localStorage.setItem("meupainel_rev_feitos", JSON.stringify(f)); } catch (e) {} }

// ---------- as etapas ----------
async function etCorte(st) {
  if (!await passo(st, "Cortar pausas", async () => { await fazAnalisarCorte(); await fazCortar(); })) return;
  const i = await jsxJson("mp_info()"); st.seqNome = i.nome; st.seqId = i.id;   // a montagem passa pra sequência cortada
  poeFeitos(st.seqNome, []);   // ela é nova: esquece o que o Revisor "já fez" numa antiga com o mesmo nome
  await passo(st, "Nivelar a voz", fazNivelarVoz);
}
async function etAvatar(st, modo) {
  const ok = await passo(st, modo === "tudo" ? "Pintar e exportar o avatar" : "Pintar o avatar", modo === "tudo" ? fazAvatarTudo : fazPintarAvatar);
  st.avatar = avReserva(st.seqNome).length > 0;
  if (ok) await passo(st, "Nivelar a voz de novo (pintar recria os clipes)", fazNivelarVoz);
}
// montagem guardada antes de existir a etapa "Música e sons": a trilha entra antes da primeira etapa depois do avatar
async function garanteSom(st) { if (!st.som) { st.som = true; await etSom(st); } }
async function etSom(st) {
  if ($("p_sfx").checked) await passo(st, "SFX pela fala", fazSfxFala);
  await passo(st, "Trilha", () => fazTrilha(cfg(), { escolhidas: st.musicas }));
  st.musicasOk = false;
}
// 🎵 lista da pré-conferência: uma linha por criativo, com ▶ ouvir e 🔄 trocar
let _ouvindo = null;
function desenhaMusicas(st) {
  const box = caixaMontar(true);
  box.appendChild(tituloM("🎵 Música de cada criativo"));
  box.appendChild(textoM("Uma diferente pra cada um, longe das que você usou por último. ▶ ouve, 🔄 troca por outra do mesmo clima."));
  const lista = musicasDoPainel();
  (st.musicas || []).forEach((cam, k) => {
    const m = lista.find((x) => x.caminho === cam) || { nome: path.basename(cam), clima: "" };
    const linha = elM("div", "display:flex;gap:6px;align-items:center;margin:3px 0");
    linha.appendChild(elM("small", "opacity:.7;min-width:18px", (k + 1) + "."));
    const txt = elM("div", "flex:1;min-width:0"); txt.appendChild(elM("div", "white-space:nowrap;overflow:hidden;text-overflow:ellipsis", m.nome)); txt.appendChild(elM("small", "opacity:.6;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", m.clima)); linha.appendChild(txt);
    const ouvir = elM("button", "width:auto;padding:2px 8px", "▶"); ouvir.title = "Ouvir (clique de novo pra parar)";
    ouvir.onclick = () => { const era = _ouvindo && _ouvindo.src; if (_ouvindo) { _ouvindo.pause(); _ouvindo = null; } if (era && decodeURI(era).endsWith(cam.replace(/\\/g, "/"))) return; _ouvindo = new Audio("file:///" + cam.replace(/\\/g, "/")); _ouvindo.volume = 0.6; _ouvindo.play().catch(() => {}); };
    const troca = elM("button", "width:auto;padding:2px 8px", "🔄"); troca.title = "Trocar por outra do mesmo clima";
    troca.onclick = () => { const mesmo = lista.filter((x) => x.clima === m.clima); const nova = nucleo.escolherMusicas(mesmo.length > 1 ? mesmo : lista, 1, { clima: "todas", usadas: musicasUsadas(), evitar: st.musicas })[0]; if (nova) { st.musicas[k] = nova; guardaMontagem(); desenhaMusicas(st); } };
    linha.appendChild(ouvir); linha.appendChild(troca); box.appendChild(linha);
  });
  principal("Colocar e seguir", "Põe essas músicas e segue a montagem", () => acaoMontar("Montar: música", (s) => { if (_ouvindo) { _ouvindo.pause(); _ouvindo = null; } s.musicasOk = true; s.fase = "rodando"; return segueMontagem(s, "som"); }));
  box.appendChild(botaoM("Sortear de novo", "Outras músicas pra todos", () => { st.musicas = null; escolheMusicasSeq(null).then((m) => { st.musicas = m; guardaMontagem(); desenhaMusicas(st); }); }));
  box.appendChild(botaoParar());
}
async function escolheBroll(st) {
  const ok = await passo(st, "Escolher b-rolls pela fala", () => sugereBroll({ avatar: st.avatar }));
  if (ok) st.auto = auto;
  return ok;
}
async function etBroll(st) { if (auto.some((t) => t.marcado && t.escolha)) await passo(st, "Colocar b-rolls", fazColocarBroll); else log("Nenhum b-roll marcado: segui sem.", "aviso"); }
// selos que valem: os da timeline de agora, menos os que você tirou no plano
async function selosDaVez(st) {
  if (!$("mx_rev").checked || !$("rv_selos").checked) return [];
  try { return (await previsaoPlano({ pronta: true })).selos.filter((x) => !(st.selosFora || []).some((t) => Math.abs(t - x.t) < 0.3)); }
  catch (e) { log("  Não consegui prever os selos (" + e.message + ").", "aviso"); return []; }
}
async function aplicaRevisor(escolhe) {
  const copia0 = $("rv_copia").checked; $("rv_copia").checked = false;   // a cópia da etapa já foi guardada
  try {
    let palavras = []; try { palavras = (await falaDaSequencia(cfg())).palavras || []; } catch (e) { log("  Sem a fala: selos ficam de fora.", "aviso"); }
    await analisaRevisor(palavras);
    for (const x of rev.sug) x.marcado = escolhe(x);
    const n = rev.sug.filter((x) => x.marcado).length; log("  " + n + " sugestão(ões) do Revisor pra aplicar.");
    if (n) await fazRevAplicar();
  } finally { $("rv_copia").checked = copia0; }
}
const temSelo = (selos, x) => x.tipo === "selo" && selos.some((s) => Math.abs(s.t - x.t) < 0.3);
async function etLegenda(st) {
  const selos = await selosDaVez(st);
  let ok; legBloqueios = selos.map(janelaSelo);
  try { ok = await passo(st, "Legenda animada", async () => { $("l_trilha").value = "-2"; await fazLegenda(); }); } finally { legBloqueios = null; }
  // os selos entram junto: a legenda acabou de abrir espaço pra eles
  if (ok && selos.length) st.selosPostos = await passo(st, "Selos", () => aplicaRevisor((x) => temSelo(selos, x)));
}
async function etAcabamento(st) {
  st.aviso = "";
  // narração sem avatar ainda (HeyGen): não é erro, a câmera só não tem em quem mexer
  if ($("mx_cam").checked && await v1Vazia()) { st.aviso = "A câmera no rosto ficou pra depois: a V1 ainda está vazia. Quando o avatar entrar, use 🎥 Aplicar câmera no rosto, na ferramenta Câmera."; log("  " + st.aviso, "aviso"); }
  else if ($("mx_cam").checked) await passo(st, "Câmera no rosto", () => fazCamera({ soV1: true }));
  if ($("mx_rev").checked) {
    const selos = st.selosPostos ? [] : await selosDaVez(st);
    await passo(st, "Revisor (transições, telas pretas, enquadramento" + (selos.length ? ", selos" : "") + ")", () => aplicaRevisor((x) => (x.tipo === "selo" ? temSelo(selos, x) : true)));
  }

}

// ✨ animações do Feital Pop no fim do acabamento: sugere pela fala e para pra você conferir (no modo direto, coloca todas).
// Devolve true quando parou na tela (o botão continua a montagem).
async function pausaAnimacoes(st) {
  let n = 0;
  if (!await passo(st, "Sugerir animações (Feital Pop)", async () => { n = await popSugerir(); })) return false;
  if (!n) { log("  Nenhuma animação sugerida pela fala."); return false; }
  const coloca = async (s2) => { await passo(s2, "Animações do Feital Pop (render + timeline)", popColocar); };
  if (st.direto) { await coloca(st); return false; }
  st.fase = "escolha"; guardaMontagem();
  const box = caixaMontar(true);
  box.appendChild(tituloM("✨ Animações: confira antes de renderizar"));
  box.appendChild(elM("small", "display:block;opacity:.8;margin-bottom:6px", "Desmarque o que não quiser e edite os textos (itens separados por +). O Feital Pop renderiza uma por uma e o painel põe tudo na timeline."));
  const lista = elM("div", "", ""); box.appendChild(lista); popCaixa = lista; desenhaPop(lista);
  const pula = botaoM("Pular as animações", "A montagem segue sem elas", () => acaoMontar("Montar: pular animações", async (s2) => { await mesmaSequencia(s2); s2.fase = "rodando"; caixaMontar(false); log("  Animações puladas."); await depoisDaEtapa(s2); }));
  box.appendChild(pula); box.appendChild(botaoParar());
  principal("🎬 Renderizar e colocar as animações", "Deixa o PC pesado enquanto renderiza", () => acaoMontar("Montar: animações", async (s2) => { await mesmaSequencia(s2); s2.fase = "rodando"; guardaMontagem(); caixaMontar(false); await coloca(s2); await depoisDaEtapa(s2); }));
  log("⏸ " + n + " animação(ões) sugerida(s). Confira na tela Montar e clique em 🎬 Renderizar e colocar (ou pule).", "ok");
  mostraCaixa();
  return true;
}

// ---------- o andamento: rodar, parar, voltar, continuar ----------
const paraEm = (st, id) => !st.direto && $(id).checked;
const fazMontar = async () => {
  const id = $("mx_estilo").value, E = ESTILOS_MONTAR[id], info = await jsxJson("mp_info()");
  const liga = { corte: $("mx_corte").checked, avatar: $("mx_avatar").checked, som: $("mx_som").checked, broll: $("mx_broll").checked, legenda: $("mx_leg").checked, acabamento: $("mx_cam").checked || $("mx_rev").checked || $("mx_pop").checked };
  const ordem = nucleo.ordemEtapas(liga); if (!ordem.length) throw new Error("Marque pelo menos uma etapa.");
  if (montarPend && montarPend.fase !== "fim" && !window.confirm("A montagem de \"" + montarPend.seqNome + "\" está no meio.\n\nComeçar uma nova em \"" + info.nome + "\"? A outra sequência fica como está, mas não dá mais pra continuar a montagem dela.")) return;
  if (montarPend && montarPend.fase !== "fim") log("Comecei uma montagem nova; a anterior (\"" + montarPend.seqNome + "\") ficou como estava.", "aviso");
  caixaMontar(false); aplicaEstiloMontar(id);
  log("Estilo " + E.nome + ": ajustei as opções das abas (corte, legenda, b-roll, câmera, Revisor) pra esse estilo.");
  const st = montarPend = { v: 1, id, ordem, atual: "", fase: "rodando", seqNome: info.nome, seqId: info.id, projeto: info.projeto || "", estado: {}, snap: {}, copias: [], feito: [], erros: [], selosFora: [], auto: null, avatar: avReserva(info.nome).length > 0, som: true, selosPostos: false, direto: false, res: {}, durAntes: info.duracao || 0 };
  if (!liga.corte) await passo(st, "Nivelar a voz", fazNivelarVoz);
  await segueMontagem(st);
};
// começa a próxima etapa (ou a `qual`)
async function segueMontagem(st, qual) {
  const k = qual || nucleo.proximaEtapa(st.ordem, st.atual);
  if (k === "fim") return fimMontagem(st);
  await mesmaSequencia(st);
  Object.assign(st, { atual: k, fase: "rodando", erros: [] }); caixaMontar(false);
  log("━━ Etapa " + (st.ordem.indexOf(k) + 1) + " de " + st.ordem.length + ": " + nomeEt(k), "titulo");
  if (k !== "corte" && k !== "avatar") await garanteSom(st);
  if (!st.snap[k]) await guardaPonto(st, k);
  if (k === "avatar") {
    // primeiro de tudo: qual avatar é? (os loops só existem no Dream Face, e os .mp3 só servem pro HeyGen)
    if (!st.tipoAv && paraEm(st, "mx_p_avatar")) { const vazia = await v1Vazia(); st.fase = "escolha"; guardaMontagem(); desenhaQualAvatar(st, vazia); return mostraCaixa(); }
    const ok = await passo(st, "Escolher os trechos do avatar", () => fazEscolherAvatar(st.tipoAv));
    if (ok && paraEm(st, "mx_p_avatar")) { st.fase = "escolha"; guardaMontagem(); desenhaPausaAvatar(st); return mostraCaixa(); }
    if (ok) await etAvatar(st, av.tipo === "heygen" ? "tudo" : "pintar");
  } else if (k === "broll") {
    // voltou pra trocar b-roll: a lista que você já tinha continua valendo
    let ok = true; if (st.auto && st.auto.length) { auto = st.auto; desenhaAuto(); } else ok = await escolheBroll(st);
    if (ok && paraEm(st, "mx_plano")) {
      st.fase = "escolha"; guardaMontagem();
      try { await desenhaPlano(); mostraCaixa(); log("📋 Plano pronto. Troque o que quiser e clique em \"Colocar os b-rolls\".", "ok"); return; }
      catch (e) { log("Não consegui montar o plano (" + e.message + "); sigo direto.", "aviso"); st.fase = "rodando"; }
    }
    if (ok) await etBroll(st);
  } else if (k === "som" && paraEm(st, "mx_p_som") && !st.musicasOk && $("p_clima").value !== "indice") {
    // 🎵 pré-conferência: mostra a música de cada criativo antes de pôr (ouvir / trocar), igual ao plano do b-roll
    try { st.musicas = await escolheMusicasSeq(st.musicas); st.fase = "escolha"; guardaMontagem(); desenhaMusicas(st); return mostraCaixa(); }
    catch (e) { log("Não consegui escolher as músicas (" + e.message + "); sigo direto.", "aviso"); await etSom(st); }
  } else await { corte: etCorte, som: etSom, legenda: etLegenda, acabamento: etAcabamento }[k](st);
  if (k === "acabamento" && $("mx_pop").checked && await pausaAnimacoes(st)) return;
  await depoisDaEtapa(st);
}
// uma linha do que a etapa fez, pra trilha
async function resumoEtapa(st, k) {
  const tc = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"), um = (n, a, b) => n + " " + (n === 1 ? a : b);
  if (k === "corte") { const d = (await jsxJson("mp_info()")).duracao || 0; return d && st.durAntes ? tc(st.durAntes) + " virou " + tc(d) : ""; }
  if (k === "avatar") { const l = avReserva(st.seqNome); return l.length ? um(l.length, "trecho", "trechos") + ", " + tc(l.reduce((a, x) => a + (x.fim - x.ini), 0)) + " de avatar" : "Nenhum trecho de avatar"; }
  if (k === "som") return "Trilha" + ($("p_sfx").checked ? " e efeitos" : "") + " na timeline";
  if (k === "broll") { const n = blocosBroll().length; return n ? um(n, "b-roll", "b-rolls") + " na timeline" : "Nenhum b-roll marcado"; }
  if (k === "legenda") return "Legenda" + (st.selosPostos ? " e selos" : "") + " na timeline";
  return st.aviso ? "Transições no lugar; a câmera ficou pra depois" : "Câmera e transições no lugar";
}
// terminou uma etapa: para pra você aprovar (sempre para se algo falhou) ou segue
async function depoisDaEtapa(st) {
  const k = st.atual, ruim = st.erros.length > 0;
  st.estado[k] = ruim ? "falhou" : "ok";
  if (!ruim) try { (st.res = st.res || {})[k] = await resumoEtapa(st, k); } catch (e) {}
  const pausar = st.pausar; st.pausar = false; if (pausar) st.direto = false;
  if (nucleo.proximaEtapa(st.ordem, k) === "fim" && !ruim) return fimMontagem(st);
  const id = { corte: "mx_p_corte", broll: "mx_p_broll", legenda: "mx_p_leg" }[k];   // o avatar já foi revisado na escolha
  if (!ruim && !pausar && !(id && paraEm(st, id))) return segueMontagem(st);
  st.fase = "pausa"; guardaMontagem(); desenhaPausa(st); mostraCaixa();
  log("⏸ " + nomeEt(k) + (ruim ? " teve problema." : " " + (nucleo.etapaInfo(k).pronto || "pronto") + ".") + " Confira na timeline e escolha na tela Montar.", ruim ? "aviso" : "ok");
}
// volta pra antes da etapa k: a cópia guardada vira a sequência da montagem; a versão de agora fica guardada no projeto
async function voltaPara(st, k) {
  const sn = st.snap[k]; if (!sn) throw new Error("Não tenho o ponto de antes desta etapa.");
  await mesmaSequencia(st);
  const n = nucleo.estadoVoltando(st, k);
  if (sn.original) { const r = await jsxJson("mp_abrirSeq(" + str(sn.id) + ", " + str(sn.nome) + ")"); n.seqId = r.id; n.seqNome = r.nome; }
  else {
    const r = await jsxJson("mp_voltarEtapa(" + str(st.seqId) + ", " + str(sn.id) + ", " + str("cópia descartada " + nucleo.etapaInfo(k).de) + ")");
    log("Voltei pra antes " + nucleo.etapaInfo(k).de + ". A versão de agora ficou guardada como \"" + r.descartada + "\".", "aviso");
    n.copias = n.copias.filter((x) => x !== sn.id).concat(r.idDescartada); n.seqId = r.id; n.seqNome = r.nome;
  }
  poeFeitos(n.seqNome, sn.feitos || []); guardaReserva(n.seqNome, sn.reserva || []);
  delete n.snap[k]; montarPend = n; guardaMontagem();
  return n;
}
const refazEtapa = async (st, k) => { const v = await voltaPara(st, k); if (k === "corte" || k === "avatar") delete v.tipoAv; return segueMontagem(v, k); };   // refez: pergunta de novo qual avatar é
const acaoMontar = (nome, fn) => tarefa(nome, async () => { if (!montarPend) throw new Error("Esta montagem já terminou ou foi parada."); await fn(montarPend); });
const botaoM = (txt, sub, fn) => { const b = elM("button", "margin:4px 0 0", txt); if (sub) b.appendChild(elM("small", "", sub)); b.addEventListener("click", fn); return b; };
// o botão principal de cada pausa fica sempre à vista, em cima da trilha
const principal = (txt, sub, fn) => { $("mx_principal").innerHTML = ""; $("mx_principal").appendChild(botaoM(txt, sub, fn)); };
const refazClique = (k) => acaoMontar("Refazer " + nomeEt(k), (s) => refazEtapa(s, k));
function paraMontagem() { const st = montarPend; montarPend = null; guardaMontagem(); caixaMontar(false); if (st) log("Montagem parada. A sequência \"" + st.seqNome + "\" fica como está" + (st.copias.length ? "; as cópias das etapas estão no bin \"Montar (cópias das etapas)\"" : "") + ".", "aviso"); }
const botaoParar = () => botaoM("Parar a montagem", "", paraMontagem);
const DICA_REFAZ = { corte: "Mude as opções de corte antes, se quiser", avatar: "Escolhe os trechos de novo", som: "Mude a música ou o volume antes, se quiser", broll: "Volta pra lista, com as suas escolhas, pra trocar o que quiser", legenda: "Mude o estilo ou o texto na ferramenta Legenda antes, se quiser", acabamento: "Mude a câmera ou as opções do 🔎 Revisor antes, se quiser" };
const OLHE = { corte: "Dê play: as pausas e os respiros ficaram bons?", avatar: "Veja os trechos pintados na timeline.", som: "Dê play: a música combina e não briga com a voz?", broll: "Dê play e veja os b-rolls no lugar.", legenda: "Dê play: texto, tempo e selos estão certos?", acabamento: "Veja câmera, transições e enquadramento." };
const tituloM = (t) => elM("div", "font-weight:700;margin:2px 0 4px", t), textoM = (t) => elM("small", "display:block;opacity:.8;margin-bottom:6px", t);
// passos que dá pra repetir no lugar: só o que falhou, na mesma sequência, sem voltar a etapa nem criar cópia
const REPETE = { "Trilha": () => fazTrilha(cfg()), "SFX pela fala": () => fazSfxFala(), "Nivelar a voz": () => fazNivelarVoz() };
const falhosDe = (st) => st.erros.map((e) => Object.keys(REPETE).find((n) => e.startsWith(n + ": ")));
const podeRepetir = (st) => st.erros.length > 0 && falhosDe(st).every(Boolean);
async function repeteFalhas(st) {
  await mesmaSequencia(st); const nomes = falhosDe(st);
  st.erros = []; delete st.estado[st.atual]; st.fase = "rodando"; caixaMontar(false);
  for (const n of nomes) await passo(st, n, REPETE[n]);
  await depoisDaEtapa(st);
}
function desenhaPausa(st) {
  const k = st.atual, ruim = st.erros.length > 0, prox = nucleo.proximaEtapa(st.ordem, k), box = caixaMontar(true);
  box.appendChild(tituloM(nomeEt(k) + (ruim ? ": algo não deu certo" : " " + (nucleo.etapaInfo(k).pronto || "pronto") + ". Confere?")));
  if (ruim) for (const e of st.erros) box.appendChild(elM("small", "display:block;color:#ffb547;margin-bottom:4px", e));
  else box.appendChild(textoM(OLHE[k] + " Pode ajustar à mão também: eu sigo do jeito que estiver. (Se depois refizer esta etapa, o ajuste à mão dela fica só na cópia guardada.)"));
  const repete = ruim && podeRepetir(st);
  if (repete) principal("Tentar de novo", "Só o que falhou, nesta mesma sequência", () => acaoMontar("Tentar de novo", repeteFalhas));
  (repete ? (...x) => box.appendChild(botaoM(...x)) : principal)(prox === "fim" ? (ruim ? "Terminar mesmo assim" : "Aprovar e terminar") : (ruim ? "Seguir mesmo assim: " : "Aprovar e seguir: ") + nomeEt(prox), "", () => acaoMontar("Montar: " + (prox === "fim" ? "terminar" : nomeEt(prox)), (s) => segueMontagem(s)));
  if (st.snap[k]) box.appendChild(botaoM("Refazer " + nomeEt(k), DICA_REFAZ[k], () => acaoMontar("Refazer " + nomeEt(k), (s) => refazEtapa(s, k))));
  if (prox === "legenda") box.appendChild(botaoTexto());
  if (prox !== "fim") {
    box.appendChild(botaoM("Pular " + nomeEt(prox), "", () => acaoMontar("Pular " + nomeEt(prox), pulaProxima)));
    box.appendChild(botaoM("Seguir sem parar até o fim", "Só para se algo der errado", () => acaoMontar("Montar até o fim", (s) => { s.direto = true; return segueMontagem(s); })));
  }
  box.appendChild(botaoParar());
}
async function pulaProxima(st) {
  const p = nucleo.proximaEtapa(st.ordem, st.atual); st.estado[p] = "pulou"; st.atual = p; st.erros = []; log("⏭ Pulei " + nomeEt(p) + ".");
  await segueMontagem(st);
}
function desenhaQualAvatar(st, vazia) {
  const box = caixaMontar(true);
  box.appendChild(tituloM("Qual avatar você está usando?"));
  box.appendChild(textoM(vazia ? "A V1 está vazia, então parece HeyGen." : "Já tem vídeo na V1, então parece Dream Face."));
  // os dois lado a lado, dentro da pergunta: um deles lá em cima, como botão principal, parecia que faltava
  const par = elM("div"); par.className = "qualAvatar"; box.appendChild(par);
  const op = (tipo, txt, sub) => { const b = botaoM(txt, sub, () => acaoMontar("Montar: avatar", (s) => { s.tipoAv = tipo; return segueMontagem(s, "avatar"); })); if (tipo === (vazia ? "heygen" : "dream")) b.className = "sugerido"; par.appendChild(b); };
  op("dream", "Dream Face", "O avatar inteiro já está na V1. Escolho os melhores trechos, acho os loops e cubro com b-roll");
  op("heygen", "HeyGen", "Ainda vou gerar o avatar. Escolho os trechos, e você exporta os .mp3 se quiser");
  box.appendChild(botaoM("Seguir sem avatar", "O b-roll pode entrar em qualquer lugar", () => acaoMontar("Montar: seguir sem avatar", (s) => { s.estado.avatar = "pulou"; return segueMontagem(s); })));
  box.appendChild(botaoParar());
}
function desenhaPausaAvatar(st) {
  const box = caixaMontar(true), dream = av.tipo === "dream";
  av.aoTrocar = (t) => { if (montarPend === st && st.atual === "avatar" && st.fase === "escolha") { st.tipoAv = t; guardaMontagem(); desenhaPausaAvatar(st); } };
  box.appendChild(tituloM("Onde o avatar aparece?"));
  box.appendChild(textoM("Em rosa, as frases que combinam com ele. Marque ou desmarque o que quiser; clicar no tempo leva a agulha até lá."));
  levaFrases(box);
  const bot = (txt, sub, nome, modo) => (modo === (dream ? "pintar" : "tudo") ? principal : (...x) => box.appendChild(botaoM(...x)))(txt, sub, () => acaoMontar(nome, async (s) => {
    await mesmaSequencia(s); s.erros = [];
    if (modo) { s.fase = "rodando"; guardaMontagem(); caixaMontar(false); await etAvatar(s, modo); return depoisDaEtapa(s); }
    s.estado.avatar = "pulou"; await segueMontagem(s);
  }));
  if (dream) {
    bot("Pintar e seguir", "O b-roll cobre tudo que não está rosa, inclusive os loops", "Montar: avatar", "pintar");
    bot("Pintar, exportar e seguir", "Igual, e também salva os .mp3 dos trechos", "Montar: avatar", "tudo");
  }
  else {
    bot("Pintar, exportar e seguir", "Salva os .mp3 dos trechos pro HeyGen e continua", "Montar: avatar", "tudo");
    bot("Só pintar e seguir", "Sem .mp3: o b-roll entra em tudo, menos no rosa", "Montar: avatar", "pintar");
  }
  bot("Seguir sem avatar", "Não pinta nada; o b-roll pode entrar em qualquer lugar", "Montar: seguir sem avatar", "");
  box.appendChild(botaoParar());
}
async function fimMontagem(st) {
  st.fase = "fim"; guardaMontagem();
  log("🪄 Edição montada no estilo " + ESTILOS_MONTAR[st.id].nome + ". Feito: " + [...new Set(st.feito)].join(" · ") + ".", "ok");
  // o que sobrou pro pente fino
  let resto = []; try { let pal = []; try { pal = (await falaDaSequencia(cfg())).palavras || []; } catch (e) {} resto = (await analisaRevisor(pal)).sug; } catch (e) {}
  if (resto.length) log("Pro pente fino (" + resto.length + "): " + resto.slice(0, 8).map((x) => fmt(x.t) + " " + x.titulo).join(" · ") + (resto.length > 8 ? " …" : ""), "aviso");
  else log("O Revisor não achou mais nada pra arrumar. Agora é com você: pente fino. ✂️", "ok");
  st.resto = resto.length; guardaMontagem(); desenhaFim(st); mostraCaixa();
}
function desenhaFim(st) {
  const box = caixaMontar(true);
  box.appendChild(tituloM("Montagem pronta: \"" + st.seqNome + "\""));
  box.appendChild(textoM((st.resto ? st.resto + " sugestão(ões) pro pente fino no Revisor. " : "") + "Quer mudar algo? Use \"Refazer daqui\" na etapa. O que você mexeu à mão depois dela fica só na cópia guardada."));
  if (st.aviso) box.appendChild(elM("small", "display:block;color:#ffb547;margin-bottom:4px", st.aviso));
  if (st.resto) box.appendChild(botaoM("Abrir o Revisor", "", () => $("bRevJanela").click()));
  principal("Concluir", "As cópias das etapas ficam no projeto", () => { montarPend = null; guardaMontagem(); caixaMontar(false); });
  if (st.copias.length) box.appendChild(botaoM("Concluir e apagar as cópias das etapas (" + st.copias.length + ")", "Só as que o Montar criou nesta montagem; depois não dá mais pra refazer", () => acaoMontar("Apagar cópias das etapas", async (s) => {
    if (!window.confirm("Apagar " + s.copias.length + " cópia(s) que o Montar criou nesta montagem? Não dá pra desfazer.\n\nA sequência \"" + s.seqNome + "\" e a original ficam.")) return;
    const r = await jsxJson("mp_apagarCopias(" + str(JSON.stringify(s.copias)) + ", " + str(s.seqId) + ")"); log(r.apagadas + " cópia(s) apagada(s).", "ok"); montarPend = null; guardaMontagem(); caixaMontar(false);
  })));
}
// abriu o painel de novo com uma montagem no meio: mostra onde parou
function retomaMontagem() {
  let st = null; try { const a = mxArq(); st = JSON.parse(a && fs.existsSync(a) ? fs.readFileSync(a, "utf8") : localStorage.getItem(MX_CHAVE) || "null"); } catch (e) {}
  if (!st || st.v !== 1 || !ESTILOS_MONTAR[st.id] || !Array.isArray(st.ordem)) return;
  montarPend = st; varsEstilo(ESTILOS_MONTAR[st.id]);
  for (const [k, v] of Object.entries(st.campos || {})) { const el = $(k); if (el) { if (el.type === "checkbox") el.checked = v; else el.value = v; } }
  try { desenhaEstilos(); carregaPerso(); } catch (e) {}
  if (st.auto && st.auto.length) auto = st.auto;
  if (st.fase === "fim") return desenhaFim(st);
  if (st.fase === "pausa") return desenhaPausa(st);
  desenhaRetoma(st);
}
function desenhaRetoma(st) {
  const box = caixaMontar(true), k = st.atual || st.ordem[0];
  box.appendChild(tituloM("Montagem no meio: " + nomeEt(k)));
  box.appendChild(textoM("Sequência \"" + st.seqNome + "\". " + (st.fase === "escolha" ? "Faltava você conferir a escolha." : "Ela parou no meio desta etapa; começa de novo, do ponto guardado.")));
  principal("Continuar de onde parei", "", () => acaoMontar("Continuar a montagem", (s) => (s.fase === "rodando" && s.snap[k] ? refazEtapa(s, k) : segueMontagem(s, k))));
  box.appendChild(botaoParar());
}
function botaoTexto() {
  return botaoM(ed && ed.previa ? "Texto conferido ✓" : "Conferir o texto da legenda", "Corrija o que o whisper errou antes da legenda ser gerada", () => tarefa("Conferir o texto", async () => { if (montarPend) await mesmaSequencia(montarPend); await conferirTexto(); log("Corrigiu? Volte pro Montar e siga a montagem.", "aviso"); }));
}
// 📋 previsão do plano: põe os b-rolls escolhidos numa cópia do mapa e roda as mesmas regras (cenas, destaques, transições, selos)
// pronta = os b-rolls já estão na timeline (nada de mentira)
async function previsaoPlano({ pronta } = {}) {
  const bruto = await jsxJson("mp_mapaTimeline()"), c = cfg(), mapa = nucleo.mapaComAvatar(bruto, avReserva(bruto.nome));
  const cortes = (mapa.video || []).filter((v) => v.tr === 0 && !v.extra).flatMap((v) => [v.ini, v.fim]);
  const marc = pronta ? [] : blocosBroll().map((b) => Object.assign({}, b.tr, { dur: b.dur }));   // cenas emendadas = um b-roll só
  const g = nucleo.grudaNosCortes(marc.map((t, i) => ({ k: i, t: t.ini, dur: t.dur })), cortes);
  const tri = parseInt($("r_trilha").value, 10) || 1;
  const falsos = g.map((x, i) => ({ tr: tri, i: 900 + i, ini: x.t, fim: x.t + x.dur, midia: marc[x.k].escolha.caminho, nome: marc[x.k].escolha.caminho.split(/[\\/]/).pop(), fx: [], extra: false }));
  const fake = Object.assign({}, mapa, { video: [...(mapa.video || []), ...falsos] });
  let palavras = []; try { palavras = (await falaDaSequencia(c)).palavras || []; } catch (e) {}
  const cenas = nucleo.cenasDaTimeline(fake);
  const estBr = $("l_estilo").value, estAv = estBr;   // um estilo no vídeo todo + editorial nos destaques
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
  const P = await previsaoPlano(); st.selosFora = st.selosFora || []; st.auto = auto; guardaMontagem();
  const pc = (t) => (100 * t / P.dur).toFixed(2) + "%", el = (tag, css, txt) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
  box.innerHTML = ""; box.style.display = "block";
  box.appendChild(el("div", "font-weight:700;margin:2px 0 4px", "Escolha dos b-rolls (" + ESTILOS_MONTAR[st.id].nome + ")"));
  const nSel = P.selos.filter((x) => !st.selosFora.some((t) => Math.abs(t - x.t) < 0.3)).length;
  box.appendChild(el("small", "display:block;opacity:.8;margin-bottom:6px", P.marc.length + " b-roll(s) · " + P.trans.length + " transição(ões) (" + [...new Set(P.trans.map((x) => x.trans))].join(", ") + ") · " + nSel + " selo(s) · " + P.ds.length + " destaque(s) · legenda " + P.estAv + " no avatar e " + P.estBr + " no b-roll" + ($("mx_homens").checked ? " · 👴 b-roll só homens idosos" : "")));
  // régua do tempo: cinza = avatar, roxo = b-roll, laranja = destaque, branco = transição, azul = selo
  const bar = el("div", "position:relative;height:26px;border-radius:5px;background:#2a2a2e;overflow:hidden;margin-bottom:2px");
  for (const c of P.cenas) bar.appendChild(el("div", "position:absolute;top:0;bottom:0;left:" + pc(c.ini) + ";width:" + pc(c.fim - c.ini) + ";background:" + (c.tipo === "avatar" ? "#55555c" : "#8C51FF")));
  for (const x of P.g) if (P.marc[x.k].escolha.material) bar.appendChild(el("div", "position:absolute;top:0;bottom:0;left:" + pc(x.t) + ";width:" + pc(x.dur) + ";background:#3ecf8e"));
  for (const d of P.ds) bar.appendChild(el("div", "position:absolute;bottom:0;height:7px;left:" + pc(d.ini) + ";width:" + pc(d.fim - d.ini) + ";background:#ff9a3c"));
  for (const t of P.trans) { const m = el("div", "position:absolute;top:0;bottom:0;width:2px;background:#fff;left:" + pc(t.t)); m.title = "Transição " + t.trans + " em " + fmt(t.t); bar.appendChild(m); }
  for (const s of P.selos) { const m = el("div", "position:absolute;top:2px;width:9px;height:9px;border-radius:50%;background:#55d6ff;left:calc(" + pc(s.t) + " - 4px)"); m.title = "Selo " + s.texto; bar.appendChild(m); }
  box.appendChild(bar);
  box.appendChild(el("small", "display:block;opacity:.6;margin-bottom:6px", "cinza avatar · roxo b-roll · verde material do bloco · laranja destaque · branco transição · azul selo · 0 a " + fmt(P.dur)));
  // b-rolls: miniatura (clique = galeria pra trocar), fala, liga/desliga
  auto.forEach((tr, i) => {
    if (!tr.escolha && !tr.marcado) return;
    const lin = el("div", "display:flex;gap:6px;align-items:center;margin:3px 0;" + (tr.marcado ? "" : "opacity:.45") + (tr.liga || (auto[i + 1] && auto[i + 1].liga) ? ";background:rgba(140,81,255,.12);border:1px solid #8C51FF;border-radius:6px;padding:2px 4px" : ""));
    const cb = el("input"); cb.type = "checkbox"; cb.checked = tr.marcado; cb.title = "Liga/desliga este b-roll";
    cb.addEventListener("change", () => { marcaGrupo(tr, cb.checked); redesenhaTudo(); });
    const mini = tr.escolha ? quadroScrub(tr.escolha) : el("div", "", "—"); if (!tr.escolha) mini.className = "quadro"; else seloMat(mini, tr.escolha);
    mini.title = "Clique pra trocar este b-roll"; mini.addEventListener("click", () => abrirGaleria(tr));
    const tx = el("div", "flex:1;min-width:0;font-size:11px;line-height:1.3");
    tx.appendChild(botaoTempo(tr.ini)); tx.appendChild(el("b", "", tr.dur.toFixed(1) + " s  ")); tx.appendChild(document.createTextNode(tr.texto));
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
  const bt = el("div", "margin-top:8px");
  $("mx_principal").innerHTML = ""; principal("Colocar os b-rolls", "", () => acaoMontar("Montar: b-roll", async (s2) => { await mesmaSequencia(s2); s2.auto = auto; Object.assign(s2, { fase: "rodando", erros: [] }); guardaMontagem(); caixaMontar(false); await etBroll(s2); await depoisDaEtapa(s2); }));
  bt.appendChild(botaoM("Escolher tudo de novo", "Nova busca; as trocas que você fez aqui se perdem", () => acaoMontar("Montar: escolher b-rolls de novo", async (s2) => { await mesmaSequencia(s2); if (await escolheBroll(s2)) await desenhaPlano(); })));
  bt.appendChild(botaoM("Seguir sem b-roll", "", () => acaoMontar("Montar: sem b-roll", async (s2) => { s2.estado.broll = "pulou"; await segueMontagem(s2); })));
  if (st.ordem.includes("legenda")) bt.appendChild(botaoTexto());
  bt.appendChild(botaoParar());
  box.appendChild(bt);
}
$("bMontar").addEventListener("click", () => tarefa("🪄 Montar edição", fazMontar));
