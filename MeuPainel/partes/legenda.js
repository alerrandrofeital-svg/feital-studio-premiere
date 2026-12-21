// partes/legenda.js — legenda animada: estilos, editor de texto e render
// ---------- ✨ legenda animada ----------
const LEG_CAMPOS = ["l_estilo", "l_estiloAv", "l_cena", "l_dest", "l_auto", "l_destaques", "l_trilha", "l_bloop", "l_cor_on", "l_cor", "l_cor_tri", "l_leve"];
let estilos = [];
try { estilos = nucleo.listarEstilos(); } catch (e) { log("Não consegui ler os estilos: " + e.message, "erro"); }
for (const e of estilos) { const o = document.createElement("option"); o.value = e.id; o.textContent = e.nome; $("l_estiloAv").appendChild(o); }
$("l_estiloAv").value = estilos.find((e) => e.id === "minimal") ? "minimal" : (estilos[0] || {}).id;
(function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_leg") || "{}"); } catch (e) {}
  for (const k of LEG_CAMPOS) if (s[k] != null) { if ($(k).type === "checkbox") $(k).checked = s[k]; else $(k).value = s[k]; } })();
if (!estilos.find((e) => e.id === $("l_estilo").value) && estilos[0]) $("l_estilo").value = estilos[0].id;
const salvaLeg = () => { const s = {}; for (const k of LEG_CAMPOS) s[k] = $(k).type === "checkbox" ? $(k).checked : $(k).value; try { localStorage.setItem("meupainel_leg", JSON.stringify(s)); } catch (e) {} };
for (const k of LEG_CAMPOS) $(k).addEventListener("change", salvaLeg);

// ---- cartões de estilo + prévia ao passar o mouse ----
const DIR_EXT = DIR;
const dirPrevias = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "previas");
fs.mkdirSync(dirPrevias, { recursive: true });
const PREVIA_PALAVRAS = (() => { const ws = ["Sua", "impressora", "3D", "imprimiu", "um", "sapinho", "de", "presente!"]; return ws.map((w, i) => ({ txt: w, t: 0.35 + i * 0.42, f: 0.35 + i * 0.42 + 0.38, chave: /impressora|3D|sapinho/.test(w), censura: false })); })();
const gerando = new Set();
async function garantePrevia(id) {
  const arq = path.join(dirPrevias, id + ".mp4");
  const fonte = path.join(DIR_EXT, "legendas", "estilos", id + ".css");
  const atual = fs.existsSync(arq) && fs.statSync(arq).mtimeMs > fs.statSync(fonte).mtimeMs;
  if (atual || gerando.has(id)) return atual ? arq : null;
  gerando.add(id);
  try { await nucleo.renderizarLegenda({ palavras: PREVIA_PALAVRAS, estilo: id, largura: 270, altura: 480, fps: 30, dur: 4.2, pasta: dirPrevias, cfg: cfg(), previa: true }); }
  catch (e) { log(`Prévia do estilo "${id}" falhou: ${e.message}`, "aviso"); }
  gerando.delete(id);
  return fs.existsSync(arq) ? arq : null;
}
// ---- prévia ao vivo (o próprio motor da legenda num iframe) + personalização ----
const PREVIA_AO_VIVO = (() => { const ws = [["Eu", 0], ["tenho", 0], ["certeza", 1], ["que", 0], ["você", 0], ["vai", 0], ["amar", 1], ["esse", 0], ["resultado!", 1]];
  return ws.map(([w, k], i) => ({ txt: w, t: 0.3 + i * 0.36, f: 0.3 + i * 0.36 + 0.32, chave: !!k, censura: false })); })();
const FONTES = ["Inter", "Poppins", "Montserrat", "Nunito", "Archivo Black", "Anton", "Bebas Neue", "Oswald", "Bricolage Grotesque"];
const FONTES_D = ["Playfair Display", "DM Serif Display", "Instrument Serif", "Cormorant Garamond", "Anton", "Archivo Black", "Bebas Neue"];
const PALETA = ["#8C51FF", "#516FFF", "#F07A3A", "#FF6A21", "#FFD23F", "#C6FF3D", "#2FD5C4", "#FF4D8D", "#FFFFFF"];
let persos = {}; try { persos = JSON.parse(localStorage.getItem("meupainel_legperso") || "{}"); } catch (e) {}
const padraoDe = (id) => ((estilos.find((e) => e.id === id) || {}).padrao || {});
const persoDe = (id) => ({ ...padraoDe(id), ...(persos[id] || {}) });
const telas = {};   // id do estilo -> iframe
function avisaTela(id, msg) { const f = telas[id]; if (f && f.contentWindow) try { f.contentWindow.postMessage(msg, "*"); } catch (e) {} }
function desenhaEstilos() {
  $("estilos").innerHTML = "";
  for (const k in telas) delete telas[k];
  for (const e of estilos) {
    const sel = e.id === $("l_estilo").value;
    const d = document.createElement("div"); d.className = "estilo" + (sel ? " sel" : ""); d.title = e.descricao || "";
    const tela = document.createElement("div"); tela.className = "tela";
    const f = document.createElement("iframe"); f.setAttribute("sandbox", "allow-scripts"); f.srcdoc = nucleo.htmlPrevia(e.id, persoDe(e.id), PREVIA_AO_VIVO);
    f.addEventListener("load", () => { if (e.id === $("l_estilo").value) avisaTela(e.id, { toca: true }); });
    tela.appendChild(f); telas[e.id] = f;
    const nm = document.createElement("div"); nm.className = "nm"; nm.textContent = e.nome;
    d.appendChild(tela); d.appendChild(nm);
    d.addEventListener("mouseenter", () => avisaTela(e.id, { toca: true }));
    d.addEventListener("mouseleave", () => { if (e.id !== $("l_estilo").value) avisaTela(e.id, { toca: false }); });
    d.dataset.id = e.id;
    d.addEventListener("click", () => {
      const antigo = $("l_estilo").value; if (antigo === e.id) return;
      $("l_estilo").value = e.id; salvaLeg();
      for (const el of $("estilos").children) el.classList.toggle("sel", el.dataset.id === e.id);
      avisaTela(antigo, { toca: false }); avisaTela(e.id, { toca: true });
      $("l_desc").textContent = e.descricao || ""; carregaPerso();
    });
    $("estilos").appendChild(d);
  }
  const e = estilos.find((x) => x.id === $("l_estilo").value); $("l_desc").textContent = e ? e.descricao : "";
}
// controles de personalização do estilo escolhido
for (const [sel, lista] of [["lp_fonte", FONTES], ["lp_fonteDestaque", FONTES_D]]) for (const f of lista) { const o = document.createElement("option"); o.value = f; o.textContent = f; $(sel).appendChild(o); }
function amostras(caixa, campo) {
  $(caixa).innerHTML = "";
  for (const c of PALETA) { const a = document.createElement("div"); a.className = "amostra"; a.style.background = c; a.title = c; a.addEventListener("click", () => { $(campo).value = c; mudouPerso(); }); $(caixa).appendChild(a); }
}
amostras("p_cores", "lp_cor"); amostras("p_coresT", "lp_corTexto");
const CAMPOS_P = ["cor", "corTexto", "escala", "sombra", "contorno", "corContorno", "fonte", "fonteDestaque"];
function carregaPerso() {
  const id = $("l_estilo").value, p = persoDe(id), pad = padraoDe(id);
  for (const k of CAMPOS_P) { const el = $("lp_" + k); if (!el) continue; const v = p[k] != null ? p[k] : (k === "escala" ? 1 : k === "sombra" ? 0.5 : k === "contorno" ? 0 : k === "corContorno" ? "#000000" : k === "corTexto" ? "#ffffff" : ""); el.value = v; }
  if (pad.fonte && !FONTES.includes(pad.fonte)) { const o = document.createElement("option"); o.value = o.textContent = pad.fonte; $("lp_fonte").appendChild(o); $("lp_fonte").value = p.fonte; }
  $("lp_fdLinha").style.display = pad.fonteDestaque ? "flex" : "none";
  mostraValores();
}
function mostraValores() { $("lp_escalaV").textContent = Math.round($("lp_escala").value * 100) + "%"; $("lp_sombraV").textContent = Math.round($("lp_sombra").value * 100) + "%"; }
function mudouPerso() {
  const id = $("l_estilo").value, pad = padraoDe(id), p = {};
  for (const k of CAMPOS_P) { const el = $("lp_" + k); if (!el || (k === "fonteDestaque" && !pad.fonteDestaque)) continue; p[k] = el.type === "range" ? parseFloat(el.value) : el.value; }
  persos[id] = p; try { localStorage.setItem("meupainel_legperso", JSON.stringify(persos)); } catch (e) {}
  mostraValores();
  avisaTela(id, { css: nucleo.cssPerso(p, pad), toca: true });
  // fonte nova precisa carregar: recria a prévia desse estilo
  if (telas[id] && (telas[id]._fonte !== p.fonte || telas[id]._fd !== p.fonteDestaque)) { telas[id]._fonte = p.fonte; telas[id]._fd = p.fonteDestaque; telas[id].srcdoc = nucleo.htmlPrevia(id, p, PREVIA_AO_VIVO); }
}
for (const k of CAMPOS_P) { const el = $("lp_" + k); if (el) { el.addEventListener("input", mudouPerso); el.addEventListener("change", mudouPerso); } }
$("lp_padrao").addEventListener("click", () => { const id = $("l_estilo").value; delete persos[id]; try { localStorage.setItem("meupainel_legperso", JSON.stringify(persos)); } catch (e) {} carregaPerso(); avisaTela(id, { css: nucleo.cssPerso({}, padraoDe(id)), toca: true }); if (telas[id]) { telas[id]._fonte = telas[id]._fd = undefined; telas[id].srcdoc = nucleo.htmlPrevia(id, persoDe(id), PREVIA_AO_VIVO); } });
desenhaEstilos(); carregaPerso();

const carimbo = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
const paraTxt = (pal) => "# tempo-inicio\ttempo-fim\ttexto  (edite só a 3ª coluna; apague uma linha pra tirar a palavra)\n" + pal.map((p) => `${p.t.toFixed(3)}\t${p.f.toFixed(3)}\t${p.txt}`).join("\n") + "\n";
function salvaArquivos(pasta, pal) {
  fs.writeFileSync(path.join(pasta, "palavras.json"), JSON.stringify(pal));
  fs.writeFileSync(path.join(pasta, "palavras.txt"), paraTxt(pal));
  fs.writeFileSync(path.join(pasta, "legenda.srt"), nucleo.gerarSrt(pal));
}

// ---- editor de texto dentro do painel ----
let ed = null; // { pasta, palavras }
function desenhaEditor() {
  const box = $("editor"); box.innerHTML = "";
  if (!ed) { box.innerHTML = '<span class="fraco">Gere uma legenda ou abra a última.</span>'; return; }
  // uma frase por linha, com o tempo na frente (clique leva a agulha até ela)
  let frase = null;
  ed.palavras.forEach((p, i) => {
    const ant = ed.palavras[i - 1];
    if (frase && ant && p.t - ant.f > 0.6) frase = null;   // pausa longa também quebra a linha
    if (!frase) { frase = document.createElement("div"); frase.className = "frase"; frase.appendChild(botaoTempo(p.t + (ed.delta || 0))); box.appendChild(frase); }
    const chip = document.createElement("span"); chip.className = "chip" + (p.chave ? " chave" : "") + (p.censura ? " censura" : "");
    const inp = document.createElement("input"); inp.value = p.txt; inp.size = Math.max(2, p.txt.length + 1); inp.title = p.t.toFixed(2) + " s";
    inp.addEventListener("input", () => { p.txt = inp.value.trim(); inp.size = Math.max(2, inp.value.length + 1); });
    inp.addEventListener("focus", () => { jsx(`mp_irPara(${p.t})`); });
    const est = document.createElement("button"); est.className = "est"; est.textContent = "★"; est.title = "destaque";
    est.addEventListener("click", () => { p.chave = !p.chave; chip.classList.toggle("chave", p.chave); });
    chip.appendChild(inp); chip.appendChild(est); frase.appendChild(chip);
    if (/[.?!…]$/.test(p.txt)) frase = null;
  });
}
function abreEditor(pasta, palavras, transc) { ed = { pasta, transc: transc || (ultima() || {}).transc, palavras: palavras.map((p) => ({ ...p })) }; desenhaEditor(); $("caixaTexto").open = true; }
function salvaEditor() {
  if (!ed) throw new Error("Nada aberto no editor.");
  const pal = ed.palavras.filter((p) => p.txt);
  salvaArquivos(ed.pasta, pal); ed.palavras = pal;
  // a correção vale pra tudo: atualiza a transcrição guardada (usada pelo b-roll e pelos SFX)
  if (ed.transc && fs.existsSync(ed.transc)) {
    const bruta = [];
    for (const p of pal) for (const w of p.txt.split(" ").filter(Boolean)) { const n = nucleo.normalizar(w); if (n) bruta.push({ palavra: n.replace(/ /g, ""), bruto: w, t: p.t, f: p.f, chave: !!p.chave, v: 2 }); }   // v: 2 = não transcrever de novo por cima da correção
    fs.writeFileSync(ed.transc, JSON.stringify(bruta));
  }
  return pal;
}
function ultima() { let u = null; try { u = JSON.parse(localStorage.getItem("meupainel_ultima") || "null"); } catch (e) {} return u && fs.existsSync(path.join(u.pasta, "palavras.json")) ? u : null; }
$("bEdCarregar").addEventListener("click", () => tarefa("Abrir texto da última legenda", async () => {
  const u = ultima(); if (!u) throw new Error("Ainda não tem legenda gerada.");
  abreEditor(u.pasta, JSON.parse(fs.readFileSync(path.join(u.pasta, "palavras.json"), "utf8")));
  log("Texto aberto: " + path.basename(u.pasta), "ok");
}));
// 📝 conferência leve: só a transcrição, sem render; o ✨ Gerar legenda (e o 🪄 Montar) usa o texto corrigido
async function conferirTexto() {
  const c = cfg(), { info, palavras: brutas, arq } = await falaDaSequencia(c);
  if (!brutas.length) throw new Error("Não achei fala na sequência.");
  const destaques = $("l_destaques").value.split(",").map((s) => s.trim()).filter(Boolean);
  const palavras = nucleo.prepararPalavras(brutas, { correcoes: nucleo.lerLista(c.correcoes), destaques });
  const raiz = info.projeto ? path.join(path.dirname(info.projeto), "MeuPainel-legendas") : path.join(require("os").homedir(), "Documents", "MeuPainel-legendas");
  const pasta = path.join(raiz, `${info.nome.replace(/[\\/:*?"<>|]/g, "_")}-texto-${carimbo()}`); fs.mkdirSync(pasta, { recursive: true });
  abreEditor(pasta, palavras, arq); ed.previa = true;
  if (window.mpAbrirAba) window.mpAbrirAba("leg");
  log("📝 Texto de \"" + info.nome + "\" aberto (" + palavras.length + " palavras). Corrija o que o whisper errou; o ✨ Gerar legenda salva e usa este texto.", "ok");
}
$("bEdConferir").addEventListener("click", () => tarefa("Conferir o texto", conferirTexto));
$("bEdSalvar").addEventListener("click", () => tarefa("Salvar texto", async () => { const pal = salvaEditor(); log(`${pal.length} palavras salvas`, "ok"); }));

// clipes de uma cor numa trilha. Junta a cor do arquivo (que o script lê) com a cor dada direto na timeline (lida do projeto salvo).
async function clipesDaCor(cor, tipo, idx) {
  const rc = await jsxJson("mp_clipesDaCor(" + cor + ", " + str(tipo) + ", " + idx + ")");
  try {
    const p = await jsxJson("mp_salvarParaLer()");
    if (!p.projeto) { log("  O projeto ainda não foi salvo: só consigo ler a cor dos arquivos. Salve o projeto (Ctrl+S) e tente de novo.", "aviso"); return rc; }
    await new Promise((ok) => setTimeout(ok, 400));
    const tl = nucleo.coresDaTimeline(p.projeto, p.seqId, p.seqNome, tipo, idx);
    if (!tl) return rc;
    let achou = 0;
    for (const x of rc.todos) {
      const y = tl.find((z) => Math.abs(z.inicio - x.inicio) < 0.02 && Math.abs(z.fim - x.fim) < 0.02);
      if (y && y.rot >= 0) { x.rot = y.rot; achou++; }
    }
    if (achou) { rc.clipes = rc.todos.filter((x) => x.rot === cor); rc.daTimeline = true; }
  } catch (e) { log("  Não consegui ler as cores da timeline no projeto (" + e.message + "); usei a cor dos arquivos.", "aviso"); }
  return rc;
}

async function renderEColoca(job, info, c) {
  const L = job.leg;
  if ($("l_cor_on").checked && !job.limites) { L.cor = parseInt($("l_cor").value, 10); L.corTri = $("l_cor_tri").value; }
  const tv = job.trilhaFixa ? { trilha: job.trilhaFixa } : await jsxJson(`mp_checaTrilha(${parseInt(L.trilha, 10)})`);
  if (!job.trilhaFixa) log(`Trilha de destino: V${tv.trilha}${tv.criada ? " (criei uma trilha nova)" : " (vazia)"}`);
  if (L.cor != null) {
    // legenda só onde o rótulo da fala é a cor escolhida
    const rc = await clipesDaCor(L.cor, L.corTri[0], parseInt(L.corTri.slice(1), 10) || 0);
    const iv = rc.clipes.map((x) => [x.inicio, x.fim]).sort((a, b) => a[0] - b[0]), jun = [];
    for (const [a, b] of iv) { const u = jun[jun.length - 1]; if (u && a - u[1] <= 0.06) u[1] = Math.max(u[1], b); else jun.push([a, b]); }
    const antes = job.palavras.length;
    job = { ...job, palavras: job.palavras.filter((p) => jun.some(([a, b]) => p.t >= a - 0.05 && p.t < b)), limites: jun };
    log("Só nos trechos " + (CORES_ROT[L.cor] || "da cor") + " da " + rc.fonte + ": " + job.palavras.length + " de " + antes + " palavras (" + jun.length + " trecho(s)).");
    if (!job.palavras.length) {
      const cores = {}; for (const x of rc.todos) cores[x.rot] = (cores[x.rot] || 0) + 1;
      log("  Cores que o painel enxerga na " + rc.fonte + ": " + Object.keys(cores).map((k) => (CORES_ROT[k] || "sem cor") + " " + cores[k]).join(", "), "aviso");
      throw new Error("Nenhuma palavra cai nos trechos dessa cor. Confira a cor e a trilha. Se ainda assim não achar, selecione os clipes e clique em 🎨 Pintar a seleção.");
    }
  }
  const t0 = Date.now();
  let linhaRender = null;
  const ehEdit = L.estilo === "editorial";   // editorial é pouco nítido: sempre com o vídeo escurecido atrás
  const pecas = await nucleo.renderizarLegenda({ palavras: job.palavras, estilo: L.estilo, perso: Object.assign({}, persoDe(L.estilo), job.perso || {}), leve: $("l_leve").value || "faixa", limites: job.limites || null, escurecer: ehEdit, ajusteEstilo: job.ajusteEstilo || null, rotulo: job.rotulo || null, largura: info.largura, altura: info.altura, fps: info.fps, dur: info.duracao, pasta: job.pasta, cfg: c, log,
    progresso: (txt, nova) => { if (nova || !linhaRender) { linhaRender = log(txt); if (nova) linhaRender = null; } else { linhaRender.textContent = txt; logEl.scrollTop = logEl.scrollHeight; } } });
  log(`  render pronto em ${Math.round((Date.now() - t0) / 1000)} s: ${pecas.length} pedaço(s)`, "ok");
  const r = await jsxJson(`mp_colocarVideos(${str(JSON.stringify(pecas))}, ${tv.trilha - 1}${job.trilhaFixa ? ', "Legendas", true' : ''})`);
  log(`Legenda colocada na V${r.trilha} (${r.colocados} pedaço(s))`, "ok");
  for (const e of r.erros || []) log("  " + e, "aviso");
  job.trilhaUsada = r.trilha || tv.trilha;
  if (L.bloop) {
    const bloop = path.join(c.pastaSfx, "bloop-divertido.wav");
    const lista = job.palavras.filter((p) => p.censura).map((p) => ({ arquivo: bloop, t: p.t }));
    if (lista.length && fs.existsSync(bloop)) { const rb = await jsxJson(`mp_inserir(${str(JSON.stringify(lista))}, ${c.trilha}, "SFX", true)`); log(`${rb.inseridos} bloop(s) nos palavrões (A${c.trilha + 1})`, "ok"); }
    else if (lista.length) log("Não achei bloop-divertido.wav na pasta dos SFX.", "aviso");
  }
}

// acerta os tempos da legenda: encaixa no começo real da voz e acompanha o áudio do jeito que o Premiere toca
async function sincronizarLegenda(palavras, info, transc, c) {
  const { clipes, semMidia } = await jsxJson("mp_clipes()");
  let voz = transc.replace(/\.json$/, ".wav");                       // áudio da sequência cortada pelo painel
  if (!fs.existsSync(voz)) voz = transc.replace(/\.json$/, "-mix.wav");   // fala exportada do Premiere (sequência aninhada)
  if (!fs.existsSync(voz)) {
    if (semMidia) throw new Error("sem áudio de referência");
    voz = transc.replace(/\.json$/, "-voz.wav");                       // monta a fala no tempo da timeline
    const ped = clipes.map((cl, i) => ({ clipe: i, ini: cl.entrada, fim: cl.saida, t: cl.inicio })).filter((p) => clipes[p.clipe].midia && fs.existsSync(clipes[p.clipe].midia) && p.fim > p.ini).sort((a, b) => a.t - b.t);
    await nucleo.audioDosPedacos(ped, clipes, voz, c);
  }
  // o áudio do jeito que o Premiere toca (pra pegar qualquer deslocamento dentro do Premiere)
  let mix = null;
  if (!/-mix\.wav$/.test(voz)) {
    const ano = 2000 + (parseInt(String(info.versao), 10) || 25);
    const preset = ["Adobe Premiere Pro " + ano, "Adobe Media Encoder " + ano].map((d) => path.join("C:/Program Files/Adobe", d, "MediaIO/systempresets/3F3F3F3F_57415645/Waveform Audio 48kHz 16-bit.epr")).find((p) => fs.existsSync(p));
    if (preset) {
      log("Conferindo a sincronia: exportando o áudio da sequência pelo Premiere…");
      mix = path.join(require("os").tmpdir(), "feital-sinc-" + Date.now() + ".wav");
      try { await jsxJson("mp_exportarAudioSeq(" + str(mix.replace(/\//g, "\\")) + ", " + str(preset.replace(/\//g, "\\")) + ")"); } catch (e) { log("  não consegui exportar o áudio do Premiere (" + e.message + "); acerto só pela voz.", "aviso"); mix = null; }
    }
  }
  const blocos = nucleo.blocosDeClipes(clipes);
  const r = nucleo.sincronizarPalavras(palavras, { vozWav: voz, mixWav: mix, blocos, cfg: c });
  for (const x of r.relatorio) log("  criativo " + x.bloco + ": " + (x.total >= 0 ? "+" : "") + Math.round(x.total * 1000) + " ms (voz " + (x.ajuste >= 0 ? "+" : "") + Math.round(x.ajuste * 1000) + " ms" + (mix ? ", Premiere " + (x.lag >= 0 ? "+" : "") + Math.round(x.lag * 1000) + " ms, confiança " + x.conf.toFixed(2) : "") + ")");
  try { if (mix) fs.unlinkSync(mix); } catch (e) {}
  return r.palavras;
}

const deslocaFino = (pal) => { const d = (parseFloat($("l_fino").value) || 0) / 1000; return d ? pal.map((p) => ({ ...p, t: +(p.t + d).toFixed(3), f: +(p.f + d).toFixed(3) })) : pal; };
const fazLegenda = async () => {
  const c = cfg(); conferir(c, true);
  if (!fs.existsSync(c.hyperframes)) throw new Error("Não achei o HyperFrames em: " + c.hyperframes);
  let { info, palavras: brutas, arq: transc } = await falaDaSequencia(c);
  if (ed && ed.previa && ed.transc === transc) {   // texto conferido antes: salva a correção e usa ela
    salvaEditor(); ed.previa = false;
    try { brutas = JSON.parse(fs.readFileSync(transc, "utf8")); log("📝 Usando o texto que você conferiu."); } catch (e) {}
  }
  log(`Sequência "${info.nome}": ${info.largura}×${info.altura}, ${info.fps.toFixed(2)} fps, ${info.duracao.toFixed(1)} s`);
  const destaques = $("l_destaques").value.split(",").map((s) => s.trim()).filter(Boolean);
  let palavras = nucleo.prepararPalavras(brutas, { correcoes: nucleo.lerLista(c.correcoes), destaques });
  log(`${palavras.length} palavras (${palavras.filter((p) => p.censura).length} censuradas)`);
  if (!palavras.length) throw new Error("O whisper não achou fala.");
  if ($("l_sinc").checked) { try { palavras = await sincronizarLegenda(palavras, info, transc, c); } catch (e) { log("Não consegui acertar a sincronia (" + e.message + "); sigo com os tempos da transcrição.", "aviso"); } }
  const raiz = info.projeto ? path.join(path.dirname(info.projeto), "MeuPainel-legendas") : path.join(require("os").homedir(), "Documents", "MeuPainel-legendas");
  const pasta = path.join(raiz, `${info.nome.replace(/[\\/:*?"<>|]/g, "_")}-${carimbo()}`); fs.mkdirSync(pasta, { recursive: true });
  const leg = { estilo: $("l_estilo").value, trilha: $("l_trilha").value, bloop: $("l_bloop").checked };
  salvaArquivos(pasta, palavras);
  try { localStorage.setItem("meupainel_ultima", JSON.stringify({ pasta, leg, transc })); } catch (e) {}
  abreEditor(pasta, palavras, transc);
  log("Arquivos em: " + pasta);
  await renderPorCena({ pasta, palavras: deslocaFino(palavras), leg }, info, c);
};
// legenda que muda com a cena: estilo simples onde o avatar (V1) aparece, o estilo escolhido onde tem b-roll
// 🚫 onde entra selo, a legenda sai: o selo já mostra a palavra (nada de texto em cima de texto)
let legBloqueios = null;   // selos que o Montar vai pôr depois (ainda não estão na timeline)
const janelaSelo = (s) => [s.t - 0.03, s.t + nucleo.durSelo(s)];
const ehSeloClipe = (v) => /^selo-/i.test(v.nome || "") || /meupainel[\\\/]selos/i.test(v.midia || "");
function bloqueiosTexto(mapa) {
  const b = (legBloqueios || []).slice();
  for (const v of (mapa && mapa.video) || []) if (ehSeloClipe(v)) b.push([v.ini, v.fim]);
  return b.sort((x, y) => x[0] - y[0]);
}
async function renderPorCena(job, info, c) {
  let mapa = null;
  try { mapa = await jsxJson("mp_mapaTimeline()"); } catch (e) { log("Não consegui ler a timeline (" + e.message + ").", "aviso"); }
  const bloq = bloqueiosTexto(mapa);
  const corta = (j) => {
    if (!bloq.length) return j;
    return { ...j, ...nucleo.legendaSemSelos(j.palavras, j.limites || [[0, info.duracao || 1e5]], bloq) };
  };
  if (bloq.length) log("🚫 " + bloq.length + " selo(s): a legenda só esconde as palavras que o selo já mostra.");
  if ($("l_cor_on").checked) return renderEColoca(job, info, c);
  if (!$("l_cena").checked) return renderEColoca(corta(job), info, c);
  let cenas = [];
  try { cenas = nucleo.cenasDaTimeline(nucleo.mapaComAvatar(mapa || await jsxJson("mp_mapaTimeline()"), avReserva(info.nome))); } catch (e) { log("Não consegui ler as cenas (" + e.message + "); legenda num estilo só.", "aviso"); }
  const av = cenas.filter((x) => x.tipo === "avatar"), br = cenas.filter((x) => x.tipo === "broll");
  // padrão: um estilo só no vídeo todo (o dos cartões acima) + editorial nos destaques. Nunca três estilos juntos
  const estBr = job.leg.estilo, estAv = estBr, comDest = $("l_dest").checked && estBr !== "editorial" && br.length > 0;
  if (!cenas.length || !comDest) {
    const so = !br.length && av.length ? estAv : estBr;
    log(!cenas.length ? "Legenda num estilo só." : !br.length ? "Só avatar na tela: legenda simples (" + so + ")." : !av.length ? "Só b-roll na tela: legenda " + so + "." : "Legenda num estilo só.");
    return renderEColoca(corta({ ...job, palavras: $("l_auto").checked ? nucleo.marcarDestaques(job.palavras) : job.palavras, leg: { ...job.leg, estilo: so } }), info, c);
  }
  // cada palavra fica com a cena em que ela começa a ser dita
  const dentro = (p, lst) => lst.some((x) => p.t >= x.ini - 0.02 && p.t < x.fim);
  let todas = nucleo.palavrasNaCena(job.palavras, cenas);
  if ($("l_auto").checked) todas = nucleo.marcarDestaques(todas);
  // trechos de destaque (editorial grande, centralizado, fundo escurecido) dentro do b-roll
  // hooks (blocos curtos, < 20 s) já vêm cheios de texto e rosto: destaque grande só no corpo
  let hooks = []; try { hooks = nucleo.blocosDeClipes((await jsxJson("mp_clipes()")).clipes).filter((b) => b.fim - b.ini < 20).map((b) => [b.ini, b.fim]); } catch (e) {}
  const ds = ($("l_dest").checked && estBr !== "editorial" ? nucleo.trechosDestaque(todas, cenas, { cada: 7 }) : []).filter((d) => !bloq.some(([a, b]) => d.ini < b && d.fim > a) && !hooks.some(([a, b]) => d.ini < b && d.fim > a));   // destaque não divide a tela com selo nem entra em hook
  const pDs = todas.filter((p) => !dentro(p, av) && dentro(p, ds)), pBase = todas.filter((p) => dentro(p, av) || !dentro(p, ds));
  const dur = (l) => l.reduce((s, x) => s + x.fim - x.ini, 0).toFixed(1);
  log("Legenda " + estBr + " no vídeo todo (" + av.length + " cena(s) de avatar, " + br.length + " de b-roll)" + (ds.length ? "; " + ds.length + " destaque(s) em editorial (" + dur(ds) + " s): " + ds.map((x) => "\"" + x.txt + "\"").join(", ") : "") + ".");
  // a base é uma camada só (sem troca de estilo no corte do b-roll pro avatar): fica de fora só onde entra o destaque
  const limBase = nucleo.subtrair(job.limites || [[0, info.duracao || 1e5]], ds.map((x) => [x.ini, x.fim])).filter(([a, b]) => b - a > 0.05);
  let trilha = null;
  const vai = async (j0) => { const j = corta(j0); if (!j.palavras.length) return; const x = { ...j, trilhaFixa: trilha }; await renderEColoca(x, info, c); trilha = trilha || x.trilhaUsada; };
  // trechos onde o vídeo já tem texto gravado (cartão do hook): a legenda muda de altura ali (zonas = [{ini, fim, posY}] desta sequência)
  let zonas = []; try { zonas = JSON.parse(localStorage.getItem("meupainel_legzonas") || "{}")[info.id] || []; } catch (e) {}
  const zIv = zonas.map((z) => [z.ini, z.fim]), dentroZ = (iv, z) => nucleo.subtrair(iv, nucleo.subtrair(iv, [[z.ini, z.fim]])).filter(([a, b]) => b - a > 0.05);
  await vai({ ...job, leg: { ...job.leg, estilo: estBr }, palavras: pBase, limites: nucleo.subtrair(limBase, zIv).filter(([a, b]) => b - a > 0.05) });
  for (const z of zonas) { const lim = dentroZ(limBase, z); if (lim.length) { log("  Legenda mais " + (z.posY < 0.7 ? "acima" : "abaixo") + " entre " + fmt(z.ini) + " e " + fmt(z.fim) + " (texto gravado no vídeo)."); await vai({ ...job, leg: { ...job.leg, estilo: estBr }, palavras: pBase.filter((p) => p.t >= z.ini - 0.05 && p.t < z.fim), limites: lim, ajusteEstilo: { posY: z.posY } }); } }
  if (pDs.length) await vai({ ...job, leg: { ...job.leg, estilo: "editorial", bloop: false }, palavras: pDs, limites: ds.map((x) => [x.ini, x.fim]), ajusteEstilo: { posY: 0.5 }, perso: { escala: 1.12 }, rotulo: "destaque" });
}
$("bLegAnim").addEventListener("click", () => tarefa("Legenda animada", fazLegenda));
// 🔄 ressincronizar: joga fora a transcrição guardada, transcreve de novo (DTW), mede o Premiere e refaz a legenda
$("bLegResinc").addEventListener("click", () => tarefa("Ressincronizar legenda", async () => {
  const c = cfg(), info = await jsxJson("mp_info()"), { clipes } = await jsxJson("mp_clipes()");
  const arq = arqTransc(info, clipes);
  try { const pal = JSON.parse(fs.readFileSync(arq, "utf8")); if (pal.length) fs.writeFileSync(arq, JSON.stringify(pal.map((p) => ({ ...p, v: 1 })))); } catch (e) {}
  log("Apague a legenda antiga da trilha antes (ou escolha outra trilha vazia).");
  await fazLegenda();
}));

$("bLegRefaz").addEventListener("click", () => tarefa("Refazer legenda", async () => {
  const c = cfg();
  if (!ed) { const u = ultima(); if (!u) throw new Error("Ainda não tem legenda gerada pra refazer."); abreEditor(u.pasta, JSON.parse(fs.readFileSync(path.join(u.pasta, "palavras.json"), "utf8"))); }
  const palavras = salvaEditor();
  const leg = { estilo: $("l_estilo").value, trilha: $("l_trilha").value, bloop: false };
  log(`${palavras.length} palavras (estilo: ${leg.estilo})`);
  const info = await jsxJson("mp_info()");
  await renderPorCena({ pasta: ed.pasta, palavras: deslocaFino(palavras), leg }, info, c);
}));
