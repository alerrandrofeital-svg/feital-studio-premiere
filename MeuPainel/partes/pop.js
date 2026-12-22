// partes/pop.js — ✨ Animações do Feital Pop: a fala sugere cartões com ícone e a seta do CTA; você confere;
// o Feital Pop (localhost:3950) renderiza cada uma e o painel põe na timeline (MOV no topo + sons na trilha de SFX).
const POP_URL = { host: "127.0.0.1", port: 3950 };
// instalado pelo Setup: o Feital Pop vem dentro do painel (bin/feital-pop) e os arquivos saem em Documentos\Feital Studio
const POP_JUNTO = DIR ? path.join(DIR, "bin", "feital-pop") : "";
const POP_INSTALADO = !!(POP_JUNTO && fs.existsSync(path.join(POP_JUNTO, "server.mjs")));
const POP_DIR = POP_INSTALADO ? POP_JUNTO : path.join(require("os").homedir(), "Documents", "Editor de Video", "projetos", "ferramentas", "feital-pop");
const POP_SAIDA = POP_INSTALADO ? path.join(require("os").homedir(), "Documents", "Feital Studio", "animacoes") : path.join(require("os").homedir(), "Documents", "Editor de Video", "saida", "animacoes");
let popContrato = null;   // o que o Feital Pop disse que tem (/api/contrato), já conferido
let pop = null;   // { itens:[...sugestão + marcada], info }
let popCaixa = $("pop_lista");   // onde a lista aparece: na ferramenta ou na pausa do Montar

function popPedido(metodo, rota, corpo) {
  return new Promise((ok, erro) => {
    const dados = corpo ? Buffer.from(JSON.stringify(corpo)) : null;
    const req = require("http").request({ ...POP_URL, path: rota, method: metodo, headers: dados ? { "Content-Type": "application/json", "Content-Length": dados.length } : {} }, (res) => {
      let s = ""; res.setEncoding("utf8"); res.on("data", (c) => (s += c));
      res.on("end", () => { let j = {}; try { j = JSON.parse(s || "{}"); } catch (e) {} if (res.statusCode >= 400) erro(new Error(j.erro || "Feital Pop respondeu " + res.statusCode)); else ok(j); });
    });
    req.on("error", erro); req.setTimeout(15000, () => req.destroy(new Error("O Feital Pop não respondeu.")));
    if (dados) req.write(dados); req.end();
  });
}
// liga o servidor do Feital Pop escondido, se ainda não estiver no ar (o mesmo que o atalho faz), e confere o contrato
async function popNoAr() {
  try { const r = await popPedido("GET", "/api/ok"); if (r.app === "feital-pop") return r; } catch (e) {}
  if (!fs.existsSync(path.join(POP_DIR, "server.mjs"))) throw new Error("Não achei o Feital Pop em " + POP_DIR + ".");
  log("Ligando o Feital Pop…");
  const c = cfg(), env = { ...process.env, FEITAL_POP_SAIDA: POP_SAIDA };
  if (POP_INSTALADO && c.hyperframes) env.HYPERFRAMES_CLI = c.hyperframes;
  require("child_process").spawn(POP_INSTALADO && c.node ? c.node : "node", ["server.mjs"], { cwd: POP_DIR, env, detached: true, stdio: "ignore", windowsHide: true }).unref();
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 250)); try { const r = await popPedido("GET", "/api/ok"); if (r.app === "feital-pop") return r; } catch (e) {} }
  throw new Error("O Feital Pop não abriu. Abra pelo atalho do Desktop e tente de novo.");
}
const POP_ASS = "meupainel_pop_assinatura";
// confere o que o painel manda contra o que o Pop aceita. Pop mudou (assinatura nova) = confere de novo e conta no log.
async function popLigado({ forcar = false } = {}) {
  const ok = await popNoAr();
  if (popContrato && !forcar && popContrato.assinatura === ok.assinatura) return popContrato;
  if (!ok.assinatura) throw new Error("Este Feital Pop é antigo (não diz o que tem). Atualize o Feital Pop junto com o painel.");
  const c = await popPedido("GET", "/api/contrato"), r = nucleo.conferirContratoPop(c, { icones: [...new Set(nucleo.TEMAS_POP.map((t) => t[0]))] });
  let antes = null; try { antes = localStorage.getItem(POP_ASS); } catch (e) {}
  if (antes && antes !== c.assinatura) log("🔄 O Feital Pop mudou (versão " + c.versao + "). Conferi os presets que o painel usa: " + (r.ok ? "tudo compatível ✅" : r.erros.length + " problema(s)") + ".", r.ok ? "ok" : "aviso");
  for (const a of r.avisos) log("  ⚠️ " + a, "aviso");
  if (!r.ok) { popContrato = null; throw new Error("O Feital Pop " + c.versao + " não combina com este painel:\n  • " + r.erros.join("\n  • ") + "\nAtualize os dois juntos (ou me chame para ajustar o painel)."); }
  try { localStorage.setItem(POP_ASS, c.assinatura); } catch (e) {}
  popContrato = { ...c, conferido: r };
  return popContrato;
}
const popFormato = (w, h) => ({ "1080x1440": "3:4", "1080x1920": "9:16", "1920x1080": "16:9", "1080x1080": "1:1" }[w + "x" + h] || (Math.abs(w / h - 0.75) < 0.02 ? "3:4" : Math.abs(w / h - 0.5625) < 0.02 ? "9:16" : Math.abs(w / h - 1.7778) < 0.02 ? "16:9" : Math.abs(w / h - 1) < 0.02 ? "1:1" : ""));
const fmtPop = (x) => Math.floor(x / 60) + ":" + (x % 60).toFixed(1).padStart(4, "0");

function desenhaPop(box) {
  box = box || popCaixa; box.innerHTML = "";
  const naTela = box === $("pop_lista");
  if (!pop) { if (naTela) $("pop_acoes").style.display = "none"; return; }
  const marc = pop.itens.filter((x) => x.marcada).length;
  const r = document.createElement("div"); r.className = "resumo"; r.textContent = pop.itens.length + " sugestão(ões) · " + marc + " marcada(s)"; box.appendChild(r);
  const d0 = document.createElement("small"); d0.className = "desc"; d0.textContent = "☑ entra · clique no tempo pra ir até lá · o texto dá pra editar (cartões separados por +)"; box.appendChild(d0);
  for (const x of pop.itens) {
    const d = document.createElement("div"); d.className = "linha"; d.style.cssText = "margin:4px 0;align-items:center";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = x.marcada; cb.addEventListener("change", () => { x.marcada = cb.checked; desenhaPop(box); });
    const sp = document.createElement("span"); sp.className = "fraco"; sp.style.cssText = "cursor:pointer;white-space:nowrap;flex:none"; sp.textContent = fmtPop(x.t) + (x.tipo === "cta" ? " 👉" : x.tipo === "numero" ? " 🔢" : x.tipo === "lista" ? " 📋" : " 🃏");
    sp.title = "Ir até lá"; sp.addEventListener("click", () => jsx("mp_irPara(" + x.t + ")"));
    const nm = document.createElement("input"); nm.style.cssText = "flex:1;min-width:0" + (x.marcada ? "" : ";opacity:.45");
    nm.value = x.tipo === "lista" ? x.dados.itens.map((c) => c.texto).join(" + ") : x.tipo === "cta" ? x.dados.texto : x.tipo === "numero" ? x.rotulo.replace(/^🔢 /, "") + "  (de " + x.dados.de + " até " + x.dados.ate + ")" : x.dados.cartoes.map((c) => c.texto).join(" + ");
    if (x.tipo === "numero") { nm.disabled = true; nm.title = "Número que conta (o valor vem da fala)"; }
    nm.title = x.tipo === "cta" ? "Texto da seta" : x.tipo === "lista" ? "Itens da lista (" + x.dados.titulo + "), separados por +" : x.tipo === "numero" ? "" : "Texto dos cartões (" + x.dados.cartoes.map((c) => c.icone).join(", ") + ")";
    nm.addEventListener("change", () => {
      if (x.tipo === "cta") { x.dados.texto = nm.value.trim() || "Clique no botão abaixo"; if (!x.dados.texto.includes(x.dados.destaque)) x.dados.destaque = ""; return; }
      const t = nm.value.split("+").map((s) => s.trim()).filter(Boolean);
      if (x.tipo === "lista") { x.dados.itens.forEach((c, k) => { if (t[k]) c.texto = t[k].slice(0, 90); }); if (t.length < x.dados.itens.length) x.dados.itens = x.dados.itens.slice(0, Math.max(1, t.length)); return; }
      x.dados.cartoes.forEach((c, k) => { if (t[k]) c.texto = t[k].slice(0, 40); });
      if (t.length < x.dados.cartoes.length) x.dados.cartoes = x.dados.cartoes.slice(0, Math.max(1, t.length));
    });
    d.appendChild(cb); d.appendChild(sp); d.appendChild(nm); box.appendChild(d);
  }
  if (naTela) $("pop_acoes").style.display = marc ? "block" : "none";
}

// sugere pela fala da sequência aberta; devolve quantas. `so` = [[ini, fim]…] limita aos trechos (vindo do medidor do Revisor)
async function popSugerir({ so } = {}) {
  const c = cfg(), { info, palavras } = await falaDaSequencia(c);
  if (!palavras || !palavras.length) throw new Error("Não tenho a fala dessa sequência. Rode a transcrição primeiro.");
  // o que já tem animação por cima (selos, animações de antes) fica de fora
  let ocupado = [];
  try { ocupado = (await jsxJson("mp_sobreposicoes()")).trechos || []; } catch (e) {}
  // um criativo de cada vez (cada um tem o CTA dele)
  let blocos = [[0, Infinity]];
  try { const b = nucleo.blocosDeClipes((await jsxJson("mp_clipes()")).clipes); if (b.length) blocos = b.map((x) => [x.ini, x.fim]); } catch (e) {}
  const gap = parseFloat($("pop_dens").value) || 8, itens = [];
  let icones = null;   // só sugere ícone que o Feital Pop tem
  try { icones = (await popLigado()).icones; } catch (e) { log("  (" + e.message.split("\n")[0] + " Sugiro sem conferir os ícones.)", "aviso"); }
  for (const [a, b] of blocos) itens.push(...nucleo.sugerirPops(palavras.filter((p) => p.t >= a - 0.05 && p.t < b + 0.05), { gap, ocupado, icones }));
  // 🙂 com o rosto do avatar à vista, a animação desce pra baixo da legenda (antes caía nos olhos / no queixo)
  try {
    const r = await jsxJson("mp_avatarAVista(" + str(JSON.stringify(itens.map((x) => [x.t, x.t + x.dur]))) + ")");
    let desceu = 0;
    itens.forEach((x, k) => { if (!r.aVista[k]) return; x.dados = { ...x.dados, posY: x.modelo === "cta-seta" ? 76 : 84 }; x.rotulo += " · embaixo (rosto)"; desceu++; });
    if (desceu) log("  " + desceu + " animação(ões) em cima do avatar foram pra baixo, longe do rosto.");
  } catch (e) {}
  if (so) { const dentro = itens.filter((x) => so.some(([a, b]) => x.t >= a - 0.3 && x.t < b)); itens.length = 0; itens.push(...dentro); }
  pop = { itens: itens.map((x) => ({ ...x, marcada: true })), info };
  popCaixa = $("pop_lista"); desenhaPop();
  log(itens.length + " animação(ões) sugerida(s) em " + blocos.length + " bloco(s) da timeline" + (ocupado.length ? " (pulei " + ocupado.length + " trecho(s) que já têm selo ou animação)" : "") + ". Confira a lista e clique em 🎬 Renderizar e colocar.", "ok");
  return itens.length;
}
$("bPopSugerir").addEventListener("click", () => tarefa("Sugerir animações", () => popSugerir()));
// 🔌 confere o Feital Pop: liga, lê o contrato e mostra se combina com o painel
$("bPopVerificar").addEventListener("click", () => tarefa("Verificar o Feital Pop", async () => {
  const c = await popLigado({ forcar: true }), r = c.conferido;
  log("🔌 Feital Pop " + c.versao + " (assinatura " + c.assinatura + "), em " + POP_DIR, "ok");
  log("  " + Object.keys(nucleo.PRECISA_POP).length + " preset(s) que o painel usa: compatíveis ✅ · " + Object.keys(c.modelos).length + " preset(s), " + c.icones.length + " ícone(s) e " + c.sons.length + " som(ns) no Pop." + (r.avisos.length ? "" : " Nada faltando."), "ok");
}));

// renderiza as marcadas no Feital Pop e põe na timeline
async function popColocar() {
  const sel = (pop ? pop.itens : []).filter((x) => x.marcada);
  if (!sel.length) throw new Error("Nenhuma animação marcada. Clique em 🔍 Sugerir animações primeiro.");
  const c = cfg(), info = await jsxJson("mp_info()");
  if (pop.info && info.id !== pop.info.id) throw new Error("A sequência aberta mudou. Sugira de novo nesta sequência.");
  const formato = popFormato(info.largura, info.altura);
  if (!formato) throw new Error("O Feital Pop só faz 3:4, 9:16, 16:9 e 1:1. Esta sequência é " + info.largura + "×" + info.altura + ".");
  await popLigado();
  const feitos = [], t0 = Date.now(), base = "pop " + info.nome.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40);
  for (const [k, x] of sel.entries()) {
    if (typeof cancelado === "function" && cancelado()) break;
    log("  " + (k + 1) + "/" + sel.length + " · " + fmtPop(x.t) + " " + x.rotulo + "…");
    let job = (await popPedido("POST", "/api/exportar", { modelo: x.modelo, dados: { ...x.dados, formato }, nome: base + " " + fmtPop(x.t).replace(":", "m").replace(".", "s"), quer: { mov: true, wav: true } })).job;
    while (job && job.estado === "rodando") { await new Promise((r) => setTimeout(r, 800)); job = (await popPedido("GET", "/api/exportacao")).job; }
    if (!job || job.estado !== "pronto") { log("    ✖ " + ((job && job.erro) || "o Feital Pop não terminou"), "aviso"); continue; }
    const mov = job.arquivos.find((a) => /\.mov$/i.test(a)), wav = job.arquivos.find((a) => /\.wav$/i.test(a));
    if (!mov) { log("    ✖ saiu sem o vídeo", "aviso"); continue; }
    feitos.push({ x, mov: path.join(POP_SAIDA, mov).replace(/\\/g, "/"), wav: wav ? path.join(POP_SAIDA, wav).replace(/\\/g, "/") : "" });
  }
  if (!feitos.length) throw new Error("Nenhuma animação ficou pronta.");
  log("Render pronto em " + Math.round((Date.now() - t0) / 1000) + " s (" + feitos.length + " arquivo(s) em " + POP_SAIDA + ").", "ok");
  const tt = await jsxJson("mp_trilhaTopo()");
  const r = await jsxJson("mp_colocarVideos(" + str(JSON.stringify(feitos.map((f) => ({ arquivo: f.mov, t: f.x.t })))) + ", " + (tt.trilha - 1) + ", \"Animações (Feital Pop)\")");
  for (const e of r.erros || []) log("  " + e, "aviso");
  const sons = feitos.filter((f) => f.wav).map((f) => ({ arquivo: f.wav, t: f.x.t }));
  let rs = { inseridos: 0 };
  if (sons.length) rs = await jsxJson("mp_inserir(" + str(JSON.stringify(sons)) + ", " + c.trilha + ", \"SFX\", true)");
  // som sem lugar nas trilhas: cria uma trilha de áudio a mais só pra eles (nunca corta o que já está lá)
  if (rs.semLugar && rs.semLugar.length) {
    const n = (await jsxJson("mp_info()")).audio, g = await jsxJson("mp_garanteAudio(" + (n + 1) + ")");
    if (g.trilhas > n) { const r2 = await jsxJson("mp_inserir(" + str(JSON.stringify(rs.semLugar.map((j) => sons[j]))) + ", " + n + ", \"SFX\", true)"); rs.inseridos += r2.inseridos; rs.pulados = r2.pulados; log("  " + r2.inseridos + " som(ns) foram pra uma trilha nova (A" + (n + 1) + "): as outras estavam ocupadas nesse ponto."); }
  }
  log("✨ " + r.colocados + " animação(ões) na V" + r.trilha + (tt.criada ? " (trilha nova)" : "") + " e " + rs.inseridos + " som(ns) nas trilhas de SFX" + (rs.pulados ? " (" + rs.pulados + " sem espaço)" : "") + ".", "ok");
  for (const f of feitos) f.x.marcada = false;
  desenhaPop();
}
$("bPopColocar").addEventListener("click", () => tarefa("Renderizar e colocar as animações", popColocar));
