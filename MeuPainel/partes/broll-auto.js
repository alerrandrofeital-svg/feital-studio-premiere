// partes/broll-auto.js — b-roll automático pela fala, cenas emendadas e galeria
// ---------- 🤖 b-roll automático pela fala ----------
const R_CAMPOS = ["r_trilha", "r_freq", "r_tam", "r_evitar"];
const R_EVITAR = "memes, ssstwitter, criativo, eleegoo, feital studio, channel";
(function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_auto") || "{}"); } catch (e) {}
  for (const k of R_CAMPOS) if (s[k] != null) $(k).value = s[k]; if (!$("r_evitar").value) $("r_evitar").value = R_EVITAR; if (s.r_freq == null) $("r_freq").value = "2"; })();
for (const k of R_CAMPOS) $(k).addEventListener("change", () => { const s = {}; for (const x of R_CAMPOS) s[x] = $(x).value; try { localStorage.setItem("meupainel_auto", JSON.stringify(s)); } catch (e) {} });
(function () { try { const v = localStorage.getItem("meupainel_semtexto"); if (v != null) $("r_semtexto").checked = v === "1"; } catch (e) {} })();
$("r_semtexto").addEventListener("change", () => { try { localStorage.setItem("meupainel_semtexto", $("r_semtexto").checked ? "1" : "0"); } catch (e) {} });
(function () { try { const v = localStorage.getItem("meupainel_semproduto"); if (v != null) $("r_semproduto").checked = v === "1"; } catch (e) {} })();
$("r_semproduto").addEventListener("change", () => { try { localStorage.setItem("meupainel_semproduto", $("r_semproduto").checked ? "1" : "0"); } catch (e) {} });
(function () { try { const v = localStorage.getItem("meupainel_variar"); if (v != null) $("r_variar").checked = v === "1"; } catch (e) {} })();
$("r_variar").addEventListener("change", () => { try { localStorage.setItem("meupainel_variar", $("r_variar").checked ? "1" : "0"); } catch (e) {} });
(function () { try { const v = localStorage.getItem("meupainel_igual"); if (v != null) $("r_igual").checked = v === "1"; } catch (e) {} })();
$("r_igual").addEventListener("change", () => { try { localStorage.setItem("meupainel_igual", $("r_igual").checked ? "1" : "0"); } catch (e) {} });
// b-rolls das outras sequências do projeto (variações do bloco): nome do arquivo → sequências onde está
let doBloco = new Map();
async function atualizaBloco() {
  doBloco = new Map(); if (!$("r_variar").checked) return 0;
  try { const r = await jsxJson("mp_midiasDoBloco()"); for (const [c, seqs] of Object.entries(r.midias || {})) doBloco.set(norm(c), seqs); return r.nseq || 0; } catch (e) { return 0; }
}
for (const [id, chave] of [["r_repete", "meupainel_repete"], ["r_troca", "meupainel_troca"]]) {
  try { const v = localStorage.getItem(chave); if (v != null) $(id).checked = v === "1"; } catch (e) {}
  $(id).addEventListener("change", () => { try { localStorage.setItem(chave, $(id).checked ? "1" : "0"); } catch (e) {} });
}
const jaNoBloco = (c) => doBloco.has(norm(c));
const TAMANHOS = { curto: { min: 2, max: 3.5 }, medio: { min: 2, max: 4.5 }, longo: { min: 3, max: 6 } };
const dirTransc = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "transcricoes");
let auto = []; // [{ini, fim, dur, texto, q, ops:[res], escolha, marcado}]

// transcreve a V1/A1; se os clipes não mudaram desde a última vez, reaproveita
function arqTransc(info, clipes) {
  const chave = require("crypto").createHash("md5").update(JSON.stringify([info.nome, clipes.map((x) => [x.midia, x.entrada, x.saida, x.inicio])])).digest("hex").slice(0, 12);
  fs.mkdirSync(dirTransc, { recursive: true });
  return path.join(dirTransc, chave + ".json");
}
// 📝 texto do Feital Voz: cada mp3 de lá tem um .roteiro.json ao lado com o texto exato que virou voz.
// O whisper só dá o tempo; o texto da legenda, do b-roll e dos selos vem do roteiro
// o avatar (HeyGen/Dream Face) volta com o nome do áudio: "01 - C25 - H1 - voz - v1.mp3.mp4". Acha o texto pelo nome nas pastas do Feital Voz
let _rotIdx = null, _rotIdxT = 0;
const DIR_ROT_MAO = path.join(process.env.APPDATA || require("os").homedir(), "MeuPainel", "roteiros");
// devolve o caminho do .roteiro.json do áudio, ou { texto, original } (manifesto do "Exportar escolhidos"), ou null
function roteiroDoArquivo(midia) {
  const base = nucleo.baseRoteiro;
  const junto = midia.replace(/\.[^.\\/]+$/, "") + ".roteiro.json"; if (fs.existsSync(junto)) return junto;
  // 📄 texto escolhido à mão pra esse áudio (botão "Usar um texto")
  const mao = path.join(DIR_ROT_MAO, base(midia) + ".roteiro.json"); if (fs.existsSync(mao)) return mao;
  // voz nivelada (MeuPainel-audio-nivelado/x-nivelado-14LUFS.wav): o roteiro ficou na pasta do áudio original, um nível acima
  for (const d of [path.dirname(midia), path.dirname(path.dirname(midia))]) {
    try { const f = fs.readdirSync(d).find((x) => x.toLowerCase().endsWith(".roteiro.json") && base(x) === base(midia)); if (f) return path.join(d, f); } catch (e) {}
  }
  // os projetos do Feital Voz, onde quer que estejam. Refaz a lista se não achou e ela tem mais de 1 min (áudio novo da fila)
  const monta = () => { const os = require("os"); _rotIdx = nucleo.indiceRoteiros(nucleo.pastasFeitalVoz({ home: os.homedir(), appdata: process.env.APPDATA, editor: path.join(os.homedir(), "Documents", "Editor de Video") })); _rotIdxT = Date.now(); };
  if (!_rotIdx) monta();
  if (!_rotIdx[base(midia)] && Date.now() - _rotIdxT > 60000) monta();
  return _rotIdx[base(midia)] || null;
}
function aplicaRoteiro(palavras, clipes) {
  if (!$("c_roteiroVoz") || !$("c_roteiroVoz").checked || !palavras.length || palavras.some((p) => p.rot)) return palavras;
  const cls = clipes.filter((x) => x.midia).slice().sort((a, b) => a.inicio - b.inicio), runs = [];
  for (const x of cls) { const u = runs[runs.length - 1]; if (u && u.midia === x.midia) u.fim = Math.max(u.fim, x.fim); else runs.push({ midia: x.midia, ini: x.inicio, fim: x.fim }); }
  let out = palavras.slice(), feitos = 0, soma = 0; const avisos = [];
  for (const r of runs) {
    const arq = roteiroDoArquivo(r.midia); if (!arq) continue;
    let rot; try { rot = typeof arq === "string" ? JSON.parse(fs.readFileSync(arq, "utf8")) : arq; } catch (e) { continue; }
    const dentro = (p) => p.t >= r.ini - 0.05 && p.t < r.fim + 0.05, ws = out.filter(dentro);
    const a = nucleo.alinhaRoteiro(ws, rot);
    if (!a || a.casou < 0.6) { log("  " + path.basename(r.midia) + ": o texto do Feital Voz bateu só " + Math.round((a ? a.casou : 0) * 100) + "% com o áudio. Deixei o do whisper (o áudio pode ser de outra versão).", "aviso"); continue; }
    out = out.filter((p) => !dentro(p)).concat(a.palavras); feitos++; soma += a.casou;
    for (const x of a.soAudio) avisos.push(fmt(x.t) + " \"" + x.texto.slice(0, 60) + "\" (só no áudio: engasgo da voz?)");
  }
  if (!feitos) return palavras;
  out.sort((a, b) => a.t - b.t);
  log("📝 Texto do Feital Voz em " + feitos + " áudio(s) (bateu " + Math.round((soma / feitos) * 100) + "% em média). O whisper ficou só com o tempo.", "ok");
  if (avisos.length) log("  Vale ouvir: " + avisos.slice(0, 8).join(" · ") + (avisos.length > 8 ? " · +" + (avisos.length - 8) : ""), "aviso");
  return out;
}
// 📄 áudio feito fora do Feital Voz (Fish Audio, gravação…): escolhe o texto (o .blocos.json / .txt da pasta "textos" do
// Feital Voz, ou um .txt qualquer) e o painel acha sozinho qual pedaço é cada áudio da A1. Vale pra legenda, b-roll e selos.
async function fazUsarTexto() {
  const r = window.cep && window.cep.fs.showOpenDialog(false, false, "Texto do roteiro (.txt ou .json do Feital Voz)", null, ["txt", "json"]);
  const arqTexto = r && r.data && r.data[0]; if (!arqTexto) return;
  const blocos = nucleo.blocosDoTexto(fs.readFileSync(arqTexto, "utf8"));
  if (!blocos.length) throw new Error("Não achei texto em " + path.basename(arqTexto) + ".");
  log("📄 " + path.basename(arqTexto) + ": " + blocos.length + " bloco(s) de texto.");
  const c = cfg(), info = await jsxJson("mp_info()"), { clipes } = await jsxJson("mp_clipes()"), arq = arqTransc(info, clipes);
  let palavras = (await falaDaSequencia(c)).palavras || [];
  if (palavras.some((p) => p.rot)) {   // já tinha texto: volta pro whisper puro pra casar com o novo
    try { fs.unlinkSync(arq); } catch (e) {}
    const liga = $("c_roteiroVoz").checked; $("c_roteiroVoz").checked = false;
    try { palavras = (await falaDaSequencia(c)).palavras || []; } finally { $("c_roteiroVoz").checked = liga; }
  }
  const cls = clipes.filter((x) => x.midia).sort((a, b) => a.inicio - b.inicio), runs = [];
  for (const x of cls) { const u = runs[runs.length - 1]; if (u && u.midia === x.midia) u.fim = Math.max(u.fim, x.fim); else runs.push({ midia: x.midia, ini: x.inicio, fim: x.fim }); }
  fs.mkdirSync(DIR_ROT_MAO, { recursive: true });
  let feitos = 0;
  for (const run of runs) {
    const ws = palavras.filter((p) => p.t >= run.ini - 0.05 && p.t < run.fim + 0.05); if (!ws.length) continue;
    const m = nucleo.melhorTrecho(ws, blocos, nucleo.alinhaRoteiro);
    if (!m || m.nota < 0.6) { log("  " + path.basename(run.midia) + ": nenhum pedaço do texto bateu (" + Math.round((m ? m.nota : 0) * 100) + "%). Fica com o whisper.", "aviso"); continue; }
    fs.writeFileSync(path.join(DIR_ROT_MAO, nucleo.baseRoteiro(run.midia) + ".roteiro.json"), JSON.stringify({ app: "texto escolhido", arquivo: arqTexto, rotulo: m.rotulo, texto: m.texto, ...(m.original ? { original: m.original } : {}) }));
    log("  " + path.basename(run.midia) + " → " + (m.rotulo || "texto") + " (bateu " + Math.round(m.nota * 100) + "%)", "ok"); feitos++;
  }
  if (!feitos) return;
  const liga = $("c_roteiroVoz").checked; $("c_roteiroVoz").checked = true;
  try { const novas = aplicaRoteiro(palavras, clipes); if (novas !== palavras) fs.writeFileSync(arq, JSON.stringify(novas)); } finally { $("c_roteiroVoz").checked = liga; }
  log("📄 Pronto: a transcrição de \"" + info.nome + "\" usa esse texto em " + feitos + " áudio(s). Refaça a legenda se ela já estava na timeline.", "ok");
}
async function falaDaSequencia(c) {
  const info = await jsxJson("mp_info()");
  const { clipes, fonte, semMidia } = await jsxJson("mp_clipes()");
  const arq = arqTransc(info, clipes);
  if (fs.existsSync(arq)) {
    let pal = []; try { pal = JSON.parse(fs.readFileSync(arq, "utf8")); } catch (e) {}
    if (pal.length && (pal[0].v === 3 || (pal[0].v === 2 && "chave" in pal[0]))) {   // v3 = silêncios longos transcritos à parte; v2 com "chave" = texto que você conferiu
     const antes = pal.length; pal = nucleo.tiraNaoFala(pal); if (pal.length < antes) { fs.writeFileSync(arq, JSON.stringify(pal)); log("Tirei " + (antes - pal.length) + " palavra(s) que não eram fala ([MÚSICA DE FUNDO] e parecidas)."); } log("Reaproveitando a transcrição de \"" + info.nome + "\" (os clipes da " + fonte + " não mudaram)"); if (!semMidia) { const r = aplicaRoteiro(pal, clipes); if (r !== pal) { pal = r; fs.writeFileSync(arq, JSON.stringify(pal)); } } return { info, arq, palavras: pal }; }
    const wavCortado = arq.replace(/\.json$/, ".wav");
    if (pal.length && fs.existsSync(wavCortado) && fs.existsSync(c.whisper)) {
      log("Refazendo a transcrição com o tempo por palavra mais preciso (DTW)…");
      const novas = aplicaRoteiro(await nucleo.transcreverClipe({ midia: wavCortado, entrada: 0, saida: 1e5, inicio: 0, fim: 1e5, nome: "áudio cortado" }, c, log), clipes);
      if (novas.length) { fs.writeFileSync(arq, JSON.stringify(novas)); return { info, arq, palavras: novas }; }
    }
    try { fs.unlinkSync(arq); } catch (e) {}   // transcrição vazia ou do jeito antigo: transcreve de novo
  }
  if (!fs.existsSync(c.whisper)) throw new Error("Não achei o whisper-cli em: " + c.whisper);
  log(clipes.length + " clipe(s) na " + fonte);
  let palavras = [];
  if (semMidia) {
    // nenhum clipe com arquivo direto (sequência aninhada, gráfico, mídia offline): exporta o áudio da sequência e transcreve
    const tipos = clipes.map((x) => (x.aninhada ? "sequência aninhada" : !x.midia ? "sem arquivo" : "arquivo não existe: " + x.midia));
    log("A " + fonte + " não tem arquivo de áudio direto (" + [...new Set(tipos)].join("; ") + "). Exportando o áudio da sequência pra transcrever…", "aviso");
    const ano = 2000 + (parseInt(String(info.versao), 10) || 25);
    const presets = ["Adobe Premiere Pro " + ano, "Adobe Media Encoder " + ano].map((d) => path.join("C:/Program Files/Adobe", d, "MediaIO/systempresets/3F3F3F3F_57415645/Waveform Audio 48kHz 16-bit.epr"));
    const preset = presets.find((p) => fs.existsSync(p));
    if (!preset) throw new Error("Não achei a predefinição de áudio WAV do Premiere " + ano + ".");
    const wav = arq.replace(/\.json$/, "-mix.wav");
    await jsxJson("mp_exportarAudioSeq(" + str(wav.replace(/\//g, "\\")) + ", " + str(preset.replace(/\//g, "\\")) + ")");
    palavras = await nucleo.transcreverClipe({ midia: wav, entrada: 0, saida: info.duracao, inicio: 0, fim: info.duracao, nome: "áudio da sequência" }, c, log);
  } else {
    for (const [i, cl] of clipes.entries()) {
      if (!cl.midia || !fs.existsSync(cl.midia)) { log("  clipe " + (i + 1) + ": " + (cl.aninhada ? "sequência aninhada" : cl.midia ? "arquivo não existe (" + cl.midia + ")" : "sem arquivo") + ", pulei", "aviso"); continue; }
      log("Clipe " + (i + 1) + "/" + clipes.length + ": " + cl.nome);
      palavras = palavras.concat(await nucleo.transcreverClipe(cl, c, log));
    }
  }
  palavras = palavras.filter((p, k) => !(k > 0 && palavras[k - 1].bruto === p.bruto && palavras[k - 1].t === p.t));
  if (!semMidia) palavras = aplicaRoteiro(palavras, clipes);
  if (palavras.length) fs.writeFileSync(arq, JSON.stringify(palavras));   // nunca guarda transcrição vazia
  else log("Não achei fala nenhuma pra transcrever.", "aviso");
  return { info, arq, palavras };
}

const evitarRe = () => { const t = $("r_evitar").value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean); return (p) => t.some((x) => p.toLowerCase().includes(x)); };
async function opcoesPara(tr, usados, n = 40) {
  const ev = evitarRe();
  const r = await pedir({ cmd: "buscar", q: tr.q, n, tipo: "video", maxdur: 60, semTexto: $("r_semtexto").checked, soHomensIdosos: $("mx_homens").checked, semProduto: $("r_semproduto").checked });
  const doMat = new Set((tr.matTodos || []).map((x) => norm(x.caminho)));   // o material do bloco aparece pela pasta, não duas vezes
  const ok = r.resultados.filter((x) => !ev(x.caminho) && (x.duracao || 0) >= tr.dur + 0.2 && !doMat.has(norm(x.caminho)));
  tr.n = n; tr.fim = r.resultados.length < n;   // fim = o índice não tem mais nada pra essa busca
  // pasta preferida (do dicionário de ideias) sobe na lista, sem esconder o resto
  const pf = (tr.pasta || "").toLowerCase(), daPasta = (x) => pf && x.caminho.toLowerCase().includes(pf);
  const ord = pf ? [...ok.filter(daPasta), ...ok.filter((x) => !daPasta(x))] : ok;
  const livre = (x) => !usados.has(x.caminho) && !jaNoBloco(x.caminho);   // o que já está nas variações do bloco vai pro fim da lista
  return juntaOps(tr, [...ord.filter(livre), ...ord.filter((x) => !livre(x))]);
}
function juntaOps(tr, bib) {
  // 🦴 b-roll de outra parte do corpo (joelho num roteiro de próstata) vai pro fim da lista
  const tema = nucleo.temaCorpo((auto || []).map((t) => t.texto)), fora = (x) => nucleo.foraDoTema(x.caminho, tr.texto, tema);
  bib = [...bib.filter((x) => !fora(x)), ...bib.filter(fora)];
  const mat = tr.q === tr.q0 ? tr.mat || [] : [];   // mudou a busca à mão: vale só a biblioteca
  return tr.par && mat.length ? [...mat, ...bib] : [...bib.slice(0, 1), ...mat, ...bib.slice(1)];   // 📁 casou com a frase: primeiro; senão, fica de sugestão do lado
}
// ♻️ repetir da biblioteca no mesmo vídeo: só se o já usado combina bem mais que o melhor livre, e longe da outra vez
const FOLGA_REPETE = 0.35;   // a nota da busca é em "desvios"
function repetida(bib, usados, tr, feitos) {
  if (!$("r_repete").checked) return null;
  const nota = (o) => (o && o.nota) || 0, usada = bib.filter((o) => usados.has(o.caminho) && !jaNoBloco(o.caminho)).sort((a, b) => nota(b) - nota(a))[0], livre = bib.find((o) => !usados.has(o.caminho) && !jaNoBloco(o.caminho));
  if (!usada || (livre && nota(usada) - nota(livre) < FOLGA_REPETE)) return null;
  return feitos.every((t) => !t.marcado || !t.escolha || t.escolha.caminho !== usada.caminho || Math.abs(t.ini - tr.ini) >= nucleo.LONGE) ? usada : null;
}
const iniDo = (op, dur) => nucleo.entradaBroll(op, dur);   // começa no segundo que mais combina com a frase (sem passar do fim do clipe)

// 🔗 cenas emendadas: tr.liga = esta cena continua o vídeo da cena de cima (um clipe só cobrindo as duas, sem corte)
const fimTr = (x) => x.ini + x.dur;   // (tr.fim é usado pela busca como "acabaram os resultados")
const cabecaDe = (i) => { while (i > 0 && auto[i].liga) i--; return i; };
const membrosDe = (h) => { const m = [auto[h]]; for (let k = h + 1; k < auto.length && auto[k].liga; k++) m.push(auto[k]); return m; };
const grupoDe = (tr) => membrosDe(cabecaDe(auto.indexOf(tr)));
function escolheNoGrupo(tr, op) { for (const x of grupoDe(tr)) { x.escolha = op; x.marcado = true; x.manual = true; } }
function marcaGrupo(tr, on) { for (const x of grupoDe(tr)) { x.marcado = on; x.manual = true; } }   // manual = você mexeu: o "encaixar de novo" respeita
function ligar(i, on) {
  const tr = auto[i]; if (!tr || i <= 0) return;
  if (on) {
    const cab = auto[cabecaDe(i - 1)];
    const op = cab.marcado && cab.escolha ? cab.escolha : tr.escolha || cab.escolha;   // vale o vídeo de cima; se a de cima estava desligada, vale o de baixo
    tr.liga = true; if (op) escolheNoGrupo(tr, op); else marcaGrupo(tr, true);
  } else {
    tr.liga = false;
    const pad = tr.ops.find((o) => o.caminho === tr.padrao) || tr.ops[0] || null;
    for (const x of membrosDe(i)) x.escolha = pad;
  }
}
// blocos que viram clipe na timeline: cada grupo emendado vira UM b-roll, do começo da 1ª cena ao fim da última
function blocosBroll() {
  const out = [];
  auto.forEach((tr, h) => {
    if ((h > 0 && tr.liga) || !tr.marcado || !tr.escolha) return;
    const g = membrosDe(h), quer = +(fimTr(g[g.length - 1]) - tr.ini).toFixed(3), tem = tr.escolha.duracao || quer;
    out.push({ tr, g, ini: tr.ini, dur: Math.min(quer, tem), quer, curto: tem < quer - 0.05 });
  });
  return out;
}
function botaoLiga(i, redesenha) {
  const tr = auto[i], b = document.createElement("button");
  b.className = "liga" + (tr.liga ? " on" : ""); b.textContent = "🔗";
  b.title = tr.liga ? "Desemendar: esta cena volta a ter um vídeo próprio" : "Emendar com a cena de cima: o mesmo vídeo continua rodando (um corte a menos)";
  b.addEventListener("click", (e) => { e.stopPropagation(); ligar(i, !tr.liga); redesenha(); });
  return b;
}
function avisoGrupo(i) {
  if (auto[i].liga) return { txt: "🔗 continua o vídeo da cena de cima · clique numa miniatura pra trocar o vídeo do grupo todo", curto: false };
  const g = membrosDe(i); if (g.length < 2) return null;
  const quer = fimTr(g[g.length - 1]) - auto[i].ini, tem = auto[i].escolha ? auto[i].escolha.duracao || quer : quer;
  if (tem < quer - 0.05) return { txt: "⚠ este vídeo tem " + tem.toFixed(1) + " s e as " + g.length + " cenas emendadas pedem " + quer.toFixed(1) + " s: o fim fica sem b-roll. Escolha um vídeo mais longo.", curto: true };
  return { txt: "🔗 um vídeo só cobre " + g.length + " cenas (" + quer.toFixed(1) + " s)", curto: false };
}

function desenhaAuto() {
  const box = $("r_lista"); box.innerHTML = ""; desenhaMaterial();
  $("r_acoes").style.display = auto.length ? "flex" : "none";
  if (auto.length) desenhaRegua(box);
  auto.forEach((tr, i) => {
    const emGrupo = tr.liga || (auto[i + 1] && auto[i + 1].liga);
    const d = document.createElement("div"); d.className = "trecho" + (tr.marcado ? "" : " off") + (tr.liga ? " ligada" : "") + (emGrupo ? " grupo" : "");
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = tr.marcado;
    cb.addEventListener("change", () => { if (emGrupo) { marcaGrupo(tr, cb.checked); redesenhaTudo(); } else { tr.marcado = cb.checked; tr.manual = true; d.classList.toggle("off", !cb.checked); } });
    const corpo = document.createElement("div"); corpo.className = "corpo";
    const fala = document.createElement("div"); fala.className = "fala"; fala.title = "Clique pra levar a agulha até aqui";
    const b = document.createElement("b"); b.textContent = `${tr.dur.toFixed(1)} s `; fala.appendChild(botaoTempo(tr.ini)); fala.appendChild(b); fala.appendChild(document.createTextNode(tr.texto));
    fala.addEventListener("click", () => jsx(`mp_irPara(${tr.ini})`));
    const q = document.createElement("input"); q.className = "q" + (tr.ideia ? " ideia" : ""); q.value = tr.q; q.title = "Busca usada. Edite e aperte Enter pra buscar de novo.";
    q.addEventListener("keydown", (e) => { if (e.key !== "Enter") return; tarefa("Buscar de novo", async () => {
      tr.q = q.value.trim(); const usados = new Set(auto.filter((x, k) => k !== i && x.escolha).map((x) => x.escolha.caminho));
      tr.ops = await opcoesPara(tr, usados); tr.ver = 6; tr.escolha = tr.ops[0] || null; tr.padrao = tr.escolha ? tr.escolha.caminho : null; tr.manual = true; if (emGrupo && tr.escolha) escolheNoGrupo(tr, tr.escolha); desenhaAuto(); log(`Trecho ${tr.ini.toFixed(1)}s: ${tr.ops.length} opções pra "${tr.q}"`);
    }); });
    const ops = document.createElement("div"); ops.className = "ops";
    if (!tr.ops.length) { const v = document.createElement("div"); v.className = "vazio"; v.textContent = "Nada bom achado. Mude a busca acima."; ops.appendChild(v); }
    const ver = tr.ops.slice(0, tr.ver || 6);
    const ehEsc = (op) => tr.escolha && (tr.escolha === op || tr.escolha.caminho === op.caminho);   // na cena emendada o vídeo vem da cena de cima
    if (tr.escolha && !ver.some(ehEsc)) ver.unshift(tr.escolha);
    for (const op of ver) {
      const o = document.createElement("div"); o.className = "op" + (ehEsc(op) ? " sel" : ""); o.title = op.caminho;
      o.addEventListener("click", () => { escolheNoGrupo(tr, op); redesenhaTudo(); });
      const du = document.createElement("span"); du.textContent = durTxt(op);
      const qo = quadroScrub(op); selos(qo, op, true); seloMat(qo, op); o.appendChild(qo); o.appendChild(du); ops.appendChild(o);
    }
    if (tr.ops.length > (tr.ver || 6) || (!tr.fim && tr.ops.length)) {
      const mais = document.createElement("div"); mais.className = "op mais"; mais.textContent = "➕ mais"; mais.title = "Mostrar outros vídeos pra esta busca";
      mais.title = "Abrir a galeria com todas as opções deste trecho";
      mais.addEventListener("click", () => abrirGaleria(tr));
      ops.appendChild(mais);
    }
    corpo.appendChild(fala); corpo.appendChild(q);
    const av = avisoGrupo(i); if (av) { const a = document.createElement("div"); a.className = "avisoGrupo" + (av.curto ? " curto" : ""); a.textContent = av.txt; corpo.appendChild(a); }
    corpo.appendChild(ops);
    d.appendChild(cb); d.appendChild(corpo);
    if (i > 0) d.appendChild(botaoLiga(i, redesenhaTudo));
    box.appendChild(d);
  });
}

// ---------- galeria de b-roll (abre no "➕ mais") ----------
let galTr = null, galVideo = null;
const pastaDe = (p) => { const partes = String(p).split(/[\\/]/); return partes.slice(-2, -1)[0] || ""; };
function paraVideo() { if (galVideo) { try { galVideo.pause(); galVideo.removeAttribute("src"); galVideo.load(); galVideo.remove(); } catch (e) {} galVideo = null; } }
function redesenhaTudo() { desenhaAuto(); if (noPlano()) tarefa("Atualizar plano", desenhaPlano); }
function fecharGaleria() { paraVideo(); $("galeria").style.display = "none"; galTr = null; desenhaAuto(); if (noPlano()) tarefa("Atualizar plano", desenhaPlano); }
function desenhaGaleria() {
  const tr = galTr; if (!tr) return;
  const grade = $("g_grade"); paraVideo(); grade.innerHTML = "";
  const grp = grupoDe(tr), usados = new Set(auto.filter((x) => !grp.includes(x) && x.escolha && x.marcado).map((x) => x.escolha.caminho));
  $("g_fala").innerHTML = ""; const b = document.createElement("b"); b.textContent = tr.ini.toFixed(1) + "s · " + tr.dur.toFixed(1) + "s"; $("g_fala").appendChild(b); $("g_fala").appendChild(document.createTextNode(tr.texto));
  $("g_info").textContent = tr.ops.length + " opção(ões) · passe o mouse pra ver o vídeo · clique pra escolher" + (tr.fim ? " · não tem mais nada pra essa busca" : "");
  $("g_mais").style.display = tr.fim || (tr.n || 40) >= 200 ? "none" : "block";
  const temMat = (tr.matTodos || []).length; if (!temMat) matSoGaleria = false;
  $("g_mat").style.display = temMat ? "" : "none"; $("g_mat").textContent = matSoGaleria ? "🔎 Ver a biblioteca" : "📁 Só o material do bloco (" + temMat + ")";
  if (matSoGaleria) { $("g_mais").style.display = "none"; $("g_info").textContent = temMat + " arquivo(s) da pasta do bloco, do que mais combina pro que menos combina · clique pra escolher"; }
  for (const op of matSoGaleria ? tr.matTodos : tr.ops) {
    const d = document.createElement("div"); d.className = "gop" + (tr.escolha === op ? " sel" : ""); d.title = op.caminho;
    const q = quadroScrub(op);
    const du = document.createElement("span"); du.className = "dur"; du.textContent = durTxt(op); q.appendChild(du);
    if (usados.has(op.caminho)) usadosSeq.add(norm(op.caminho));
    selos(q, op); seloMat(q, op); botaoEtq(q, op);
    const nm = document.createElement("div"); nm.className = "nome"; nm.textContent = pastaDe(op.caminho) + " / " + op.caminho.split(/[\\/]/).pop();
    d.appendChild(q); d.appendChild(nm);
    d.addEventListener("click", () => { escolheNoGrupo(tr, op); log(`Trecho ${tr.ini.toFixed(1)}s: escolhido ${op.caminho.split(/[\\/]/).pop()}`, "ok"); fecharGaleria(); });
    grade.appendChild(d);
  }
}
async function galeriaBuscar(n) {
  const tr = galTr; if (!tr) return;
  const rolagem = $("g_grade").scrollTop;
  const grp = grupoDe(tr), usados = new Set(auto.filter((x) => !grp.includes(x) && x.escolha && x.marcado).map((x) => x.escolha.caminho));
  tr.ops = await opcoesPara(tr, usados, n);
  if (!tr.escolha || !tr.ops.includes(tr.escolha)) { const e = tr.escolha && tr.ops.find((o) => o.caminho === tr.escolha.caminho); if (e) tr.escolha = e; }
  desenhaGaleria();
  $("g_grade").scrollTop = rolagem;
}
$("g_mat").addEventListener("click", () => { matSoGaleria = !matSoGaleria; desenhaGaleria(); });
function abrirGaleria(tr) {
  matSoGaleria = false;
  atualizaUsadosSeq().then(() => { if (galTr === tr) desenhaGaleria(); });
  galTr = tr; $("g_q").value = tr.q; $("galeria").style.display = "flex"; desenhaGaleria();
  if ((tr.n || 40) < 60 && !tr.fim) tarefa("Galeria de b-roll", () => galeriaBuscar(60));
}
$("g_fechar").addEventListener("click", fecharGaleria);
tamanhoMini("g_tam", "g_grade", 190);
tamanhoMini("b_tam", "b_res", 160);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && galTr) fecharGaleria(); });
const galNovaBusca = () => { if (!galTr) return; galTr.q = $("g_q").value.trim(); galTr.n = 0; galTr.fim = false; tarefa("Buscar na galeria", () => galeriaBuscar(60)); };
$("g_buscar").addEventListener("click", galNovaBusca);
$("g_q").addEventListener("keydown", (e) => { if (e.key === "Enter") galNovaBusca(); });
$("g_mais").addEventListener("click", () => { if (galTr) tarefa("Mais opções", () => galeriaBuscar(Math.min(200, (galTr.n || 60) * 2))); });

(function () { try { const o = JSON.parse(localStorage.getItem("meupainel_rcor") || "{}"); if (o.on != null) $("r_cor_on").checked = o.on; if (o.modo) $("r_cor_modo").value = o.modo; if (o.cor != null) $("r_cor").value = o.cor; if (o.tri) $("r_cor_tri").value = o.tri; } catch (e) {} })();
const pintaRcor = () => { const o = $("r_cor").selectedOptions[0]; $("r_cor").style.color = o ? o.style.color : ""; };
for (const k of ["r_cor_on", "r_cor_modo", "r_cor", "r_cor_tri"]) $(k).addEventListener("change", () => { pintaRcor(); try { localStorage.setItem("meupainel_rcor", JSON.stringify({ on: $("r_cor_on").checked, modo: $("r_cor_modo").value, cor: $("r_cor").value, tri: $("r_cor_tri").value })); } catch (e) {} });
pintaRcor();

// régua: o que aparece na tela em cada momento
let autoCtx = null;    // { id da sequência, freq, tudo } da última análise: o "encaixar de novo" usa as mesmas regras
let autoInfo = null;   // { dur, vazia, avatar: [[ini, fim]] }
function desenhaRegua(box) {
  const dur = Math.max((autoInfo && autoInfo.dur) || 0, fimTr(auto[auto.length - 1])), pc = (t) => (100 * t / dur).toFixed(2) + "%", vazia = autoInfo && autoInfo.vazia;
  const bar = document.createElement("div"); bar.className = "regua"; bar.style.background = vazia ? "#2a2a2e" : "#55555c";
  const poe = (a, b, cor, dica) => { const m = document.createElement("div"); m.style.cssText = "left:" + pc(a) + ";width:" + pc(b - a) + ";background:" + cor; m.title = dica; bar.appendChild(m); };
  for (const [a, b] of (autoInfo && autoInfo.avatar) || []) poe(a, b, "#55555c", "avatar");
  const bl = blocosBroll(); for (const b of bl) poe(b.ini, b.ini + b.dur, b.tr.escolha.material ? "#3ecf8e" : "#8C51FF", fmt(b.ini) + " " + b.tr.escolha.caminho.split(/[\\/]/).pop());
  const nm = bl.filter((b) => b.tr.escolha.material).length, s = document.createElement("small"); s.className = "desc";
  s.textContent = bl.length + " b-roll(s)" + (nm ? ", " + nm + " do material do bloco" : "") + " · roxo biblioteca" + (nm ? " · verde material do bloco" : "") + " · cinza avatar" + (vazia ? " · preto tela vazia" : "");
  box.appendChild(bar); box.appendChild(s);
}
// a mesma escolha nos dois lugares (botão Montar e esta aba): pula os trechos do avatar e, com a V1 vazia, cobre tudo que sobrar
async function sugereBroll({ avatar } = {}) {
  const campos = ["r_cor_on", "r_cor_modo", "r_cor", "r_cor_tri", "r_freq"].map((k) => [k, k === "r_cor_on" ? "checked" : "value"]), antes = campos.map(([k, c]) => $(k)[c]);
  try {
    const iv = [];
    if (avatar) {
      const cor = $("v_cor").value; iv.push(...(await clipesDaCor(parseInt(cor, 10), "a", 0)).clipes.map((c) => [c.inicio, c.fim]));
      $("r_cor_on").checked = true; $("r_cor_modo").value = "fora"; $("r_cor").value = cor; $("r_cor_tri").value = "a0";
    }
    // tela preta: a V1 não tem imagem fora do avatar (vazia, ou só com os vídeos do avatar já encaixados)
    const livres = nucleo.subtrair((await jsxJson("mp_clipes()")).clipes.map((c) => [c.inicio, c.fim]), iv), soma = (l) => l.reduce((s, [a, b]) => s + b - a, 0);
    const v1 = ((await jsxJson("mp_mapaTimeline()")).video || []).filter((v) => v.tr === 0 && !v.extra).map((v) => [v.ini, v.fim]), vazia = soma(nucleo.subtrair(livres, v1)) > soma(livres) * 0.7;
    const tudo = vazia || !!avatar;   // avatar pintado: ele aparece só na cor dele, o resto é todo do b-roll (no HeyGen ali seria tela preta)
    if (tudo) $("r_freq").value = "1";
    if (avatar && !vazia) log("Avatar pintado: o b-roll cobre tudo que está fora da cor dele, do começo ao fim.");
    autoInfo = { dur: (await jsxJson("mp_info()")).duracao || 0, vazia, avatar: iv };
    await fazSugerirBroll({ tudo });
  } finally { campos.forEach(([k, c], i) => { $(k)[c] = antes[i]; }); }
}
// aba B-roll: descobre sozinha se há trechos do avatar pintados. O filtro de cor que você ligou à mão continua mandando
async function sugerirNaAba() {
  if (!$("r_igual").checked || $("r_cor_on").checked) { autoInfo = null; return fazSugerirBroll(); }
  let avatar = false;
  try { const rc = await clipesDaCor(parseInt($("v_cor").value, 10), "a", 0); avatar = rc.clipes.length > 0 && rc.clipes.length < rc.todos.length; if (avatar) log("🧑 " + rc.clipes.length + " trecho(s) pintados pro avatar na A1: não ponho b-roll neles."); } catch (e) {}
  await sugereBroll({ avatar });
}

const fazSugerirBroll = async ({ tudo } = {}) => {
  const c = cfg();
  const { info, palavras } = await falaDaSequencia(c);
  if (!palavras.length) throw new Error("Não achei fala na V1/A1.");
  let trechos = nucleo.trechosBroll(palavras, TAMANHOS[$("r_tam").value] || TAMANHOS.medio);
  // cada trecho vai até o começo do próximo (sem buraquinho entre um b-roll e outro); o último vai até o fim
  trechos.forEach((t, k) => {
    const prox = trechos[k + 1];
    t.fim = prox ? (prox.ini - t.fim < 1.2 ? prox.ini : t.fim + 0.3) : Math.max(t.fim, Math.min(info.duracao || t.fim, t.fim + 1.5));
    t.dur = +(t.fim - t.ini).toFixed(3);
  });
  const inteira = tudo || (parseInt($("r_freq").value, 10) || 1) === 1;   // "na sequência toda": nenhum pedaço livre pode ficar sem vídeo
  // avatar em vai-e-volta (Dream Face): onde ele volta no tempo sempre entra b-roll, seja qual for a frequência
  const vir = await viradasSeq({ folga: 0.75 }), naVirada = (t) => vir.fora.some(([a, b]) => Math.min(b, t.fim) - Math.max(a, t.ini) > 0.05), cheia = inteira || vir.fora.length > 0;
  let livres = null;
  // só onde o rótulo da fala for (ou não for) a cor escolhida
  if ($("r_cor_on").checked) {
    const corN = parseInt($("r_cor").value, 10), fora = $("r_cor_modo").value === "fora", tv = $("r_cor_tri").value;
    const rc = await clipesDaCor(-99, tv[0], parseInt(tv.slice(1), 10) || 0);
    const perm = rc.todos.filter((c) => (fora ? c.rot !== corN : c.rot === corN)).map((c) => [c.inicio, c.fim]);
    const antes = trechos.length;
    livres = perm; trechos = cheia ? nucleo.cobreLivres(trechos, perm, palavras, { fps: info.fps }) : nucleo.limitarTrechos(trechos, perm, 1.0);
    const nomeCor = (typeof CORES_ROT !== "undefined" && CORES_ROT[corN]) || ("cor " + corN);
    log((fora ? "Fora do " : "Só no ") + nomeCor + " (" + rc.fonte + "): " + trechos.length + " de " + antes + " trechos ficaram" + (trechos.some((t) => t.cortado) ? " (alguns encurtados pra caber)" : "") + ".");
    if (!trechos.length) throw new Error("Nenhum trecho ficou dentro da cor escolhida. Confira a cor e a trilha (o 🔍 da ferramenta Exportar mostra as cores usadas).");
  }
  else if (cheia) { livres = (await jsxJson("mp_clipes()")).clipes.map((x) => [x.inicio, x.fim]); trechos = nucleo.cobreLivres(trechos, livres, palavras, { fps: info.fps }); }
  log(`${palavras.length} palavras → ${trechos.length} trechos. Buscando b-rolls…`);
  if (!srv) log("Carregando a IA de busca (só na primeira vez, uns segundos)…");
  const freq = parseInt($("r_freq").value, 10) || 1, usados = new Set(); autoCtx = { id: info.id, freq, tudo: !!tudo, livres: inteira ? livres : null };
  const ideias = nucleo.lerIdeias(c.ideias); if (ideias.length) log(`${ideias.length} ideia(s) no dicionário de b-roll`);
  let ant = ""; auto = []; await atualizaUsadosSeq();
  const nBloco = await atualizaBloco(); if (doBloco.size) log(`🔁 ${doBloco.size} b-roll(s) já usados em ${nBloco} outra(s) sequência(s) do projeto ficam de fora`);
  // 🧠 o Qwen local lê o roteiro inteiro e escreve uma cena filmável pra cada trecho (sem Ollama: busca pelas palavras, como antes)
  let vis = [];
  try {
    const t0 = Date.now(); log("🧠 Qwen lendo o roteiro e escrevendo a cena de cada trecho…");
    vis = await nucleo.buscasVisuais(trechos, { publico: $("mx_homens") && $("mx_homens").checked ? "homem idoso" : "" }, (k, n) => log("  " + k + "/" + n + " trechos", "fraco"));
    log("🧠 " + vis.filter(Boolean).length + " de " + trechos.length + " buscas escritas pela IA (" + Math.round((Date.now() - t0) / 1000) + " s). Dá pra editar qualquer uma na lista.", "ok");
  } catch (e) { log("🧠 IA do roteiro indisponível (" + String(e.message || e).slice(0, 100) + "): buscando pelas palavras da fala. Abra o Ollama pra usar.", "aviso"); }
  // 📁 frases do avatar também concorrem, mas só ficam as que ganharam material do bloco
  const noAv = autoInfo && autoInfo.avatar && autoInfo.avatar.length && matFontes.length ? await trechosNoAvatar() : [];
  let nMat = 0; try {
    nMat = await casaMaterialDoBloco(trechos.concat(noAv), vis.concat(noAv.map(() => "")), { podeNoComeco: tudo });
    const entra = noAv.filter((t) => t.par); logSobreAvatar(entra);
    if (entra.length) { const j = trechos.map((t, i) => [t, vis[i]]).concat(entra.map((t) => [t, ""])).sort((a, b) => a[0].ini - b[0].ini); trechos = j.map((x) => x[0]); vis = j.map((x) => x[1]); }
  } catch (e) { log("📁 Não consegui usar o material do bloco: " + String(e.message || e).slice(0, 200) + ". Segui com a biblioteca.", "aviso"); }
  const marca = nMat ? nucleo.marcaFrequencia(trechos.length, freq, trechos.map((t, i) => (t.par ? i : -1)).filter((i) => i >= 0), (i) => tudo || trechos[i].ini >= 1.5) : null;
  for (const [i, t] of trechos.entries()) {
    const base = nucleo.consultaDe(t.texto), ideia = vis[i] ? null : nucleo.ideiaPara(t.texto, ideias, i);
    const q = vis[i] || (ideia ? ideia.q : (base.split(" ").length < 3 ? (ant + " " + base).trim() : base)); ant = base;   // IA do roteiro > dicionário de ideias > frase > contexto da anterior
    const tr = { ...t, q, q0: q, ideia: !!ideia, ia: !!vis[i], pasta: ideia ? ideia.pasta : "", virada: naVirada(t), marcado: naVirada(t) || (marca ? marca[i] : tudo || (i % freq === 0 && t.ini >= 1.5)), ops: [], escolha: null, ver: 6 };   // o começo mostra o rosto de quem fala
    tr.ops = await opcoesPara(tr, usados); const bib = tr.ops.filter((o) => !o.material);   // material que não casou com esta frase só entra se você clicar
    tr.escolha = (tr.par && tr.ops.find((o) => o.caminho === tr.par)) || repetida(bib, usados, tr, auto) || bib.find((o) => !usados.has(o.caminho) && !jaNoBloco(o.caminho)) || bib.find((o) => !usados.has(o.caminho)) || bib[0] || null;
    if (!tr.escolha) tr.marcado = false;
    tr.padrao = tr.escolha ? tr.escolha.caminho : null;
    if (tr.escolha && tr.marcado) usados.add(tr.escolha.caminho);
    auto.push(tr);
  }
  await tiraTexto(usados);
  desenhaAuto(); $("caixaAuto").open = true;
  log(`Pronto: ${auto.filter((x) => x.marcado).length} trechos marcados em "${info.nome}". Revise e clique em "Colocar os marcados".`, "ok");
};
// "na sequência toda": trecho que ficou sem vídeo (nada achado, ou tudo tinha texto escrito) procura mais fundo. Em último caso entra
// o que mais combinava, com aviso: tela preta é pior
async function preencheFaltas(usados, comTexto) {
  const faltam = auto.filter((t) => !t.manual && !t.liga && (!t.marcado || !t.escolha) && (autoCtx.tudo || t.ini >= 1.5)); if (!faltam.length) return;
  log("🔎 " + faltam.length + " trecho(s) ficaram sem vídeo: procurando outras opções…"); const ruins = [];
  for (const t of faltam) {
    const primeira = t.ops.find((o) => !o.material && !(comTexto.get(o.caminho) > 0.3)) || null, olhados = new Set(); let achei = null;
    const tenta = async () => {
      const i = auto.indexOf(t), lado = [auto[i - 1], auto[i + 1]].map((x) => x && x.escolha && x.escolha.caminho), peso = (o) => (usados.has(o.caminho) ? 2 : 0) + (jaNoBloco(o.caminho) ? 1 : 0);
      const l = t.ops.filter((o) => !o.material && !comTexto.has(o.caminho) && !olhados.has(o.caminho) && !lado.includes(o.caminho) && fs.existsSync(o.caminho)).map((o, k) => [peso(o), k, o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]).slice(0, 20);
      for (let k = 0; k < l.length && !achei; k += 4) {
        const lote = l.slice(k, k + 4); let r = {}; try { r = await nucleo.textoNoVideo(lote.map((o) => o.caminho), cfg()); } catch (e) {}
        for (const o of lote) { olhados.add(o.caminho); const x = r[o.caminho]; if (x && (x.tem || x.verde > 0.3)) comTexto.set(o.caminho, x.verde || 0); else if (!achei) achei = o; }
      }
    };
    await tenta();
    if (!achei) { t.ops = await opcoesPara(t, usados, 120); await tenta(); }
    if (!achei) { const q = nucleo.consultaDe(t.texto); if (q && q !== t.q) { const ops = t.ops; t.ops = await opcoesPara({ ...t, q }, usados, 60); await tenta(); const ja = new Set(t.ops.map((o) => o.caminho)); t.ops = [...t.ops, ...ops.filter((o) => !ja.has(o.caminho))]; } }
    if (!achei) { achei = primeira || t.ops.find((o) => !o.material && !(comTexto.get(o.caminho) > 0.3)) || null; if (achei) ruins.push(fmt(t.ini)); }
    if (!achei) { log("  ⚠ " + fmt(t.ini) + ": não achei nenhum vídeo. Mude a busca deste trecho na lista.", "aviso"); continue; }
    achei.semTextoOk = true; t.escolha = achei; t.padrao = achei.caminho; t.marcado = true; usados.add(achei.caminho);
  }
  if (ruins.length) log("  ⚠ Só achei vídeo com texto na imagem pra " + ruins.join(", ") + ". Coloquei mesmo assim pra não ficar preto: confira ou troque.", "aviso");
}
async function tiraTexto(usados) {
  const comTexto = new Map();   // arquivo → quanto tem de fundo verde
  // 🔤 b-roll com texto escrito na imagem (letreiro, legenda, título) sai: troca pela próxima opção limpa (OCR do Windows)
  try {
    let trocados = 0;
    for (let rodada = 0; rodada < 6; rodada++) {
      const alvo = auto.filter((t) => t.marcado && t.escolha && !t.escolha.semTextoOk);
      if (!alvo.length) break;
      if (rodada === 0) log("Lendo se os b-rolls escolhidos têm texto escrito na imagem…");
      const r = await nucleo.textoNoVideo(alvo.map((t) => t.escolha.caminho), cfg());
      for (const t of alvo) {
        const x = r[t.escolha.caminho];
        if (!x || (!x.tem && !(x.verde > 0.3))) { t.escolha.semTextoOk = true; continue; }
        comTexto.set(t.escolha.caminho, x.verde || 0); usados.delete(t.escolha.caminho);
        const nova = t.ops.find((o) => !o.material && !usados.has(o.caminho) && !comTexto.has(o.caminho) && !jaNoBloco(o.caminho) && o.caminho !== t.escolha.caminho);
        if (nova) { t.escolha = nova; t.padrao = nova.caminho; usados.add(nova.caminho); trocados++; }
        else { t.marcado = false; t.escolha = null; }
      }
    }
    // o que não deu pra conferir (acabaram as rodadas) não entra
    for (const t of auto) if (t.marcado && t.escolha && !t.escolha.semTextoOk) { t.marcado = false; t.escolha = null; }
    if (comTexto.size) log("🔤 " + comTexto.size + " b-roll(s) com texto na imagem ou fundo verde ficaram de fora" + (trocados ? " (" + trocados + " troca(s) por outro limpo)" : "") + ".");
  } catch (e) { log("Não consegui ler o texto dos b-rolls (" + e.message + "); segui sem essa checagem.", "aviso"); }
  if (autoCtx && autoCtx.livres) await preencheFaltas(usados, comTexto);
}
// 🔄 você pôs ou tirou material depois da análise: casa tudo de novo, quantas vezes quiser. Não refaz a transcrição nem as buscas,
// e o que você trocou, marcou, desmarcou ou emendou à mão fica como está
async function encaixaDeNovo() {
  await atualizaMaterial(); const info = await jsxJson("mp_info()");
  if (!auto.length || (autoCtx && autoCtx.id !== info.id)) {
    if (noPlano()) throw new Error("Esta escolha é de outra sequência. Abra a sequência da montagem e tente de novo.");
    log("A lista era de outra sequência: analisando \"" + info.nome + "\" do começo."); return sugerirNaAba();
  }
  if (!autoCtx) { const tudo = await v1Vazia(); autoCtx = { livres: null, id: info.id, freq: tudo ? 1 : parseInt($("r_freq").value, 10) || 1, tudo }; }
  const { freq, tudo } = autoCtx;
  await atualizaUsadosSeq(); await atualizaBloco();
  // os trechos por cima do avatar são refeitos do zero (menos os que você mexeu)
  const antesMap = new Map(auto.map((t) => [t.ini.toFixed(2), t.marcado && t.escolha ? t.escolha.caminho : ""]));
  auto = auto.filter((t) => !t.sobreAvatar || t.manual);
  const noAv = matFontes.length ? (await trechosNoAvatar()).filter((c) => !auto.some((t) => t.ini < c.fim - 0.05 && t.fim > c.ini + 0.05)) : [];
  let preso = auto.map((t, i) => !!(t.manual || t.liga || (auto[i + 1] && auto[i + 1].liga)));
  const todos = auto.concat(noAv);
  await casaMaterialDoBloco(todos, todos.map((t) => t.q0 || t.q || ""), { podeNoComeco: tudo, preso: preso.concat(noAv.map(() => false)) });
  const entra = noAv.filter((t) => t.par).map((c) => ({ ...c, q: c.texto, q0: c.texto, ideia: false, ia: false, pasta: "", virada: false, marcado: true, ops: [], escolha: null, ver: 6 }));
  logSobreAvatar(entra);
  if (entra.length) { const ps = new Set(auto.filter((_, i) => preso[i])); auto = auto.concat(entra).sort((a, b) => a.ini - b.ini); preso = auto.map((t) => ps.has(t)); }
  const antes = auto.map((t) => antesMap.get(t.ini.toFixed(2)) || "");
  const certos = auto.map((t, i) => (t.par || (preso[i] && t.marcado) ? i : -1)).filter((i) => i >= 0);
  const marca = nucleo.marcaFrequencia(auto.length, freq, certos, (i) => !preso[i] && (tudo || auto[i].ini >= 1.5));
  const usados = new Set(auto.filter((t, i) => t.marcado && t.escolha && (preso[i] || !t.escolha.material)).map((t) => t.escolha.caminho));
  auto.forEach((t, i) => {
    const bib = t.ops.filter((o) => !o.material); t.ops = juntaOps(t, bib); if (preso[i]) return;
    if (t.par) t.escolha = t.ops.find((o) => o.caminho === t.par) || null;
    else if (!t.escolha || t.escolha.material) t.escolha = bib.find((o) => !usados.has(o.caminho) && !jaNoBloco(o.caminho)) || bib.find((o) => !usados.has(o.caminho)) || bib[0] || null;
    t.marcado = !!t.escolha && (!!t.par || !!t.virada || marca[i]); t.padrao = t.escolha ? t.escolha.caminho : null;
    if (t.marcado) usados.add(t.escolha.caminho);
  });
  await tiraTexto(usados);
  desenhaAuto(); if (noPlano()) await desenhaPlano();
  const n = auto.filter((t, i) => (t.marcado && t.escolha ? t.escolha.caminho : "") !== antes[i]).length, p = preso.filter(Boolean).length;
  log("🔄 Encaixei de novo: " + n + " trecho(s) mudaram" + (p ? "; " + p + " que você mexeu à mão ficaram como estavam" : "") + ".", "ok");
}
$("bAuto").addEventListener("click", () => tarefa("B-roll automático pela fala", sugerirNaAba));

$("bAutoNada").addEventListener("click", () => { auto.forEach((t) => { t.marcado = false; t.manual = false; }); desenhaAuto(); });
const fazColocarBroll = async () => {
  const infoQ = await jsxJson("mp_info()"), cQ = cfg();
  // arquivo que mudou de lugar depois da análise: o Premiere abriria um aviso e travaria o painel
  for (const t of auto) if (t.marcado && t.escolha && !t.liga && !fs.existsSync(t.escolha.caminho)) {
    const postos = new Set(auto.filter((x) => x.marcado && x.escolha).map((x) => x.escolha.caminho)), o = t.ops.find((x) => !x.material && !postos.has(x.caminho) && (x.duracao || 0) >= t.dur && fs.existsSync(x.caminho));
    if (o) { log("  " + fmt(t.ini) + ": não achei mais o arquivo " + path.basename(t.escolha.caminho) + "; usei " + path.basename(o.caminho) + ".", "aviso"); t.escolha = o; }
  }
  const todos = blocosBroll(), blocos = todos.filter((b) => fs.existsSync(b.tr.escolha.caminho));
  for (const b of todos) if (!blocos.includes(b)) log("  ⚠ " + fmt(b.ini) + ": não achei mais o arquivo " + path.basename(b.tr.escolha.caminho) + ", ficou sem b-roll.", "aviso");
  const lista = blocos.map(({ tr: t, dur }) => ({ arquivo: t.escolha.caminho, t: t.ini, dur, ini: iniDo(t.escolha, dur), escala: nucleo.escalaCobre(nucleo.dimensoesVideo(t.escolha.caminho, cQ), infoQ.largura, infoQ.altura) }));
  if (!lista.length) throw new Error("Nenhum trecho marcado com b-roll escolhido.");
  const emendas = blocos.filter((b) => b.g.length > 1);
  if (emendas.length) log("🔗 " + emendas.length + " grupo(s) de cenas emendadas: " + emendas.map((b) => fmt(b.ini) + " (" + b.g.length + " cenas, " + b.dur.toFixed(1) + " s)").join(" · ") + ".");
  for (const b of blocos.filter((x) => x.curto)) log("  ⚠ " + fmt(b.ini) + ": o vídeo tem " + b.dur.toFixed(1) + " s e as cenas emendadas pediam " + b.quer.toFixed(1) + " s; o fim fica sem b-roll.", "aviso");
  // sem avatar piscando: b-roll que começa/termina a menos de 0,5 s de um corte da V1 estica até o corte
  try {
    const mp = await jsxJson("mp_mapaTimeline()"), cortes = (mp.video || []).filter((v) => v.tr === 0 && !v.extra).flatMap((v) => [v.ini, v.fim]);
    const g = nucleo.grudaNosCortes(lista, cortes); lista.length = 0; lista.push(...g);
    const n = g.filter((x) => x.grudou).length; if (n) log(n + " b-roll(s) esticado(s) até o corte do avatar (sem pedacinho piscando).");
  } catch (e) {}
  const tri = parseInt($("r_trilha").value, 10);
  log(`Colocando ${lista.length} b-roll(s) na V${tri + 1}…`);
  const r = await jsxJson(`mp_colocarBrolls(${str(JSON.stringify(lista))}, ${tri}, ${$("r_troca").checked})`);
  log(`Pronto: ${r.colocados} b-roll(s) na V${r.trilha}${r.trocados ? `, no lugar de ${r.trocados} que o painel tinha posto antes` : ""}${r.iguais ? `, ${r.iguais} já estava(m) no lugar` : ""}${r.pulados ? `, ${r.pulados} pulado(s) porque já tinha clipe ali` : ""} (bin "B-roll automático")`, "ok");
  if (r.audioTirado) log(`Tirei o áudio que veio junto com os b-rolls (${r.audioTirado}) e recoloquei ${r.restaurados} áudio(s) que ele tinha apagado.`, "aviso");
  for (const e of r.erros || []) log("  " + e, "aviso");
  // confere na timeline de verdade: sobrou pedaço sem vídeo nenhum fora do avatar?
  if (autoCtx && autoCtx.livres && autoCtx.id === infoQ.id) try {
    const vs = ((await jsxJson("mp_mapaTimeline()")).video || []).filter((x) => !x.extra), cor = (autoInfo && autoInfo.avatar) || [];
    // o avatar embaixo (Dream Face na V1 inteira) não conta como b-roll
    const doAv = new Set(vs.filter((x) => x.tr === 0 && cor.some(([a, b]) => Math.min(b, x.fim) - Math.max(a, x.ini) > 0.1)).map((x) => x.midia));
    const buracos = nucleo.subtrair(autoCtx.livres, vs.filter((x) => x.tr > 0 || !doAv.has(x.midia)).map((x) => [x.ini, x.fim])).filter(([a, b]) => b - a > 0.06);
    if (buracos.length) log("  ⚠ Ficou sem b-roll em: " + buracos.map(([a, b]) => fmt(a) + " a " + fmt(b)).join(", ") + ".", "aviso"); else log("✅ Conferi: todo o espaço fora do avatar tem b-roll.", "ok");
  } catch (e) {}
  {
    const feitos = blocos.map((b) => b.tr), itens = [];
    let trocas = 0;
    for (const t of feitos) {
      const trocou = t.padrao && t.escolha.caminho !== t.padrao && !t.escolha.material;   // o material é só deste bloco: não ensina a biblioteca
      // só aprende o que VOCÊ trocou: gravar a sugestão automática fazia ela voltar sempre (vídeos "coringa")
      if (trocou) {
        itens.push({ caminho: t.escolha.caminho, q: t.q, w: 1 });
        trocas++;
        const i = t.ops.findIndex((o) => o.caminho === t.escolha.caminho);
        for (const o of t.ops.slice(0, Math.min(Math.max(i, 0), 3))) if (!o.material && o.caminho !== t.escolha.caminho) itens.push({ caminho: o.caminho, q: t.q, w: -0.25 });
      }
    }
    if (itens.length) await aprende(itens, "✨ Aprendi com " + trocas + " troca(s) suas. As próximas buscas parecidas já vêm com elas no topo.");
    registraUso(feitos.map((t) => t.escolha.caminho));
  }
  // whoosh na entrada de cada b-roll (na trilha dos SFX)
  const c = cfg(), whoosh = path.join(c.pastaSfx || "", "whoosh-entra.wav");
  if ($("r_whoosh").checked && (r.tempos || []).length) {
    if (!fs.existsSync(whoosh)) log("Não achei whoosh-entra.wav na pasta dos SFX; pulei os whooshes.", "aviso");
    else { const ws = await prepLista(r.tempos.map((t) => ({ arquivo: whoosh, t: Math.max(0, t - 0.12) })), c); const rw = await jsxJson(`mp_inserir(${str(JSON.stringify(ws))}, ${c.trilha}, "SFX", true)`); log(`${rw.inseridos} whoosh(es) na A${c.trilha + 1}`, "ok"); }
  }
};
$("bAutoColocar").addEventListener("click", () => tarefa("Colocar b-rolls automáticos", fazColocarBroll));
// 📝 a opção do Feital Voz fica guardada neste PC
$("bUsarTexto") && $("bUsarTexto").addEventListener("click", () => tarefa("📄 Usar um texto", fazUsarTexto));
(function () { const k = "meupainel_roteiroVoz", el = $("c_roteiroVoz"); if (!el) return; if (localStorage.getItem(k) === "0") el.checked = false; el.addEventListener("change", () => localStorage.setItem(k, el.checked ? "1" : "0")); })();
