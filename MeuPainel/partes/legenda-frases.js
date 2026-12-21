// partes/legenda-frases.js — 🔎 corrigir a legenda por frase: acha, troca o texto, destaca palavra e refaz só aquele pedaço
let lf = null;   // { seqId, nome, frases: [{ folha, ini, fim, palavras, novas, sons }], aberta }
const LF_SONS = { pop: "pop.wav", ding: "ding.wav", tick: "tick.wav", whoosh: "whoosh-entra.wav" };
try { $("lf_som").value = localStorage.getItem("meupainel_lfsom") || ""; } catch (e) {}
$("lf_som").addEventListener("change", () => { try { localStorage.setItem("meupainel_lfsom", $("lf_som").value); } catch (e) {} });
const lfTexto = (l) => l.map((p) => p.txt).join(" ");
const lfMudou = (f) => JSON.stringify(f.novas) !== JSON.stringify(f.palavras);
const lfMudadas = () => (lf ? lf.frases.filter(lfMudou) : []);
// grupo = a frase como você lê (pode passar por várias camadas/fontes); cada parte é o pedaço de uma camada
const gNovas = (g) => nucleo.palavrasDoGrupo(g.partes, "novas").map((x) => x.p);
const gMudou = (g) => g.partes.some(lfMudou);

// legenda feita antes desta versão: não guardou o próprio texto; monta de volta com o nome do arquivo e o palavras.json da pasta
function legendaAntiga(c) {
  const m = path.basename(c.midia).match(/^legenda-(.+)-([a-z0-9]+)-\d{3}\.mov$/i); if (!m) return null;
  const dest = m[1] === "destaque", estilo = dest ? "editorial" : m[1]; if (!estilos.some((e) => e.id === estilo)) return null;
  let pal; try { const d = path.dirname(c.midia), o = path.join(d, "palavras-original.json"); pal = JSON.parse(fs.readFileSync(fs.existsSync(o) ? o : path.join(d, "palavras.json"), "utf8")); } catch (e) { return null; }
  if ($("l_auto").checked) pal = nucleo.marcarDestaques(pal);
  const a = c.ini - c.entrada, A = c.ajuste;
  // palavra que começou embaixo do selo entra quando ele sai, igual no render
  pal = pal.map((p) => (p.t < a && p.f > a && (p.t + p.f) / 2 >= a ? { ...p, t: +a.toFixed(3) } : p)).filter((p) => p.t >= a - 0.06 && p.t < a + c.entrada + c.fim - c.ini);   // o que o selo mostra não estava na legenda
  return { raiz: m[1] + "-" + m[2], estilo, perso: Object.assign({}, persoDe(estilo), dest ? { escala: 1.12 } : {}), ajusteEstilo: dest ? { posY: 0.5 } : null, rotulo: dest ? "destaque" : null,
    escurecer: estilo === "editorial", leve: estilo === "editorial" ? "completo" : A && A.escala > 120 ? "faixa23" : A && Math.abs(A.y - 0.5) > 0.001 ? "faixa" : "completo",
    fps: lf_fps > 31 ? lf_fps / 2 : lf_fps, trechos: [{ ini: a, dur: c.entrada + c.fim - c.ini }], palavras: pal };
}
let lf_fps = 30;
async function lerFrases({ quieto } = {}) {
  const info = await jsxJson("mp_info()"), r = await jsxJson("mp_legendas()"); lf_fps = info.fps || 30;
  if (!r.clipes.length) { lf = null; desenhaFrases(); throw new Error("Não achei legenda animada do painel em \"" + info.nome + "\". Gere a legenda primeiro."); }
  const folhas = nucleo.lerTimeline(r.clipes, { antiga: legendaAntiga }), abertaEm = lf && lf.aberta ? lf.aberta.ini : null;
  lf = { seqId: info.id, nome: info.nome, assina: JSON.stringify(r.clipes), frases: nucleo.frasesDaTela(folhas).map((f) => ({ ...f, novas: f.palavras.map((p) => ({ ...p })), sons: {} })), aberta: null };
  if (!lf.frases.length) throw new Error("A legenda está na timeline, mas não achei o texto dela (a pasta MeuPainel-legendas foi movida?).");
  lf.grupos = nucleo.agrupaFrases(lf.frases);
  // palavra repetida no corte (aparece no fim de uma camada e de novo no começo da outra): já deixa pronta pra refazer sem a repetição
  const rep = lf.grupos.filter((g) => nucleo.repeteNoCorte(g.partes));
  for (const g of rep) gTroca(g, lfTexto(nucleo.palavrasDoGrupo(g.partes).map((x) => x.p)));
  if (rep.length) log("🔁 " + rep.length + " frase(s) com palavra repetida entre dois estilos de legenda (" + rep.slice(0, 4).map((g) => fmt(g.ini)).join(", ") + (rep.length > 4 ? "…" : "") + "). Já deixei corrigidas: confira e clique em Refazer.", "aviso");
  if (abertaEm != null) lf.aberta = lf.grupos.find((f) => Math.abs(f.ini - abertaEm) < 0.3) || null;
  desenhaFrases(); $("caixaFrases").open = true;
  if (!quieto) log(lf.frases.length + " frases da legenda de \"" + info.nome + "\". Clique numa pra corrigir.", "ok");
}
const lfBusca = () => nucleo.normalizar($("lf_busca").value).trim();
function lfTroca(f, texto) { f.novas = nucleo.retempoTexto(f.palavras, texto); for (const k of Object.keys(f.sons)) if (!f.novas.some((p) => p.chave && p.t === +k)) delete f.sons[k]; }
function gTroca(g, texto) { const o = nucleo.retempoGrupo(g.partes, texto); g.partes.forEach((f, i) => { f.novas = o[i]; for (const k of Object.keys(f.sons)) if (!f.novas.some((p) => p.chave && p.t === +k)) delete f.sons[k]; }); }
function lfRodape() {
  const n = lf && lf.grupos ? lf.grupos.filter(gMudou).length : 0, b = $("bLfAplicar"); b.style.display = n ? "" : "none";
  $("lf_aplTxt").textContent = "✅ Refazer só " + (n === 1 ? "esta frase" : "estas " + n + " frases");
  const q = lfBusca(); $("lf_trocaLinha").style.display = lf && q ? "flex" : "none";
}
function desenhaFrases() {
  const box = $("lf_lista"); box.innerHTML = "";
  const el = (tag, cls, txt, dica) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (dica) e.title = dica; return e; };
  if (!lf) { box.appendChild(el("span", "fraco", "Com a legenda já na timeline, clique em \"Ler as frases\".")); lfRodape(); return; }
  const q = lfBusca(), lista = lf.grupos.filter((f) => !q || f === lf.aberta || nucleo.normalizar(lfTexto(gNovas(f))).includes(q));
  if (!lista.length) box.appendChild(el("span", "fraco", "Nenhuma frase com isso."));
  for (const f of lista) {
    const aberta = f === lf.aberta, d = el("div", "lfFrase" + (aberta ? " aberta" : "") + (gMudou(f) ? " mudou" : ""));
    const cab = el("div", "lfCab", null, "Clique pra corrigir (a agulha vai até a frase)"); cab.appendChild(el("b", "", fmt(f.ini)));
    const tx = el("span", "", gNovas(f).length ? lfTexto(gNovas(f)) : "(sem legenda aqui)"); cab.appendChild(tx);
    if (f.partes.length > 1) cab.appendChild(el("small", "fraco", " · " + f.partes.length + " estilos", "Esta frase passa por " + [...new Set(f.partes.map((pt) => pt.folha.camada.estilo))].join(" e ") + ": a correção vale para todos"));
    cab.addEventListener("click", () => { lf.aberta = aberta ? null : f; if (!aberta) jsx("mp_irPara(" + f.ini + ")"); desenhaFrases(); });
    d.appendChild(cab); box.appendChild(d); if (!aberta) continue;
    const corpo = el("div", "lfCorpo"), esq = el("div", "lfEsq"), t = el("textarea", "", null, "Corrija à vontade. Apague tudo pra tirar a legenda deste trecho."); t.value = lfTexto(gNovas(f)); t.rows = 2;
    const chips = el("div", "lfChips"), tela = el("div", "lfTela"); let espera = 0;
    const previa = () => {
      const todas = f.partes.flatMap((pt) => pt.novas.map((p) => ({ ...p, t: p.t + pt.folha.delta, f: p.f + pt.folha.delta })));
      tela.innerHTML = ""; if (!todas.length) return;
      const pt = f.partes.slice().sort((a, b) => b.novas.length - a.novas.length)[0], c = pt.folha.camada, z = todas[0].t - 0.3, fr = document.createElement("iframe"); fr.setAttribute("sandbox", "allow-scripts");
      fr.srcdoc = nucleo.htmlPrevia(c.estilo, c.perso || {}, todas.map((p) => ({ ...p, t: p.t - z, f: p.f - z }))); fr.addEventListener("load", () => { try { fr.contentWindow.postMessage({ toca: true }, "*"); } catch (e) {} }); tela.appendChild(fr);
    };
    const refaz = (chipsTb) => { if (chipsTb) poeChips(); tx.textContent = gNovas(f).length ? lfTexto(gNovas(f)) : "(sem legenda aqui)"; d.classList.toggle("mudou", gMudou(f)); volta.style.display = gMudou(f) ? "" : "none"; lfRodape(); clearTimeout(espera); espera = setTimeout(previa, 500); };
    const poeChips = () => {
      chips.innerHTML = "";
      nucleo.palavrasDoGrupo(f.partes, "novas").forEach(({ p, copias }) => {
        const pt = f.partes.find((x) => x.novas.includes(p)), som = pt.sons[p.t]; b = el("button", "lfPal" + (p.chave ? " on" : ""), (p.chave ? "★ " : "") + p.txt + (som ? " 🔊" : ""), p.chave ? "Clique pra tirar o destaque" : "Clique pra destacar esta palavra");
        b.addEventListener("click", () => { const on = !p.chave; for (const c of copias) { c.chave = on; c.mexida = true; } const s = $("lf_som").value; if (on && s) pt.sons[p.t] = s; else delete pt.sons[p.t]; refaz(true); }); chips.appendChild(b);
      });
    };
    const volta = el("button", "mini", "↩️ Desfazer nesta frase"); volta.style.display = gMudou(f) ? "" : "none";
    volta.addEventListener("click", () => { for (const pt of f.partes) { pt.novas = pt.palavras.map((p) => ({ ...p })); pt.sons = {}; } desenhaFrases(); lfRodape(); });
    t.addEventListener("input", () => { gTroca(f, t.value); refaz(true); });
    poeChips(); esq.appendChild(t); esq.appendChild(chips); esq.appendChild(volta); corpo.appendChild(esq); corpo.appendChild(tela); d.appendChild(corpo); previa();
  }
  lfRodape();
}
// troca em todas as frases (nome que o whisper errou o vídeo inteiro). Compara sem acento nem maiúscula e mantém a pontuação
function trocaEmTodas(de, para) {
  const alvo = nucleo.normalizar(de).split(/\s+/).filter(Boolean), lp = (s) => nucleo.normalizar(s).replace(/ /g, ""); let n = 0; if (!alvo.length) return 0;
  for (const f of lf.frases) {
    const ws = f.novas.map((p) => p.txt), out = []; let mexeu = false;
    for (let i = 0; i < ws.length; i++) {
      if (alvo.every((a, k) => ws[i + k] != null && lp(ws[i + k]) === a)) { const pont = (ws[i + alvo.length - 1].match(/[.,!?:;…"”')]+$/) || [""])[0]; if (para.trim()) out.push(...(para.trim() + pont).split(/\s+/)); i += alvo.length - 1; n++; mexeu = true; } else out.push(ws[i]);
    }
    if (mexeu) { const antes = new Map(f.novas.filter((p) => p.mexida).map((p) => [p.t, p])); lfTroca(f, out.join(" ")); for (const p of f.novas) if (antes.has(p.t)) { p.chave = antes.get(p.t).chave; p.mexida = true; } }
  }
  return n;
}
async function aplicaFrases() {
  const mud = lfMudadas(), c = cfg(); if (!mud.length) throw new Error("Nenhuma frase mudou.");
  const info = await jsxJson("mp_info()"), r = await jsxJson("mp_legendas()");
  if (info.id !== lf.seqId) throw new Error("Estas frases são de \"" + lf.nome + "\". Abra essa sequência, ou clique em Ler as frases de novo.");
  if (JSON.stringify(r.clipes) !== lf.assina) throw new Error("A legenda mudou na timeline depois que eu li as frases. Clique em Ler as frases e refaça a correção.");
  if (!fs.existsSync(c.hyperframes)) throw new Error("Não achei o HyperFrames em: " + c.hyperframes);
  const t0 = Date.now(); let segundos = 0, pedacos = 0;
  for (const folha of new Set(mud.map((f) => f.folha))) {
    const minhas = mud.filter((f) => f.folha === folha), limpa = ({ mexida, ...p }) => p, de = new Map(); for (const f of minhas) f.palavras.forEach((p, i) => de.set(p, i ? [] : f.novas.map(limpa)));
    const novas = folha.palavras.flatMap((p) => de.get(p) || [p]), janelas = nucleo.janelasMudadas(folha.palavras, novas, folha.camada, folha.faixas);
    if (!janelas.length) continue;
    const K = folha.camada; let linha = null; segundos += janelas.reduce((s, j) => s + j.dur, 0);
    const pecas = await nucleo.renderizarLegenda({ palavras: novas, estilo: K.estilo, perso: K.perso, leve: K.leve, escurecer: K.escurecer, ajusteEstilo: K.ajusteEstilo, rotulo: K.rotulo, largura: info.largura, altura: info.altura, fps: info.fps, dur: info.duracao, pasta: folha.pasta, cfg: c, log, janelas, base: folha.trechos, raiz: K.raiz,
      progresso: (txt, nova) => { if (nova || !linha) { linha = log(txt); if (nova) linha = null; } else linha.textContent = txt; } });
    const lista = pecas.map((p) => ({ arquivo: p.arquivo, t: +(p.t + folha.delta).toFixed(4), ajuste: folha.ajuste || p.ajuste }));
    const x = await jsxJson("mp_colocarVideos(" + str(JSON.stringify(lista)) + ", " + folha.tr + ", \"Legendas\", true)"); pedacos += x.colocados; for (const e of x.erros || []) log("  " + e, "aviso");
  }
  guardaCorrecao(mud, info, await jsxJson("mp_clipes()"));
  const sons = mud.flatMap((f) => Object.entries(f.sons).map(([t, s]) => ({ arquivo: path.join(c.pastaSfx, LF_SONS[s]), t: +(+t + f.folha.delta).toFixed(3) }))).filter((s) => fs.existsSync(s.arquivo));
  if (sons.length) { const rs = await jsxJson("mp_inserir(" + str(JSON.stringify(await prepLista(sons, c))) + ", " + c.trilha + ", \"SFX\", true)"); log("🔊 " + rs.inseridos + " som(ns) no destaque" + (rs.pulados ? "; " + rs.pulados + " sem espaço nas trilhas" : "") + ".", "ok"); }
  log("✅ " + mud.length + " frase(s) refeita(s) em " + Math.round((Date.now() - t0) / 1000) + " s: só " + segundos.toFixed(1) + " s de legenda renderizados, " + pedacos + " pedaço(s) trocado(s).", "ok");
  for (const f of mud) jsx("mp_irPara(" + f.ini + ")");
  await lerFrases({ quieto: true });
}
// a correção vale pra tudo: o texto guardado da legenda e a transcrição (usada pelo b-roll, pelos SFX e por uma legenda nova)
function guardaCorrecao(mud, info, { clipes }) {
  const bruta = (p, x) => ({ palavra: nucleo.normalizar(p.txt).replace(/ /g, ""), bruto: p.txt, t: p.t, f: p.f, chave: !!(p.mexida && p.chave), v: x.v }), limpa = ({ mexida, ...p }) => p;
  const alvos = mud.map((f) => [path.join(f.folha.pasta, "palavras.json"), f, limpa]); const tr = arqTransc(info, clipes); for (const f of mud) alvos.push([tr, f, bruta]);
  for (const [arq, f, faz] of alvos) try {
    if (!fs.existsSync(arq)) continue;
    const censurada = faz === bruta && f.novas.some((p) => p.censura); if (censurada) continue;   // a transcrição guarda o palavrão inteiro; não troca pelo censurado
    const n = nucleo.trocaNaLista(JSON.parse(fs.readFileSync(arq, "utf8")), f.palavras, f.novas, faz); if (!n || !n.length) continue;
    // legenda antiga: guarda o texto de como ela foi feita, pra outra cópia da sequência não ler a correção como se já estivesse na tela
    if (faz === limpa && !fs.existsSync(path.join(f.folha.pasta, "palavras-original.json")) && f.folha.antiga) fs.copyFileSync(arq, path.join(f.folha.pasta, "palavras-original.json"));
    if (faz === limpa) salvaArquivos(f.folha.pasta, n); else fs.writeFileSync(arq, JSON.stringify(n));
  } catch (e) { log("  Não consegui guardar a correção em " + path.basename(arq) + ": " + e.message, "aviso"); }
  // o editor de texto inteiro mostra a versão corrigida na hora (se for a mesma legenda); senão fecha, pra não ficar com a antiga
  if (ed && !ed.previa) {
    const p = path.join(ed.pasta || "", "palavras.json");
    if (mud.some((f) => path.resolve(f.folha.pasta) === path.resolve(ed.pasta || "")) && fs.existsSync(p)) { try { ed.palavras = JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { ed = null; } } else ed = null;
    desenhaEditor();
  }
}
$("bLfLer").addEventListener("click", () => tarefa("Ler as frases da legenda", lerFrases));
$("bLfAplicar").addEventListener("click", () => tarefa("Refazer só as frases mudadas", aplicaFrases));
$("lf_busca").addEventListener("input", () => { if (lf) { lf.aberta = null; desenhaFrases(); } });
$("lf_busca").addEventListener("keydown", (e) => { if (e.key === "Enter" && !lf) tarefa("Ler as frases da legenda", lerFrases); });
$("bLfTodas").addEventListener("click", () => { if (!lf) return; const n = trocaEmTodas($("lf_busca").value, $("lf_por").value); log(n ? n + " troca(s) prontas. Confira e clique em Refazer." : "Não achei essas palavras exatas na legenda.", n ? "ok" : "aviso"); $("lf_busca").value = n ? $("lf_por").value : $("lf_busca").value; $("lf_por").value = ""; desenhaFrases(); });
desenhaFrases();
