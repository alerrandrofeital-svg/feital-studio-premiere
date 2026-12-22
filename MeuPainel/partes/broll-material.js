// partes/broll-material.js — 📁 material deste bloco: arquivos soltos e pastas feitos pra este vídeo, que têm preferência na escolha
const MAT_CHAVE = "meupainel_material", MAT_OPC = "meupainel_matopc";
let matFontes = [], matProj = null, matStatus = "", matFora = [], matSoGaleria = false;   // matFontes = arquivos e pastas, misturados
const matOpc = { outros: true, repete: false }; try { Object.assign(matOpc, JSON.parse(localStorage.getItem(MAT_OPC) || "{}")); } catch (e) {}
const lerMat = () => { try { return JSON.parse(localStorage.getItem(MAT_CHAVE) || "{}"); } catch (e) { return {}; } };
const listaMat = (v) => (Array.isArray(v) ? v : v ? [v] : []);   // antes era uma pasta só, guardada como texto
const ehPasta = (p) => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } };
// o material é guardado por projeto do Premiere: vale pra todos os criativos dele
async function atualizaMaterial() {
  let p = null; try { p = (await jsxJson("mp_info()")).projeto || ""; } catch (e) { return; }
  if (p === matProj) return;
  matProj = p; matFontes = listaMat(lerMat()[p]); matStatus = ""; matFora = []; desenhaMaterial();
}
function guardaMat(fontes) { const m = lerMat(); if (fontes.length) m[matProj || ""] = fontes; else delete m[matProj || ""]; try { localStorage.setItem(MAT_CHAVE, JSON.stringify(m)); } catch (e) {} matFontes = fontes; matStatus = ""; matFora = []; desenhaMaterial(); }
function desenhaMaterial() {
  const cria = (tag, cls, txt, dica) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; if (dica) e.title = dica; return e; };
  const bot = (cls, txt, dica, fn) => { const b = cria("button", cls, txt, dica); b.addEventListener("click", fn); return b; };
  for (const box of document.querySelectorAll(".matBox")) {
    const velha = box.querySelector(".matLista"), topo = velha ? velha.scrollTop : 0; box.innerHTML = "";
    box.appendChild(cria("b", "", "📁 Material deste bloco"));
    const l = cria("div", "matLinha"); l.style.marginTop = "5px";
    l.appendChild(bot("mini", "➕ Vídeos e fotos", "Escolha um ou vários arquivos (Ctrl ou Shift marca mais de um). Eles se somam aos que já estão aqui.", poeArquivos));
    l.appendChild(bot("mini", "➕ Pasta inteira", "Usa tudo que estiver dentro da pasta", poePasta));
    if (matFontes.length) l.appendChild(bot("mini matX", "🗑", "Esvaziar a lista (não apaga nenhum arquivo)", () => guardaMat([])));
    box.appendChild(l);
    if (matFontes.length) {
      const li = cria("div", "matLista");
      for (const f of matFontes) {
        const tem = fs.existsSync(f), d = cria("div", tem ? "" : "falta", "", tem ? f : "Não está mais lá: " + f);
        d.appendChild(cria("span", "", (ehPasta(f) ? "📁 " : "🎞 ") + (path.basename(f) || f)));
        d.appendChild(bot("mini", "✕", "Tirar da lista (não apaga o arquivo)", () => guardaMat(matFontes.filter((x) => x !== f)))); li.appendChild(d);
      }
      box.appendChild(li); li.scrollTop = topo;
    }
    box.appendChild(cria("small", "desc", matStatus || (matFontes.length ? "Estes arquivos têm preferência: cada um vai pra frase que combina. Pode arrastar mais pra cá." : "Opcional: arraste vídeos, fotos ou uma pasta pra cá, ou use os botões. Sem material, a busca usa só a sua biblioteca.")));
    if (matFora.length) box.appendChild(cria("small", "desc", "Sem frase que combine: " + matFora.join(", ") + ". Dá pra pôr à mão no \"➕ mais\" de qualquer trecho."));
    for (const [k, txt, dica] of [["outros", "♻️ usar o mesmo material em todos os criativos do bloco", "Ligado: o arquivo pode aparecer em vários criativos, uma vez em cada. Desligado: o que já está em outro criativo do projeto fica de fora."],
      ["repete", "♻️ repetir no mesmo vídeo quando combinar muito", "O arquivo volta no mesmo criativo só com nota bem alta e pelo menos " + nucleo.LONGE + " s longe da outra vez."]]) {
      const c = cria("label", "check", "", dica), i = cria("input"); i.type = "checkbox"; i.checked = matOpc[k];
      i.addEventListener("change", () => { matOpc[k] = i.checked; try { localStorage.setItem(MAT_OPC, JSON.stringify(matOpc)); } catch (e) {} desenhaMaterial(); });
      c.appendChild(i); c.appendChild(document.createTextNode(" " + txt)); box.appendChild(c);
    }
    if (auto.length && (matFontes.length || auto.some((t) => t.escolha && t.escolha.material))) box.appendChild(bot("matRefaz", "🔄 Encaixar de novo com o material de agora", "Pôs ou tirou arquivos? A IA casa tudo de novo. O que você trocou à mão fica como está. Pode repetir quantas vezes quiser.", () => tarefa("Encaixar o material de novo", encaixaDeNovo)));
  }
}
// arrastar do Explorer pra área: vídeos, fotos ou pastas inteiras
const MAT_EXT = /\.(mp4|mov|m4v|mkv|webm|avi|mxf|jpe?g|png|webp|gif|bmp|tiff?|heic)$/i;
function caminhosSoltos(dt) {
  const out = [];
  for (const f of dt.files || []) if (f.path) out.push(f.path);
  if (!out.length) for (const u of (dt.getData("text/uri-list") || "").split(/\r?\n/)) if (/^file:/i.test(u)) { try { out.push(decodeURIComponent(u.replace(/^file:\/+/i, "")).replace(/\//g, "\\")); } catch (e) {} }
  return out.filter((p) => fs.existsSync(p) && (ehPasta(p) || MAT_EXT.test(p)));
}
for (const box of document.querySelectorAll(".matBox")) {
  box.addEventListener("dragover", (e) => { e.preventDefault(); box.classList.add("arrasta"); });
  box.addEventListener("dragleave", () => box.classList.remove("arrasta"));
  box.addEventListener("drop", (e) => { e.preventDefault(); box.classList.remove("arrasta"); const l = caminhosSoltos(e.dataTransfer); if (l.length) { if (livreMat()) somaMat(l); } else log("Solte vídeos, fotos ou uma pasta aqui.", "aviso"); });
}
function somaMat(novos) {
  if (!novos.length) return;
  return tarefa("Ler o material do bloco", async () => {
    await atualizaMaterial(); const lista = matFontes.slice(), chave = (x) => norm(path.resolve(x));
    for (const n of novos) if (!lista.some((x) => chave(x) === chave(n))) lista.push(path.resolve(n));
    const n = lista.length - matFontes.length; if (!n) { log("Já estavam todos na lista."); return; }
    guardaMat(lista); await leMaterial([]);
    if (auto.length) log("Entrou mais " + n + " na lista. Clique em \"🔄 Encaixar de novo\" pra IA usar.", "ok");
  });
}
const livreMat = () => { if (ocupado) log("Espere a tarefa atual terminar.", "aviso"); return !ocupado; };
async function poeArquivos() { if (livreMat()) somaMat(await escolheArquivos("Vídeos e fotos deste bloco (Ctrl ou Shift marca vários)", path.join(require("os").homedir(), "Downloads"))); }
async function poePasta() {
  if (!livreMat()) return;
  const usadas = [...new Set([].concat(...Object.values(lerMat()).map(listaMat)).filter(ehPasta))].slice(-5);   // pastas já usadas: ficam fixadas na lateral da janela
  const p = await escolhePasta("Pasta do material deste bloco: entre nela e clique em Usar esta pasta", "", { ver: true, lugares: usadas }); if (p) somaMat([p]);
}
const contaMat = (it) => { const v = it.filter((i) => i.tipo === "video").length, f = it.length - v; return [v && v + " vídeo(s)", f && f + " foto(s)"].filter(Boolean).join(" e ") || "nenhum vídeo ou foto"; };
// lê os arquivos (só o que é novo), descreve cada arquivo e, se houver trechos, dá a nota de cada arquivo pra cada frase
async function leMaterial(buscas) {
  const c = cfg(), fontes = matFontes.filter((f) => fs.existsSync(f)), sumiu = matFontes.filter((f) => !fontes.includes(f));
  if (sumiu.length) log("📁 Não está mais no lugar: " + sumiu.map((f) => path.basename(f) || f).join(", ") + ". Segui sem.", "aviso");
  const r = fontes.length ? await pedir({ cmd: "material", fontes, buscas }) : { itens: [], ruins: [], notas: [] };
  for (const i of r.itens) i.semTextoOk = true;   // foi você que escolheu: não passa pelos filtros de texto, produto e pessoas
  if (r.ruins.length) log("  Não consegui abrir: " + r.ruins.join(", "), "aviso");
  matStatus = contaMat(r.itens) + " na lista."; matFora = [];
  let descs = r.itens.map(() => "");
  if (r.itens.length) try {
    descs = await nucleo.descreveMaterial(r.itens, { cache: path.join(c.indice, "dados", "material", "descricoes.json") }, (k, n) => { if (k === 1 || k % 5 === 0 || k === n) log("  👁 descrevendo o material: " + k + "/" + n, "fraco"); });
  } catch (e) { log("  Não consegui descrever o material com a IA de visão (" + String(e.message || e).slice(0, 100) + "); uso o nome dos arquivos.", "aviso"); }
  desenhaMaterial();
  log("📁 Material do bloco: " + contaMat(r.itens) + ".", "ok");
  return { itens: r.itens, notas: r.notas, descs };
}
// casa o material com os trechos. preso[k] = trecho que você escolheu à mão (não muda, mas conta como uso). Cada trecho ganha tr.mat (o que combina, do melhor pro pior) e tr.par (o arquivo que entra ali)
async function casaMaterialDoBloco(trechos, buscas, { podeNoComeco, preso = [] } = {}) {
  await atualizaMaterial();
  for (const t of trechos) { t.mat = []; t.par = null; t.matTodos = []; }
  if (!matFontes.length) return 0;
  const M = await leMaterial(trechos.map((t, i) => ({ q: buscas[i] || "", fala: t.texto }))); if (!M.itens.length) return 0;
  const texto = M.itens.map((i, j) => { const n = nucleo.nomeLimpo(i.caminho); return n && M.descs[j] ? "\"" + n + "\": " + M.descs[j] : n || M.descs[j]; });
  const com = texto.map((t, j) => (t ? j : -1)).filter((j) => j >= 0), zero = () => trechos.map(() => new Array(M.itens.length).fill(0)), mat = zero(), fra = zero();
  if (com.length) try {
    const t0 = Date.now(); log("📁 Qwen casando o material com as frases…");
    const q = await nucleo.notasDoQwen(trechos.map((t) => t.texto), com.map((j) => texto[j]), { pulaFrase: (k) => !!trechos[k].sobreAvatar }, (k, n) => { if (k % 30 === 0) log("  " + k + "/" + n, "fraco"); });
    q.mat.forEach((l, k) => l.forEach((v, x) => { mat[k][com[x]] = v; })); q.fra.forEach((l, k) => l.forEach((v, x) => { fra[k][com[x]] = v; }));
    log("  feito em " + Math.round((Date.now() - t0) / 1000) + " s", "fraco");
  } catch (e) { log("  Qwen indisponível (" + String(e.message || e).slice(0, 100) + "): casei só pela imagem, que erra mais. Confira.", "aviso"); }
  // o nome do arquivo contra a frase (rápido: vetor de texto do servidor de busca)
  let nome = [];
  try {
    const nomes = M.itens.map((i) => nucleo.nomeLimpo(i.caminho)), com = nomes.map((n, j) => (n ? j : -1)).filter((j) => j >= 0);
    if (com.length) {
      const vn = (await pedir({ cmd: "frases", textos: com.map((j) => nomes[j]) })).vet, vf = (await pedir({ cmd: "frases", textos: trechos.map((t) => t.texto) })).vet, todos = M.itens.map(() => null);
      com.forEach((j, x) => { todos[j] = vn[x]; }); nome = nucleo.notaDoNome(todos, vf);
    }
  } catch (e) { log("  Não consegui comparar o nome dos arquivos com as frases (" + String(e.message || e).slice(0, 80) + ").", "aviso"); }
  const N = nucleo.juntaNotas(M.notas, mat, fra, nome);
  // guarda as notas da última vez (pra entender um encaixe estranho sem rodar a IA de novo)
  try { fs.writeFileSync(path.join(cfg().indice, "dados", "material", "ultimo-encaixe.json"), JSON.stringify({ quando: new Date().toISOString(), frases: trechos.map((t, k) => ({ ini: t.ini, texto: t.texto, q: buscas[k] || "", av: !!t.sobreAvatar })), nome, itens: M.itens.map((i, j) => ({ arq: path.basename(i.caminho), tipo: i.tipo, dur: i.duracao, desc: texto[j] })), img: M.notas, mat, fra, total: N })); } catch (e) {}
  const tema = nucleo.temaCorpo(trechos.map((t) => t.texto));
  const cabe = (k, j) => (M.itens[j].tipo === "imagem" || M.itens[j].duracao >= trechos[k].dur + 0.2) && !nucleo.foraDoTema(texto[j] || M.itens[j].caminho, trechos[k].texto, tema);
  // vários criativos na mesma sequência (com espaço vazio entre eles): cada um conta como um vídeo
  let bl = []; try { bl = nucleo.blocosDeClipes((await jsxJson("mp_clipes()")).clipes); } catch (e) {}
  const criativo = trechos.map((t) => bl.findIndex((b) => t.ini >= b.ini - 0.05 && t.ini < b.fim + 0.05));
  const fixos = []; trechos.forEach((t, k) => { const j = preso[k] && t.marcado && t.escolha ? M.itens.findIndex((i) => norm(i.caminho) === norm(t.escolha.caminho)) : -1; if (j >= 0) fixos.push({ k, j }); });
  // o material foi escolhido pra este vídeo: quem ficou de fora ganha a frase livre em que combina razoavelmente (no lugar da biblioteca)
  const pares = nucleo.casaMaterial(N, { fixos, grupo: (k) => criativo[k], outros: matOpc.outros, garante: nucleo.CORTE_TALVEZ,
    repete: matOpc.repete ? { corte: nucleo.CORTE_REPETE, longe: (a, b) => Math.abs(trechos[a].ini - trechos[b].ini) >= nucleo.LONGE } : null,
    pode: (k, j) => !preso[k] && cabe(k, j) && (!trechos[k].sobreAvatar || (N[k][j] >= nucleo.CORTE_AVATAR && (M.notas[k] || [])[j] >= 4 && mat[k][j] >= 8)) && (matOpc.outros || !jaNoBloco(M.itens[j].caminho)) && (podeNoComeco || trechos[k].ini >= 1.5) });
  const dono = new Map(), vezes = pares.length + fixos.length; for (const p of [...fixos, ...pares]) dono.set(p.j, (dono.get(p.j) || new Set()).add(p.k));
  trechos.forEach((t, k) => {
    const ord = M.itens.map((it, j) => ({ it, j, n: N[k][j] })).filter((x) => cabe(k, x.j)).sort((a, b) => b.n - a.n);
    t.matTodos = ord.map((x) => x.it);
    t.mat = ord.filter((x) => x.n >= nucleo.CORTE_TALVEZ && (!dono.has(x.j) || dono.get(x.j).has(k))).slice(0, 3).map((x) => x.it);
  });
  for (const p of pares) { const t = trechos[p.k], it = M.itens[p.j]; t.par = it.caminho; t.mat = [it, ...t.mat.filter((x) => x !== it)].slice(0, 3); }
  const fora = M.itens.filter((_, j) => !dono.has(j)); matFora = fora.map((i) => path.basename(i.caminho));
  matStatus = contaMat(M.itens) + " · " + dono.size + " entraram" + (vezes > dono.size ? ", em " + vezes + " trechos" : ""); desenhaMaterial();
  log("📁 " + dono.size + " de " + M.itens.length + " arquivos do bloco acharam uma frase" + (vezes > dono.size ? " (" + vezes + " trechos, com repetição)" : "") + (fora.length ? "; os outros ficaram de sugestão (" + matFora.slice(0, 6).join(", ") + (fora.length > 6 ? "…" : "") + ")" : "") + ".", "ok");
  return pares.length;
}
// 📁 frases faladas pelo avatar (cor dele na A1): o material do bloco pode entrar por cima, se combinar muito
async function trechosNoAvatar() {
  try {
    const rc = await clipesDaCor(parseInt($("v_cor").value, 10), "a", 0);
    if (!rc.clipes.length || rc.clipes.length >= rc.todos.length) return [];
    const { palavras } = await falaDaSequencia(cfg());
    const base = nucleo.trechosBroll(palavras, TAMANHOS[$("r_tam").value] || TAMANHOS.medio);
    return nucleo.limitarTrechos(base, rc.clipes.map((c) => [c.inicio, c.fim]), 1.2).map((t) => ({ ...t, sobreAvatar: true }));
  } catch (e) { return []; }
}
const logSobreAvatar = (l) => { if (l.length) log("📁 " + l.length + " arquivo(s) do bloco entraram por cima do avatar, onde a frase combina muito (" + l.map((t) => Math.round(t.ini) + "s").join(", ") + "). O resto do avatar fica como está.", "ok"); };
function seloMat(q, r) { if (!r.material) return; const a = document.createElement("span"); a.className = "selo mat"; a.textContent = "📁 bloco"; q.appendChild(a); }
const durTxt = (op) => (op.tipo === "imagem" ? "foto" : Math.round(op.duracao || 0) + "s");
window.addEventListener("focus", () => { atualizaMaterial(); });
setTimeout(() => { desenhaMaterial(); atualizaMaterial(); }, 800);
