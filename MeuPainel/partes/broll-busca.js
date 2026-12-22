// partes/broll-busca.js — b-roll: servidor da IA de busca, aprendizado e busca manual
// ---------- 🎬 b-roll pelo índice de assets ----------
const cpr = require("child_process");
const B_CAMPOS = ["b_trilha", "b_tipo", "b_max", "b_dur"];
(function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_broll") || "{}"); } catch (e) {}
  $("b_max").value = s.b_max != null ? s.b_max : "4"; if (s.b_trilha != null) $("b_trilha").value = s.b_trilha; if (s.b_tipo != null) $("b_tipo").value = s.b_tipo; if (s.b_dur != null) $("b_dur").value = s.b_dur; })();
for (const k of B_CAMPOS) $(k).addEventListener("change", () => { const s = {}; for (const x of B_CAMPOS) s[x] = $(x).value; try { localStorage.setItem("meupainel_broll", JSON.stringify(s)); } catch (e) {} });

// servidor de busca (Python) que fica carregado enquanto o painel estiver aberto
let srv = null, srvPronto = null, srvBuf = "", srvSeq = 0;
const srvFila = new Map();
function servidor() {
  if (srv) return srvPronto;
  const c = cfg();
  if (!c.python) return Promise.reject(new Error(IA_AUSENTE));
  if (!fs.existsSync(c.python)) return Promise.reject(new Error("Não achei o Python do índice em: " + c.python));
  srv = cpr.spawn(c.python, ["-u", path.join(c.indice, "servidor.py")], { cwd: c.indice, windowsHide: true, env: Object.assign({}, process.env, { PYTHONIOENCODING: "utf-8" }) });
  srvPronto = new Promise((ok, falha) => srvFila.set(0, { ok, falha }));
  srv.stdout.on("data", (d) => {
    srvBuf += d.toString("utf8"); let i;
    while ((i = srvBuf.indexOf("\n")) >= 0) {
      const linha = srvBuf.slice(0, i); srvBuf = srvBuf.slice(i + 1);
      let j; try { j = JSON.parse(linha); } catch (e) { continue; }
      const f = srvFila.get(j.id); if (!f) continue; srvFila.delete(j.id);
      j.ok ? f.ok(j) : f.falha(new Error(j.erro || "erro na busca"));
    }
  });
  let srvErr = "";
  srv.stderr.on("data", (d) => { srvErr = (srvErr + d.toString("utf8")).slice(-2000); });
  srv.on("exit", () => {
    srv = null; const ult = srvErr.trim().split(/\r?\n/).filter((l) => l.trim()).pop() || "";
    for (const f of srvFila.values()) f.falha(new Error("o servidor de busca fechou" + (ult ? ": " + ult.slice(0, 300) : ""))); srvFila.clear();
  });
  return srvPronto;
}
async function pedir(cmd) { await servidor(); const id = ++srvSeq; return new Promise((ok, falha) => { srvFila.set(id, { ok, falha }); srv.stdin.write(JSON.stringify(Object.assign({ id }, cmd)) + "\n"); }); }
window.addEventListener("beforeunload", () => { try { srv && srv.kill(); } catch (e) {} });
setTimeout(() => { try { const c = cfg(); if (fs.existsSync(c.python) && fs.existsSync(path.join(c.indice, "servidor.py"))) servidor().catch(() => {}); } catch (e) {} }, 4000);

const urlArq = (p) => "file:///" + encodeURI(String(p).replace(/\\/g, "/"));
// ---------- ✨ aprendizado: o que você escolhe ensina a busca ----------
let usadosSeq = new Set(), seqAtual = "", ultimaBusca = "";
const norm = (p) => String(p || "").split(/[\\/]/).pop().toLowerCase();   // pelo nome do arquivo: acha mesmo se ele mudou de pasta
async function atualizaUsadosSeq() { try { const r = await jsxJson("mp_midiasNaSequencia()"); usadosSeq = new Set(r.midias.map(norm)); seqAtual = r.nome; } catch (e) {} }
async function registraUso(caminhos) {
  try { const info = await jsxJson("mp_info()"); const projeto = info.projeto ? path.parse(info.projeto).name : "";
    await pedir({ cmd: "uso", itens: caminhos.map((c) => ({ caminho: c, projeto, seq: info.nome })) }); for (const c of caminhos) usadosSeq.add(norm(c)); } catch (e) {}
}
async function aprende(itens, msg) {
  if (!itens.length) return;
  try { await pedir({ cmd: "aprender", itens }); if (msg) log(msg, "ok"); } catch (e) { log("Não consegui guardar o aprendizado: " + e.message, "aviso"); }
}
const quando = (t) => { if (!t) return ""; const d = Math.round((Date.now() / 1000 - t) / 86400); return d <= 0 ? "hoje" : d === 1 ? "ontem" : "há " + d + " dias"; };
// selos na miniatura: ✨ já escolhido pra algo parecido · já usado neste bloco
function selos(q, r, compacto) {
  if (r.escolhidoPara) { const a = document.createElement("span"); a.className = "selo ap"; a.textContent = compacto ? "✨" : "✨ " + r.escolhidoPara; q.appendChild(a); }
  if (usadosSeq.has(norm(r.caminho))) { const u = document.createElement("span"); u.className = "selo us"; u.textContent = compacto ? "usado" : "já usado nesta sequência"; q.appendChild(u); }
  else if (typeof jaNoBloco === "function" && jaNoBloco(r.caminho)) { const u = document.createElement("span"); u.className = "selo us"; const sq = doBloco.get(norm(r.caminho)) || []; u.textContent = compacto ? "variação" : "já está em " + sq.join(", "); u.title = "Já usado em: " + sq.join(", "); q.appendChild(u); }
  const dicas = [];
  if (r.escolhidoPara) dicas.push("✨ Você já escolheu este pra \"" + r.escolhidoPara + "\"");
  if (r.usos) dicas.push("Usado em " + r.usos + " projeto(s)" + (r.ultimoUso ? ", o último foi " + (r.ultimoUso.projeto || "?") + " (" + quando(r.ultimoUso.quando) + ")" : ""));
  if (r.etiquetas && r.etiquetas.length) dicas.push("🏷 " + r.etiquetas.join(", "));
  if (dicas.length) q.title = dicas.join("\n") + "\n" + r.caminho;
}
// 🏷 etiquetas do vídeo (as suas + as que o painel aprendeu)
let etqAlvo = null;
function botaoEtq(q, r) {
  const b = document.createElement("button"); b.className = "btnEtq" + ((r.etiquetas || []).length ? " tem" : ""); b.textContent = "🏷"; b.title = "Etiquetas deste vídeo";
  b.addEventListener("click", (e) => { e.stopPropagation(); abreEtq(r, b); });
  b.addEventListener("mouseenter", (e) => e.stopPropagation());
  q.appendChild(b);
}
function abreEtq(r, ancora) {
  etqAlvo = { r, ancora }; desenhaEtq();
  const box = $("etq"), b = ancora.getBoundingClientRect();
  box.style.display = "block";
  const w = box.offsetWidth, h = box.offsetHeight;
  box.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, b.right - w)) + "px";
  box.style.top = (b.bottom + h + 6 < window.innerHeight ? b.bottom + 4 : Math.max(6, b.top - h - 4)) + "px";
  setTimeout(() => { const i = box.querySelector("input"); if (i) i.focus(); }, 0);
}
function fechaEtq() { $("etq").style.display = "none"; etqAlvo = null; }
async function mudaEtq(cmd) {
  const r = etqAlvo.r, res = await pedir(Object.assign({ cmd: "etiquetar", caminho: r.caminho }, cmd));
  r.etiquetas = res.etiquetas; r.aprendidas = res.aprendidas; desenhaEtq();
  if (etqAlvo.ancora) etqAlvo.ancora.classList.toggle("tem", r.etiquetas.length > 0);
}
function desenhaEtq() {
  const box = $("etq"), r = etqAlvo.r; box.innerHTML = "";
  const tit = document.createElement("div"); tit.className = "tit"; tit.textContent = "🏷 " + r.caminho.split(/[\\/]/).pop(); box.appendChild(tit);
  const grupo = (txt, lista, auto) => {
    const g = document.createElement("div"); g.className = "grupo"; g.textContent = txt; box.appendChild(g);
    const ch = document.createElement("div"); ch.className = "chips"; box.appendChild(ch);
    if (!lista.length) { const v = document.createElement("span"); v.className = "fraco"; v.textContent = auto ? "nada ainda" : "nenhuma"; ch.appendChild(v); }
    for (const t of lista) {
      const c = document.createElement("span"); c.className = "chipE" + (auto ? " auto" : ""); c.textContent = (auto ? "✨ " : "") + t + " ";
      const x = document.createElement("b"); x.textContent = "×"; x.title = "Tirar"; x.addEventListener("click", () => tarefa("Etiquetas", () => mudaEtq(auto ? { remAuto: [t] } : { rem: [t] })));
      c.appendChild(x); ch.appendChild(c);
    }
  };
  const manuais = (r.etiquetas || []).filter((t) => t !== "favorito" && t !== "não mostrar");
  grupo("Suas etiquetas (a busca por elas traz este vídeo no topo)", manuais, false);
  grupo("Aprendidas com as suas escolhas", r.aprendidas || [], true);
  const i = document.createElement("input"); i.placeholder = "nova etiqueta + Enter (ex.: cravo, cozinha)";
  i.addEventListener("keydown", (e) => { if (e.key === "Escape") fechaEtq(); if (e.key !== "Enter" || !i.value.trim()) return; const v = i.value.split(",").map((t) => t.trim()).filter(Boolean); tarefa("Etiquetas", () => mudaEtq({ add: v })); });
  box.appendChild(i);
  const l = document.createElement("div"); l.className = "linha"; l.style.marginTop = "6px";
  for (const [tag, txt] of [["favorito", "⭐ favorito"], ["não mostrar", "🚫 não mostrar"]]) {
    const on = (r.etiquetas || []).includes(tag), b = document.createElement("button"); b.textContent = txt; if (on) b.classList.add("on");
    b.title = tag === "favorito" ? "Sobe um pouco em toda busca" : "Some das buscas (dá pra desfazer aqui)";
    b.addEventListener("click", () => tarefa("Etiquetas", () => mudaEtq(on ? { rem: [tag] } : { add: [tag] })));
    l.appendChild(b);
  }
  box.appendChild(l);
}
document.addEventListener("mousedown", (e) => { if (etqAlvo && !$("etq").contains(e.target) && !e.target.classList.contains("btnEtq")) fechaEtq(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && etqAlvo) fechaEtq(); });

// Miniatura com prévia: passar o mouse da esquerda pra direita percorre o vídeo (scrub).
// Enquanto o vídeo não carrega, mostra a miniatura mais próxima.
let scrubAtivo = null;
function quadroScrub(r) {
  const q = document.createElement("div"); q.className = "quadro";
  const mins = r.miniaturas || [], meio = mins.length ? urlArq(mins[nucleo.miniaturaDoMelhor(r)]) : "";   // o quadro que mais combina com a busca
  const img = document.createElement("img"); img.src = meio; q.appendChild(img);
  const barra = document.createElement("div"); barra.className = "barra"; q.appendChild(barra);
  let v = null, pronto = false, alvo = 0, buscando = false;
  const solta = () => { if (v) { try { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); } catch (e) {} } v = null; pronto = false; img.style.visibility = ""; img.src = meio; };
  const vai = () => { if (!v || !pronto || buscando) return; const d = v.duration || r.duracao || 0; if (!d) return; buscando = true; try { v.currentTime = Math.min(d - 0.05, alvo * d); } catch (e) { buscando = false; } };
  q.addEventListener("mouseenter", () => {
    if (scrubAtivo && scrubAtivo !== solta) scrubAtivo(); scrubAtivo = solta;
    if (r.tipo === "imagem" || !r.caminho) return;
    v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.playsInline = true;
    v.style.visibility = "hidden"; q.insertBefore(v, barra);
    v.addEventListener("loadeddata", () => { pronto = true; vai(); });
    v.addEventListener("seeked", () => { buscando = false; if (v) { v.style.visibility = ""; img.style.visibility = "hidden"; } vai(); });
    v.addEventListener("error", () => { solta(); });
    v.src = urlArq(r.caminho);
  });
  q.addEventListener("mousemove", (e) => {
    const b = q.getBoundingClientRect(); alvo = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width));
    barra.style.left = (alvo * 100).toFixed(1) + "%";
    if (!pronto && mins.length > 1) img.src = urlArq(mins[Math.min(mins.length - 1, Math.floor(alvo * mins.length))]);
    vai();
  });
  q.addEventListener("mouseleave", () => { solta(); if (scrubAtivo === solta) scrubAtivo = null; });
  return q;
}
// tamanho das miniaturas (guarda a escolha)
function tamanhoMini(idRange, idBox, padrao) {
  let v = padrao; try { v = parseInt(localStorage.getItem("meupainel_" + idRange), 10) || padrao; } catch (e) {}
  const aplica = () => { $(idBox).style.setProperty("--tam", v + "px"); };
  $(idRange).value = v; aplica();
  $(idRange).addEventListener("input", () => { v = parseInt($(idRange).value, 10) || padrao; aplica(); try { localStorage.setItem("meupainel_" + idRange, String(v)); } catch (e) {} });
}
function desenhaResultados(lista) {
  const box = $("b_res"); box.innerHTML = "";
  if (!lista.length) { box.innerHTML = '<span class="fraco">Nada encontrado.</span>'; return; }
  for (const r of lista) {
    const d = document.createElement("div"); d.className = "res"; d.title = r.caminho;
    const nome = document.createElement("div"); nome.className = "nome"; nome.textContent = r.rel.split(/[\\/]/).pop();
    const qd = quadroScrub(r); selos(qd, r); botaoEtq(qd, r); d.appendChild(qd); d.appendChild(nome);
    if (r.tipo === "video") { const du = document.createElement("span"); du.className = "dur"; du.textContent = Math.round(r.duracao) + "s"; d.appendChild(du); }
    if (r.versoes > 1) { const vv = document.createElement("span"); vv.className = "dur"; vv.style.left = "3px"; vv.style.right = "auto"; vv.textContent = "×" + r.versoes; vv.title = r.versoes + " versões deste clipe no seu banco (mostrando a de maior resolução)"; d.appendChild(vv); }
    d.addEventListener("click", () => tarefa("Colocar b-roll", async () => {
      const tri = parseInt($("b_trilha").value, 10), max = parseFloat($("b_max").value) || 0;
      const res = await jsxJson(`mp_inserirBroll(${str(r.caminho)}, ${tri}, ${max})`);
      d.classList.add("ok");
      aprende([{ caminho: r.caminho, q: ultimaBusca, w: 1 }]); registraUso([r.caminho]);
      log(`B-roll na V${res.trilha} em ${res.t.toFixed(2)} s: ${r.rel.split(/[\\/]/).pop()}${res.subclipe ? " (só vídeo" + (max ? `, até ${max} s` : "") + ")" : ""}`, "ok");
    }));
    box.appendChild(d);
  }
}

async function confereNovos() {
  try { const r = await pedir({ cmd: "contar" }); $("b_aviso").textContent = r.novos > 0 ? `${r.novos} arquivo(s) novo(s) nas pastas ainda não estão no índice. Clique em "Atualizar índice".` : ""; $("bRefazIndice").style.display = r.antigos > 0 ? "" : "none"; $("bRefazIndice").textContent = `⏱ refazer ${r.antigos} vídeo(s) do índice antigo`; } catch (e) {}
}
const buscar = () => tarefa("Buscar b-roll", async () => {
  const q = $("b_busca").value.trim(); if (!q) { log("Digite o que você procura.", "aviso"); return; }
  const ini = Date.now(); if (!srv) log("Carregando a IA de busca (só na primeira vez, uns segundos)…"); else if (srvFila.has(0)) log("A IA de busca ainda está terminando de carregar…");
  const r = await pedir({ cmd: "buscar", q, n: 24, tipo: $("b_tipo").value || null, maxdur: parseFloat($("b_dur").value) || 0, semTexto: $("r_semtexto").checked, soHomensIdosos: $("mx_homens").checked, semProduto: $("r_semproduto").checked });
  ultimaBusca = q; await atualizaUsadosSeq();
  desenhaResultados(r.resultados);
  const ap = r.resultados.filter((x) => x.escolhidoPara).length; if (ap) log("  ✨ " + ap + " vídeo(s) no topo porque você já escolheu pra algo parecido"); log(`"${q}": ${r.resultados.length} resultados em ${((Date.now() - ini) / 1000).toFixed(1)} s`);
  confereNovos();
});
$("bBuscar").addEventListener("click", buscar);
$("b_busca").addEventListener("keydown", (e) => { if (e.key === "Enter") buscar(); });

async function rodaIndice(refaz) {
  const c = cfg();
  if (!c.python) throw new Error(IA_AUSENTE);
  if (!fs.existsSync(c.python)) throw new Error("Não achei o Python do índice em: " + c.python);
  let ci = {}; try { ci = JSON.parse(fs.readFileSync(arqConfigIndice(c), "utf8")); } catch (e) {}
  if (!(ci.pastas || []).length) throw new Error("Nenhuma pasta de vídeos escolhida. Vá em ⚙️ Ajustes > Pastas do b-roll e adicione as suas pastas de assets.");
  if (process.env.HF_HOME && !fs.existsSync(process.env.HF_HOME)) log("Primeira vez: o painel vai baixar a IA de busca (uns 3 GB). Depois disso funciona sem internet.", "aviso");
  const roteiro = [refaz ? ["indexar.py", "--mais-quadros"] : ["indexar.py"], ["indexar_siglip.py"], ["varrer_projetos.py"]];
  if (Array.isArray(ci.pastasAudio)) roteiro.push(["indexar_audio.py", "--varrer"]);   // só quando a pessoa escolheu pastas de áudio (no PC do editor o áudio é indexado à parte)
  for (const [script, ...args] of roteiro) {
  if (!fs.existsSync(path.join(c.indice, script))) continue;
  if (script === "indexar_audio.py") log("  Áudio: músicas e efeitos das pastas escolhidas…");
  if (script === "indexar_siglip.py") log("  IA de imagem nova (SigLIP 2): vetores dos arquivos novos…");
  if (script === "varrer_projetos.py") log("  Histórico: lendo os projetos do Premiere novos ou alterados…");
  await new Promise((ok, falha) => {
    const p = cpr.spawn(c.python, ["-u", path.join(c.indice, script), ...args], { cwd: c.indice, windowsHide: true, env: Object.assign({}, process.env, { PYTHONIOENCODING: "utf-8", TQDM_DISABLE: "1", HF_HUB_DISABLE_PROGRESS_BARS: "1", TRANSFORMERS_VERBOSITY: "error" }) });
    let b = "", err = "";
    p.stdout.on("data", (d) => { b += d.toString("utf8"); let i; while ((i = b.indexOf("\n")) >= 0) { const l = b.slice(0, i).trim(); b = b.slice(i + 1); if (l) log("  " + l); } });
    p.stderr.on("data", (d) => { err = (err + d.toString("utf8")).slice(-2000); });
    p.on("exit", (code) => { const ult = err.trim().split(/\r?\n/).filter((l) => l.trim()).pop() || ""; code === 0 ? ok() : falha(new Error(script + " terminou com erro (código " + code + ")" + (ult ? ": " + ult.slice(0, 300) : ""))); });
  });
  }
  try { srv && srv.kill(); } catch (e) {}   // o servidor recarrega com os vetores novos (a IA de imagem só liga se eles existirem)
  log("Índice atualizado.", "ok"); $("b_aviso").textContent = ""; if (refaz) $("bRefazIndice").style.display = "none";
}
$("bIndice").addEventListener("click", () => tarefa("Atualizar índice de assets", () => rodaIndice(false)));
// índice de versão antiga (3 quadros por vídeo): refaz com mais quadros, pro b-roll começar no segundo certo. Se parar no meio, continua depois
$("bRefazIndice").addEventListener("click", () => tarefa("Refazer índice antigo", () => rodaIndice(true)));
