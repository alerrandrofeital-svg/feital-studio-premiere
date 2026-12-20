// partes/trilha.js — aba Montar: a trilha de etapas. Só mostra o andamento (montar.js é quem roda) e espelha os ajustes das outras abas.
const svgT = (n) => '<svg class="i" aria-hidden="true"><use href="#t-' + n + '"/></svg>';
const ICONE_T = { feita: svgT("check"), agora: svgT("gira"), pausa: svgT("pause"), revisa: svgT("olho"), falhou: svgT("alerta"), pulou: svgT("pula") };
const DIZ_T = { feita: "pronto", agora: "rodando", pausa: "esperando você", revisa: "pra você conferir", falhou: "precisa de você", pulou: "pulada", fora: "não entrou", desligada: "desligada", espera: "" };
const tempoT = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const etapasT = nucleo.ETAPAS.map(({ k }) => { const li = $("et_" + k), q = (c) => li.querySelector(c); return { k, li, no: q(".no"), txt: q(".estTxt"), res: q(".tRes"), vaga: q(".vaga"), chave: q(".cab .chave"), padrao: q(".tRes").textContent }; });
let seqT = null, vistoT = "", releT = false, querT = null;   // querT = { seq, ver: "nova" | "montagem" }: o que você escolheu ver nesta sequência

// a montagem guardada é de outra sequência? A pronta (ou de outro projeto) sai da frente e a trilha fica livre pra sequência aberta;
// a que está no meio, no mesmo projeto, continua à vista (você pode só estar comparando com a cópia), com um atalho pra começar outra
function outraT(st) {
  if (!st || ocupado || !seqT || seqT.id === st.seqId) return null;
  const outroProjeto = !!st.projeto && !!seqT.projeto && st.projeto.toLowerCase() !== seqT.projeto.toLowerCase();
  if (!seqT.id) return outroProjeto ? (querT && querT.seq === "" ? querT.ver : "nova") : null;   // projeto novo, ainda sem sequência
  if (!outroProjeto && seqT.nome === st.seqNome) return null;
  return querT && querT.seq === seqT.id ? querT.ver : st.fase === "fim" || outroProjeto ? "nova" : "montagem";
}
const novaT = () => outraT(montarPend) === "nova";

// em que pé está cada etapa, só com o que a montagem guardou
function estadoT(st, k) {
  if (!st) return "espera";
  if (!st.ordem.includes(k)) return "fora";
  const e = st.estado[k], aqui = k === st.atual && st.fase !== "fim";
  if (aqui && st.fase === "escolha") return k === "avatar" ? "pausa" : "revisa";
  if (aqui && st.fase === "pausa") return e === "falhou" ? "falhou" : "revisa";
  if (aqui && !e) return ocupado ? "agora" : "pausa";
  return e === "ok" ? "feita" : e === "falhou" ? "falhou" : e === "pulou" ? "pulou" : "espera";
}
function desenhaTrilha() {
  const ver = outraT(montarPend), nova = ver === "nova", st = nova ? null : montarPend, box = $("mx_planoBox"), rodando = !!st && ocupado && st.fase !== "fim";
  if (rodando) { seqT = null; releT = true; } else if (releT && !ocupado) { releT = false; leSeqT(); }   // o corte troca a sequência aberta: lê de novo no fim
  // a montagem parou no meio por um erro fora das etapas: oferece continuar, em vez de ficar sem botão nenhum
  if (st && !ocupado && (st.fase === "rodando" || st.fase === "voltando") && !$("mx_principal").children.length) desenhaRetoma(st);
  const ult = rodando ? [...logEl.children].slice(-3).map((d) => [d.className, d.textContent.trim()]) : [];
  const visto = JSON.stringify([ver, st && [st.ordem, st.atual, st.fase, st.estado, st.res, st.pausar, st.seqNome], ocupado, ult, seqT, etapasT.map((e) => e.chave.checked), $("mx_principal").children.length, box.style.display]);
  if (visto === vistoT) return; vistoT = visto;
  $("aba-ini").classList.toggle("montando", !!st); $("aba-ini").classList.toggle("nova", nova);
  const av0 = $("t_outra"); av0.innerHTML = ""; av0.style.display = ver ? "" : "none";
  if (ver) {
    const m = montarPend, b = elM("button", "", nova ? (m.fase === "fim" ? "Ver a montagem pronta" : "Voltar pra montagem parada") : "Montar a sequência aberta"); b.className = "tLink";
    b.addEventListener("click", () => { querT = { seq: seqT.id, ver: nova ? "montagem" : "nova" }; desenhaTrilha(); });
    av0.appendChild(elM("span", "", nova ? (m.fase === "fim" ? "Montagem pronta: " : "Montagem no meio: ") + m.seqNome : "A sequência aberta é outra: " + seqT.nome)); av0.appendChild(b);
  }
  etapasT.forEach(({ k, li, no, txt, res, vaga, chave, padrao }, i) => {
    let e = estadoT(st, k); if (!st && !chave.checked) e = "desligada";
    li.className = "etapa " + e + (st && k === st.atual && st.fase !== "fim" ? " aberta" : "");
    no.innerHTML = ICONE_T[e] || String(i + 1); txt.textContent = DIZ_T[e];
    res.textContent = (st && st.estado[k] === "ok" && st.res && st.res[k]) || padrao;
    for (const x of [...vaga.children]) if (x !== box) vaga.removeChild(x);
    if (e === "agora") { const l = elM("ul"); l.className = "passos"; for (const [c, t] of ult) { const p = elM("li", "", t); p.className = c; l.appendChild(p); } vaga.appendChild(l); }
    if (st && !ocupado && nucleo.podeVoltar(st, k) && (k !== st.atual || st.fase === "fim")) {
      const b = elM("button", "", "Refazer daqui"); b.className = "tLink"; b.title = DICA_REFAZ[k] + ". O que veio depois também é refeito."; b.addEventListener("click", () => refazClique(k)); vaga.appendChild(b);
    }
  });
  // o quadro da pausa fica dentro da etapa em que ela parou; no fim, em cima da trilha
  const casa = st && st.fase !== "fim" ? (etapasT.find((e) => e.k === (st.atual || st.ordem[0])) || {}).vaga : $("t_topo");
  if (casa && box.parentNode !== casa) casa.appendChild(box);
  const temPrincipal = !nova && $("mx_principal").children.length > 0;
  $("bMontar").style.display = st || temPrincipal ? "none" : ""; $("bPausar").style.display = rodando ? "" : "none"; $("mx_principal").style.display = rodando ? "none" : "";
  $("bPausar").textContent = st && st.pausar ? "Vou parar no fim desta etapa" : "Pausar depois desta etapa";
  const n = st ? st.ordem.indexOf(st.atual) + 1 : 0, ligadas = etapasT.filter((e) => e.chave.checked).length;
  $("t_dica").textContent = rodando ? "Etapa " + n + " de " + st.ordem.length : !st ? (ligadas ? ligadas + " etapas ligadas. A sequência original não é mexida." : "Ligue pelo menos uma etapa.") : st.fase === "fim" ? "Agora é o seu pente fino." : "Parei na etapa " + n + " de " + st.ordem.length + ". Dá pra continuar outro dia.";
  $("bMontar").disabled = !ligadas;
  const nome = st ? st.seqNome : seqT && seqT.id ? seqT.nome : "Nenhuma sequência aberta"; $("t_seq").textContent = $("t_seq").title = nome;
  $("t_info").textContent = !st && seqT && !seqT.id ? "crie ou abra uma sequência" : seqT && seqT.id && (!st || st.seqNome === seqT.nome) ? tempoT(seqT.duracao || 0) : st ? "sequência da montagem" : "";
  $("mx_estilo").disabled = !!st;
}

// ---------- ajustes: cópias dos campos que moram nas outras abas ----------
const espelhosT = [...document.querySelectorAll("[data-espelho]")].map((c) => ({ c, id: c.dataset.espelho, orig: $(c.dataset.espelho) })).filter((x) => x.orig);
for (const { c, id, orig } of espelhosT) {
  if (c.tagName === "SELECT") for (const o of $(c.dataset.lista || id).options) { const n = document.createElement("option"); n.value = o.value; n.textContent = o.textContent; c.appendChild(n); }
  c.addEventListener("change", () => {
    const v = valorDe(c); if (c.type === "checkbox") orig.checked = v; else orig.value = v;
    if (id in ESTILOS_MONTAR[$("mx_estilo").value].campos) { mxAjuste[id] = v; $("mx_estilo").dispatchEvent(new Event("change")); }   // vale por cima do estilo
    orig.dispatchEvent(new Event("change"));
    if (id === "l_estilo") { try { desenhaEstilos(); carregaPerso(); } catch (e) {} }
    if (montarPend && !novaT()) guardaMontagem();
  });
}
// antes de montar mostra o que o estilo vai usar; com a montagem andando, o que está valendo
function leEspelhos() {
  const campos = ESTILOS_MONTAR[$("mx_estilo").value].campos, livre = !montarPend || novaT();
  for (const { c, id, orig } of espelhosT) {
    if (document.activeElement === c) continue;
    const v = livre && id in mxAjuste ? mxAjuste[id] : livre && id in campos ? campos[id] : valorDe(orig);
    if (c.type === "checkbox") c.checked = !!v; else c.value = v;
  }
  if ($("mx_cam").checked || $("mx_rev").checked) $("t_acab").checked = true; else $("t_acab").checked = false;
}
$("t_acab").addEventListener("change", () => { for (const k of ["mx_cam", "mx_rev"]) { $(k).checked = $("t_acab").checked; $(k).dispatchEvent(new Event("change")); } desenhaTrilha(); });
$("t_frases").addEventListener("click", () => { window.mpAbrirAba("leg"); $("caixaFrases").open = true; $("caixaFrases").scrollIntoView({ block: "start" }); });
$("bPausar").addEventListener("click", () => { if (montarPend) { montarPend.pausar = !montarPend.pausar; desenhaTrilha(); } });
const naTrilha = () => $("aba-ini").classList.contains("on");
setInterval(() => { if (naTrilha()) { leEspelhos(); desenhaTrilha(); } }, 400);
async function leSeqT() { if (!naTrilha() || ocupado || document.hidden) return; try { const i = await jsxJson("mp_info()"); seqT = { nome: i.nome, duracao: i.duracao, id: i.id, projeto: i.projeto || "" }; }
  catch (e) { try { const p = await jsxJson("mp_projeto()"); seqT = { nome: "", duracao: 0, id: "", projeto: p.projeto || "" }; } catch (e2) { seqT = null; } } }
setInterval(leSeqT, 3000); setTimeout(leSeqT, 300);
