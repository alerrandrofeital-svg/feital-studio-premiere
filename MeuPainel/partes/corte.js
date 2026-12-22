// partes/corte.js — corte de silêncio, takes repetidos e primeiro corte
// ---------- ✂️ corte de silêncio e de takes repetidos ----------
const K_CAMPOS = ["k_limiar", "k_folga", "k_takes", "k_marcas"];
(function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_corte") || "{}"); } catch (e) {}
  for (const k of K_CAMPOS) if (s[k] != null) { if ($(k).type === "checkbox") $(k).checked = s[k]; else $(k).value = s[k]; } })();
for (const k of K_CAMPOS) $(k).addEventListener("change", () => { const s = {}; for (const x of K_CAMPOS) s[x] = $(x).type === "checkbox" ? $(x).checked : $(x).value; try { localStorage.setItem("meupainel_corte", JSON.stringify(s)); } catch (e) {} });
let corte = null; // { palavras, clipes, desligados, plano }
const fmt = (x) => (x >= 60 ? Math.floor(x / 60) + ":" + String(Math.round(x % 60)).padStart(2, "0") : x.toFixed(1) + " s");
function opcoesCorte() { return { limiar: parseFloat($("k_limiar").value) || 0.45, folga: parseFloat($("k_folga").value) || 0.12, takes: $("k_takes").checked, desligados: corte ? corte.desligados : [], silencios: corte ? corte.silencios : [], blocos: corte ? corte.blocos : null, marcas: corte && $("k_marcas").checked ? corte.marcas : [] }; }
function desenhaCorte() {
  const box = $("k_res"); box.innerHTML = "";
  if (!corte) return;
  const p = corte.plano = nucleo.planoDeCorte(corte.palavras, corte.clipes, opcoesCorte());
  const resumo = document.createElement("div"); resumo.className = "resumo";
  resumo.textContent = fmt(p.durAntes) + " → " + fmt(p.durDepois) + " (tira " + fmt(p.durAntes - p.durDepois) + ") · " + p.manter.length + " pedaços · " + p.tiradas.length + " take(s) repetido(s)";
  box.appendChild(resumo);
  const todos = corte.blocos.length;
  if ($("k_takes").checked && !corte.comTakes) { const t = document.createElement("small"); t.className = "desc"; t.textContent = "Pra achar takes repetidos, clique em Analisar de novo com a caixinha marcada."; box.appendChild(t); }
  const candidatos = $("k_takes").checked ? nucleo.planoDeCorte(corte.palavras, corte.clipes, Object.assign({}, opcoesCorte(), { desligados: [] })).tiradas : [];
  if (candidatos.length) { const t = document.createElement("small"); t.className = "desc"; t.textContent = "Takes que vão sair (de " + todos + " frases). Desmarque o que deve ficar; clique no texto pra ir até ele na linha do tempo."; box.appendChild(t); }
  for (const tk of candidatos) {
    const d = document.createElement("label"); d.className = "check take";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !corte.desligados.includes(tk.id);
    cb.addEventListener("change", () => { corte.desligados = cb.checked ? corte.desligados.filter((x) => x !== tk.id) : corte.desligados.concat([tk.id]); desenhaCorte(); });
    const sp = document.createElement("span"); sp.textContent = tk.t.toFixed(1) + "s  " + tk.texto; sp.addEventListener("click", (e) => { e.preventDefault(); jsx("mp_irPara(" + tk.t + ")"); });
    d.appendChild(cb); d.appendChild(sp); box.appendChild(d);
  }
  $("bCortar").style.display = "block";
}
for (const k of K_CAMPOS) $(k).addEventListener("change", desenhaCorte);
const fazAnalisarCorte = async () => {
  const c = cfg();
  const { info, palavras } = await falaDaSequencia(c);
  const { clipes, fonte, semMidia } = await jsxJson("mp_clipes()");
  if (semMidia) throw new Error("O corte precisa da fala como arquivo na A1 ou na V1 (não funciona com sequência aninhada). Abra a sequência de dentro e corte lá.");
  if (!palavras.length) throw new Error("Não achei fala na V1/A1.");
  // o silêncio é medido no áudio (o whisper estica as palavras por cima das pausas)
  // e cada pedaço de fala entre pausas é transcrito separado, pra achar takes repetidos
  let silencios = [], blocos = [];
  for (const [i, cl] of clipes.entries()) {
    if (!cl.midia || !fs.existsSync(cl.midia)) continue;
    const sil = await nucleo.detectarSilencios(cl, c);
    silencios = silencios.concat(sil);
    if ($("k_takes").checked) { log(`Clipe ${i + 1}/${clipes.length}: ${sil.length} pausa(s) medidas; transcrevendo os pedaços de fala pra achar takes…`); blocos = blocos.concat(await nucleo.transcreverBlocos(cl, sil, c)); }
    else log(`Clipe ${i + 1}/${clipes.length}: ${sil.length} pausa(s) medidas`);
  }
  const marcas = nucleo.marcasDeSecao(palavras);
  if (marcas.length) log(marcas.length + " marcação(ões) falada(s): " + marcas.map((m) => m.secao + " em " + fmt(m.t)).join(", ") + ($("k_marcas").checked ? " (saem no corte)" : ""));
  corte = { info, palavras, clipes, fonte, silencios, blocos, marcas, comTakes: $("k_takes").checked, desligados: [] }; desenhaCorte();
  log("Análise pronta: " + $("k_res").firstChild.textContent, "ok");
};
$("bCorteAnalisar").addEventListener("click", () => tarefa("Analisar silêncios e takes", fazAnalisarCorte));
const fazCortar = async () => {
  if (!corte || !corte.plano) throw new Error("Clique em Analisar primeiro.");
  const p = corte.plano, marcasCorte = corte.marcas || [];
  const fps = (await jsxJson("mp_info()")).fps || 30, q = (x) => Math.round(x * fps) / fps;
  p.manter = p.manter.map((m) => ({ ...m, ini: q(m.ini), fim: q(m.fim) })).filter((m) => m.fim > m.ini);
  // vários criativos na mesma sequência: cada um é cortado por dentro e continua separado dos outros
  p.manter = nucleo.posicionarPedacos(p.manter, corte.clipes, { fps });
  const nBlocos = nucleo.blocosDeClipes(corte.clipes).length;
  if (nBlocos > 1) log(nBlocos + " criativos separados por espaço vazio: cada um é cortado no seu lugar.");
  // já tinha avatar pintado? lê as cores de agora (com os seus ajustes à mão) pra levar pra sequência cortada
  let avAntes = []; const corAv = parseInt($("v_cor").value, 10);
  if (avReserva(corte.info.nome).length) try { avAntes = nucleo.blocosRosa((await clipesDaCor(corAv, "a", 0)).clipes).map((b) => ({ ini: b.ini, fim: b.fim })); } catch (e) { log("  Não consegui ler os trechos do avatar (" + e.message + ").", "aviso"); }
  const r = await jsxJson("mp_sequenciaCortada(" + str(JSON.stringify(p.manter.map((m) => ({ clipe: m.clipe, ini: m.ini, fim: m.fim, t: m.t })))) + ", " + str(corte.fonte || "") + ")");
  log("Sequência \"" + r.nome + "\" criada: " + r.pedacos + " pedaços, " + fmt(r.duracao) + ". A original ficou intacta.", "ok");
  for (const e of r.erros || []) log("  " + e, "aviso");
  // monta o áudio já cortado (direto das mídias, pelos tempos do plano) e transcreve ele:
  // os tempos saem certos pra sequência nova e servem de guia pra trilha
  try {
    const c = cfg();
    const info = await jsxJson("mp_info()"); const { clipes } = await jsxJson("mp_clipes()");
    const arq = arqTransc(info, clipes), wav = arq.replace(/\.json$/, ".wav");
    const durTotal = await nucleo.audioDosPedacos(p.manter, corte.clipes, wav, c);
    log("Transcrevendo o áudio cortado (" + fmt(durTotal) + ")…");
    // o texto continua vindo do roteiro (Feital Voz): sem isso a sequência cortada voltava pro texto do whisper
    const novas = aplicaRoteiro(await nucleo.transcreverClipe({ midia: wav, entrada: 0, saida: durTotal, inicio: 0, fim: durTotal }, c, log), clipes);
    fs.writeFileSync(arq, JSON.stringify(novas));
    log("Sequência nova transcrita (" + novas.length + " palavras).", "ok");
    if (marcasCorte.length) {
      const secoes = marcasCorte.map((mk) => { const pc = p.manter.find((m) => m.t0 >= mk.f - 0.05); return pc ? { secao: mk.secao, t: pc.t } : null; }).filter(Boolean);
      fs.writeFileSync(arq.replace(/\.json$/, ".secoes.json"), JSON.stringify(secoes));
    }
  } catch (e) { log("Não consegui transcrever o áudio cortado (a próxima ação transcreve a sequência): " + e.message, "aviso"); }
  guardaReserva(r.nome, null);
  const avNovos = (avAntes.length ? nucleo.grudaNosPedacos(nucleo.levarTrechos(avAntes, p.manter), (await jsxJson("mp_clipes()")).clipes, [], { raio: 0.12, junta: 0.12 }) : []).map((x) => ({ ini: q(x.ini), fim: q(x.fim) }));
  if (avNovos.length) try {
    await pintaSegs(await jsxJson("mp_info()"), avNovos, corAv);
    log("🎭 " + avNovos.length + " trecho(s) de avatar vieram junto, na mesma cor. Se você já tinha exportado os .mp3 antes do corte, exporte de novo: os áudios agora têm outro tempo.", "ok");
  } catch (e) { log("Não consegui levar as cores do avatar (" + e.message + "). Escolha os trechos de novo na sequência cortada.", "aviso"); }
  corte = null; $("k_res").innerHTML = ""; $("bCortar").style.display = "none";
};
$("bCortar").addEventListener("click", () => tarefa("Criar sequência cortada", fazCortar));

// ---------- ⚡ primeiro corte ----------
const P_CAMPOS = ["p_corte", "p_nivel", "p_sfx", "p_trilha", "p_musica", "p_vol", "p_atr", "p_leg", "p_broll", "p_revisar"];
(function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_primeiro") || "{}"); } catch (e) {}
  for (const k of P_CAMPOS) if (s[k] != null) { if ($(k).type === "checkbox") $(k).checked = s[k]; else $(k).value = s[k]; } })();
for (const k of P_CAMPOS) $(k).addEventListener("change", () => { const s = {}; for (const x of P_CAMPOS) s[x] = $(x).type === "checkbox" ? $(x).checked : $(x).value; try { localStorage.setItem("meupainel_primeiro", JSON.stringify(s)); } catch (e) {} });

// trilha: busca no índice de áudio, faz o ducking com a voz da sequência e coloca em 0 s
// 🎵 pastas de música do painel (cada subpasta = um clima) e as que já foram usadas (pra variar entre os testes)
const MUSICA_PADRAO = ["F:/Assets vídeos/Banco de ÁUDIO/Músicas", "F:/Assets vídeos/Organizado/Criativos e projetos/2026-08 Agosto/musicas para criativos não excluir", path.join(require("os").homedir(), "Documents", "Feital Studio", "musicas")];
if (PORTATIL) MUSICA_PADRAO.push(path.join(DIR, "dados", "musicas"));   // as que vêm no instalador (feitas com IA, livres pra usar)
const pastasMusica = () => { const v = ($("p_mpastas") && $("p_mpastas").value.trim()) || ""; return (v ? v.split(";") : MUSICA_PADRAO).map((x) => x.trim()).filter((x) => x && fs.existsSync(x)); };
const musicasDoPainel = () => nucleo.listarMusicas(pastasMusica());
const musicasUsadas = () => { try { return JSON.parse(localStorage.getItem("meupainel_musicas_usadas") || "{}"); } catch (e) { return {}; } };
function marcaMusicaUsada(cam) { const u = musicasUsadas(); u[cam] = Date.now(); const ks = Object.keys(u).sort((a, b) => u[b] - u[a]).slice(0, 300); localStorage.setItem("meupainel_musicas_usadas", JSON.stringify(Object.fromEntries(ks.map((k) => [k, u[k]])))); }
// uma música por criativo da sequência aberta (mantém as que você já escolheu, se a quantidade bater)
// timeline no jeito de exportar (H1 ··· H2 ··· corpo): a música não vai nos pedaços, entra em cada versão na exportação
function criativosDaSeq(clipes) {
  const pecas = nucleo.blocosDeClipes(clipes).map((b) => ({ ini: b.ini, fim: b.fim }));
  const crs = nucleo.criativosHookCorpo(pecas);
  return { pecas, crs, hookCorpo: $("e_juntar").checked && crs.some((c) => c.hooks.length && c.corpo != null) };
}
const chaveMusSeq = (id) => "meupainel_musicas_seq_" + id;
async function escolheMusicasSeq(atuais) {
  const lista = musicasDoPainel(); if (!lista.length) throw new Error("Nenhuma música nas pastas de música (" + (pastasMusica().join("; ") || "nenhuma pasta achada") + ").");
  const cs = criativosDaSeq((await jsxJson("mp_clipes()")).clipes);
  const n = Math.max(1, cs.hookCorpo ? cs.crs.length : cs.pecas.length);
  if (atuais && atuais.length === n && atuais.every((x) => fs.existsSync(x))) return atuais;
  return nucleo.escolherMusicas(lista, n, { clima: $("p_clima").value || "variar", usadas: musicasUsadas() });
}
// opções do clima: as subpastas das pastas de música
function atualizaClimas() {
  const climas = nucleo.climasDe(musicasDoPainel());
  for (const sel of [$("p_clima"), ...document.querySelectorAll('[data-espelho="p_clima"]')]) {
    if (!sel) continue; const v = sel.value || localStorage.getItem("meupainel_clima") || "variar";
    [...sel.options].filter((o) => o.dataset.clima).forEach((o) => o.remove());
    for (const c of climas) { const o = document.createElement("option"); o.value = c; o.dataset.clima = "1"; o.textContent = "🎵 " + c; sel.insertBefore(o, sel.querySelector('option[value="indice"]')); }
    sel.value = [...sel.options].some((o) => o.value === v) ? v : "variar";
  }
}
setTimeout(() => { try {
  const pm = $("p_mpastas"); pm.value = localStorage.getItem("meupainel_musica_pastas") || ""; pm.placeholder = MUSICA_PADRAO.join(" ; ");
  pm.addEventListener("change", () => { localStorage.setItem("meupainel_musica_pastas", pm.value.trim()); atualizaClimas(); });
  $("p_clima").addEventListener("change", () => localStorage.setItem("meupainel_clima", $("p_clima").value));
  atualizaClimas();
} catch (e) {} }, 1500);
async function fazTrilha(c, { escolhidas } = {}) {
  const info = await jsxJson("mp_info()");
  let { clipes } = await jsxJson("mp_clipes()");
  if (criativosDaSeq(clipes).hookCorpo) {   // H1 ··· H2 ··· corpo: só guarda a escolha; a música entra inteira em cada versão ao exportar
    const esc = escolhidas && escolhidas.length ? escolhidas : await escolheMusicasSeq(null);
    localStorage.setItem(chaveMusSeq(info.id || info.nome), JSON.stringify(esc));
    log("🎵 Timeline com hooks e corpo: a música não vai nos pedaços. Ela entra contínua em cada versão (H1+corpo, H2+corpo) quando você exportar no 📦 Exportar.", "ok");
    esc.forEach((m, k) => log("  criativo " + (k + 1) + ": " + path.basename(m)));
    return;
  }
  const vozCortada = arqTransc(info, clipes).replace(/\.json$/, ".wav");
  if (fs.existsSync(vozCortada)) clipes = [{ midia: vozCortada, entrada: 0, saida: info.duracao, inicio: 0, fim: info.duracao }];
  // 🎵 das suas pastas de música (uma por criativo); "🔎 Buscar no índice" mantém o jeito antigo
  let m = null;
  if (!escolhidas && $("p_clima").value !== "indice" && musicasDoPainel().length) escolhidas = await escolheMusicasSeq(null);
  if (!escolhidas || !escolhidas.length) {
    const q = $("p_musica").value.trim() || "trilha calma inspiradora";
    if (!srv) log("Carregando a IA de busca (só na primeira vez)…");
    const r = await pedir({ cmd: "buscar_audio", q, n: 15, tipo: "musica" });
    const lista = r.resultados.filter((x) => (x.duracao || 0) >= 20 && fs.existsSync(x.caminho));
    m = lista.find((x) => x.duracao >= info.duracao) || lista[0];
    if (!m) throw new Error("Não achei música pra \"" + q + "\".");
    log("Trilha: " + m.caminho.split(/[\\/]/).pop() + " (" + Math.round(m.duracao) + " s)");
  }
  const raiz = info.projeto ? path.join(path.dirname(info.projeto), "MeuPainel-trilhas") : path.join(require("os").homedir(), "Documents", "MeuPainel-trilhas");
  fs.mkdirSync(raiz, { recursive: true });
  // a música vai numa trilha vazia, que não seja a A1 (voz) nem a trilha dos SFX
  const pedida = parseInt($("p_atr").value, 10);
  const { trilhas } = await jsxJson("mp_trilhasAudio()");
  const livre = (i) => i !== 0 && i !== c.trilha && trilhas[i] && trilhas[i].vazia;
  let tri = livre(pedida) ? pedida : (trilhas.find((x) => livre(x.i)) || {}).i;
  if (tri == null) {   // os efeitos ocuparam tudo: a música ganha uma trilha nova embaixo
    const n = Math.max(trilhas.length, c.trilha + 1), g = await jsxJson("mp_garanteAudio(" + (n + 1) + ")");
    if (g.trilhas <= n) throw new Error("Todas as trilhas de áudio têm som e não consegui criar a A" + (n + 1) + " pra música. Crie uma trilha de áudio (botão direito no cabeçalho das trilhas) e clique em Tentar de novo.");
    tri = n; log("As trilhas de áudio já tinham som: criei a A" + (tri + 1) + " pra música.", "ok");
  } else if (tri !== pedida) log("A A" + (pedida + 1) + " " + (pedida === c.trilha ? "é a trilha dos SFX" : "não está vazia") + "; a música vai na A" + (tri + 1) + ".", "aviso");
  // um criativo por bloco de clipes da V1/A1 (separados por espaço vazio): cada um ganha a sua música
  const seqClipes = (await jsxJson("mp_clipes()")).clipes;
  const blocos = nucleo.blocosDeClipes(seqClipes);
  let abaixo = parseFloat($("p_vol").value); if (!(abaixo >= 6)) abaixo = 16;   // (valor antigo 0,22 etc. → média)
  if (blocos.length > 1) log(blocos.length + " criativos na sequência: uma música pra cada.");
  for (const [k, b] of blocos.entries()) {
    const dur = b.fim - b.ini;
    const voz = fs.existsSync(vozCortada) ? [{ midia: vozCortada, entrada: b.ini, saida: b.fim, inicio: 0, fim: dur }]
      : b.clipes.map((i) => ({ ...seqClipes[i], inicio: seqClipes[i].inicio - b.ini, fim: seqClipes[i].fim - b.ini }));
    const saida = path.join(raiz, info.nome.replace(/[\\/:*?"<>|]/g, "_") + (blocos.length > 1 ? "-criativo" + (k + 1) : "") + "-trilha-" + carimbo() + ".wav");
    log("Criativo " + (k + 1) + "/" + blocos.length + ": ajustando o volume da música pela voz…");
    const mus = escolhidas ? { caminho: escolhidas[k % escolhidas.length], duracao: 0 } : m;
    if (escolhidas) { log("  🎵 " + path.basename(mus.caminho)); marcaMusicaUsada(mus.caminho); }
    const duck = await nucleo.trilhaComDucking({ clipes: voz, musica: mus.caminho, dur, saida, cfg: c, abaixo, inicioMusica: mus.duracao > dur + 20 ? Math.min(8, mus.duracao * 0.05) : 0 });
    const ri = await jsxJson("mp_inserir(" + str(JSON.stringify([{ arquivo: saida, t: b.ini }])) + ", " + tri + ", \"Música\")");
    for (const e of ri.erros || []) log("  " + e, "aviso");
    log("  música na A" + (tri + 1) + " em " + fmt(b.ini) + ": volume constante, " + abaixo + " dB abaixo da voz (sem pontos de volume).", "ok");
  }
}

const fazPrimeiroCorte = async () => {
  const c = cfg(), t0 = Date.now();
  const etapa = async (nome, fn) => {
    log("▶ " + nome, "titulo");
    try { await fn(); return true; } catch (e) { log("  " + nome + " falhou: " + e.message, "erro"); return false; }
  };
  if ($("p_corte").checked) {
    const ok = await etapa("Cortar pausas", async () => { await fazAnalisarCorte(); await fazCortar(); });
    if (!ok) { log("Parei aqui: sem o corte, as outras etapas ficariam fora do lugar.", "aviso"); return; }
  }
  if ($("p_nivel").checked) await etapa("Nivelar a voz", fazNivelarVoz);
  if ($("p_sfx").checked) await etapa("SFX pela fala", fazSfxFala);
  if ($("p_trilha").checked) await etapa("Trilha", () => fazTrilha(c));
  if ($("p_leg").checked) await etapa("Legenda animada", fazLegenda);
  if ($("p_broll").checked) {
    await etapa("B-roll pela fala", async () => {
      await fazSugerirBroll();
      if ($("p_revisar").checked) { if (window.mpAbrirAba) window.mpAbrirAba("vid"); log("Revise os b-rolls na ferramenta B-roll e clique em \"Colocar os marcados\".", "aviso"); }
      else await fazColocarBroll();
    });
  }
  log("Primeiro corte pronto em " + Math.round((Date.now() - t0) / 1000) + " s.", "ok");
};
$("bPrimeiro").addEventListener("click", () => tarefa("Primeiro corte", fazPrimeiroCorte));
