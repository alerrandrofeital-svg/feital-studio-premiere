// partes/transicoes.js — transições e sons delas
// ---------- ✨ transições (entrada/saída do avatar) + clique entre b-rolls ----------
const T_CAMPOS = ["t_cor", "t_tri", "t_dur", "t_deslize", "t_zoomin", "t_zoomout", "t_luz", "t_glitch", "t_som", "t_click", "t_click_tri", "t_click_arq"];
const CLIQUE_PADRAO = "F:\\Assets vídeos\\Banco de ÁUDIO\\Efeitos sonoros úteis\\Click de mouse\\Click\\Click.wav";
(function () { let o = {}; try { o = JSON.parse(localStorage.getItem("meupainel_trans") || "{}"); } catch (e) {}
  for (const k of T_CAMPOS) if (o[k] != null) { if ($(k).type === "checkbox") $(k).checked = o[k]; else $(k).value = o[k]; }
  if (o.t_cor == null) $("t_cor").value = $("v_cor").value;
  if (!$("t_click_arq").value) { const p = cfg().pastaSfx || "", k = path.join(p, "clique-mouse-kenney.wav");
    $("t_click_arq").value = fs.existsSync(CLIQUE_PADRAO) ? CLIQUE_PADRAO : fs.existsSync(k) ? k : path.join(p, "clique.wav"); } })();
const pintaTcor = () => { const o = $("t_cor").selectedOptions[0]; $("t_cor").style.color = o ? o.style.color : ""; };
for (const k of T_CAMPOS) $(k).addEventListener("change", () => { pintaTcor(); const o = {}; for (const x of T_CAMPOS) o[x] = $(x).type === "checkbox" ? $(x).checked : $(x).value; try { localStorage.setItem("meupainel_trans", JSON.stringify(o)); } catch (e) {} });
pintaTcor();
const MH_AUDIO = path.join(require("os").homedir(), "AppData", "Local", "MisterHorse", "ProductManager", "Products", "3283", "Assets", "Audio");
const T_SONS = { deslize: "Transition Complex 14.wav", zoomin: "Swoosh Transition 28.wav", zoomout: "Swoosh Transition 03.wav", glitch: "Soft Glitchy Hiss 02.wav", luz: "Transition Basic 03.wav" };
const T_NOMES = { deslize: "deslize", zoomin: "zoom in", zoomout: "zoom out", glitch: "glitch", luz: "light leak", flash: "flash" };
// 🔊 kit de sons: biblioteca do Mr. Horse + seu Banco de ÁUDIO + sons padrão, separados por tipo
const BANCO_SFX = "F:/Assets vídeos/Banco de ÁUDIO/Efeitos sonoros úteis";
const memSom = {};
let revSomNivel = "cheio", revTransDur = 0.3, revTransCada = 6;
// transições: cada tipo de som vem do seu Banco de ÁUDIO; Mr. Horse só completa o que o banco não tem (glitch, riser); os gerados por código por último
function kitAtual(c) {
  const banco = fs.existsSync(BANCO_SFX) ? nucleo.kitSfx([BANCO_SFX]) : {}, outros = nucleo.kitSfx([...pastasBib(), MH_AUDIO]), padrao = nucleo.kitSfx([c.pastaSfx || ""]), kit = {};
  const PRIM = /^(whoosh|pop|ding|tick|flash|impacto|dinheiro)$/;   // no resto (zoom, glitch, riser, reverso) junta banco + Mr. Horse
  for (const k of new Set([...Object.keys(banco), ...Object.keys(outros), ...Object.keys(padrao)])) {
    const b = banco[k] || [], o = outros[k] || [];
    kit[k] = PRIM.test(k) && b.length ? b : b.length + o.length ? [...b, ...o] : padrao[k] || [];
  }
  return kit;
}
// camadas de som da transição (whoosh + reforço), cada uma com variação de tom pra nunca soar igual
function sonsTrans(tipo, c, t, kit) {
  // light leak: o som que você aprovou (Transition Basic 03 do Mr. Horse), sempre igual, sem variação de tom
  if (tipo === "luz") { const a = somDaTransicao("luz", c); if (a) return [{ camada: 0, arquivo: a, ganho: 0, t, pico: true }]; }
  kit = kit || kitAtual(c);
  let camadas = nucleo.sonsDaTransicao(tipo, kit, { nivel: revSomNivel, mem: memSom });
  if (!camadas.length) { const a = somDaTransicao(tipo, c); camadas = a ? [{ arquivo: a, ganho: 0, cat: "whoosh" }] : []; }
  return camadas.map((x, k) => ({ camada: k, arquivo: /whoosh|reverso|zoom/.test(x.cat) ? nucleo.variacaoSom(x.arquivo, [0.9, 1, 1.1][Math.floor(Math.random() * 3)], c) : x.arquivo, ganho: x.ganho, t, pico: true }));
}
// light leak e flash: vídeos transparentes numa trilha no topo
async function sobreposicoesTransicao(lista, c, info) {
  const luz = lista.filter((p) => (p.trans || p.tipo) === "luz"), fl = lista.filter((p) => (p.trans || p.tipo) === "flash");
  if (!luz.length && !fl.length) return;
  const escala = Math.max(100, Math.round(Math.max(info.largura / 1080, info.altura / 1920) * 100)), itens = [];
  if (luz.length) { const leaks = nucleo.luzesTransicao(c); luz.forEach((p, k) => itens.push({ arquivo: leaks[k % leaks.length], t: Math.max(0, +(p.t - 0.4).toFixed(3)), ajuste: { x: 0.5, y: 0.5, escala } })); }
  if (fl.length) { const f = nucleo.flashTransicao(c); for (const p of fl) itens.push({ arquivo: f, t: Math.max(0, +(p.t - 0.07).toFixed(3)), ajuste: { x: 0.5, y: 0.5, escala } }); }
  itens.sort((a, b) => a.t - b.t);
  const tt = await jsxJson("mp_trilhaTopo()");
  const r = await jsxJson("mp_colocarVideos(" + str(JSON.stringify(itens)) + ", " + (tt.trilha - 1) + ", \"Transições\")");
  log((luz.length ? luz.length + " light leak(s)" : "") + (luz.length && fl.length ? " e " : "") + (fl.length ? fl.length + " flash(es)" : "") + " na V" + r.trilha + (tt.criada ? " (trilha nova)" : ""), "ok");
  for (const e of r.erros || []) log("  " + e, "aviso");
}
function somDaTransicao(tipo, c) {
  const a = path.join(MH_AUDIO, T_SONS[tipo]);
  if (fs.existsSync(a)) return a;
  const w = path.join(c.pastaSfx || "", "whoosh-entra.wav");
  return fs.existsSync(w) ? w : null;
}
async function sonsNoPico(lista, c) {
  // corta sons longos, nivela e põe o pico do som em cima do corte
  const out = [];
  for (const x of lista) {
    let a = nucleo.somCurto(x.arquivo, c);
    if ($("s_nivel").checked) { try { a = await nucleo.sfxNivelado(a, c, (parseFloat($("s_alvo").value) || -16) + (x.ganho || 0)); } catch (e) {} }
    out.push({ arquivo: a, t: Math.max(0, +(x.t - nucleo.picoDoSom(a, c)).toFixed(3)) });
  }
  return out;
}
$("bTrans").addEventListener("click", () => tarefa("Transições", async () => {
  const c = cfg(), info = await jsxJson("mp_info()");
  const tipos = ["deslize", "zoomin", "zoomout", "luz", "glitch", "flash"].filter((k) => $("t_" + k).checked);
  const d = parseFloat($("t_dur").value) || 0.3, pontos = [];
  if (tipos.length) {
    const cor = parseInt($("t_cor").value, 10), tv = $("t_tri").value;
    const rc = await clipesDaCor(cor, tv[0], parseInt(tv.slice(1), 10) || 0);
    if (!rc.clipes.length) throw new Error("Não achei clipes " + CORES_ROT[cor] + " na " + rc.fonte + ". Confira a cor e a trilha do avatar.");
    const iv = rc.clipes.map((k) => [k.inicio, k.fim]).sort((a, b) => a[0] - b[0]), blocos = [];
    for (const [a, b] of iv) { const u = blocos[blocos.length - 1]; if (u && a - u[1] <= 0.1) u[1] = Math.max(u[1], b); else blocos.push([a, b]); }
    const criativos = nucleo.blocosDeClipes(rc.todos);
    const naBorda = (t) => criativos.some((cr) => Math.abs(t - cr.ini) < 0.1 || Math.abs(t - cr.fim) < 0.1);
    for (const [a, b] of blocos) for (const t of [a, b]) if (!naBorda(t) && !pontos.some((p) => Math.abs(p.t - t) < 0.2)) pontos.push({ t: +t.toFixed(3) });
    pontos.sort((p, q) => p.t - q.t).forEach((p, k) => { p.tipo = tipos[k % tipos.length]; p.d = d; });
    log(pontos.length + " entrada(s)/saída(s) do avatar (" + CORES_ROT[cor] + " na " + rc.fonte + "): " + pontos.map((p) => p.t.toFixed(1) + "s " + T_NOMES[p.tipo]).join(" · "));
    const fx = pontos.filter((p) => p.tipo !== "luz" && p.tipo !== "flash");
    if (fx.length) {
      const r = await jsxJson("mp_transicoes(" + str(JSON.stringify(fx)) + ")");
      log(r.feitos + " transição(ões) nos clipes", "ok");
      for (const e of r.erros || []) log("  " + e, "aviso");
    }
    await sobreposicoesTransicao(pontos, c, info);
    if ($("t_som").checked && pontos.length) {
      const kit = kitAtual(c);
      const sons = await sonsNoPico(pontos.flatMap((p) => sonsTrans(p.tipo, c, p.t, kit)), c);
      if (sons.length > pontos.length) await jsxJson("mp_garanteAudio(" + (c.trilha + 2) + ")");
      const r = await jsxJson("mp_inserir(" + str(JSON.stringify(sons)) + ", " + c.trilha + ", \"SFX\", true)");
      log(r.inseridos + " som(ns) de transição na A" + (c.trilha + 1), "ok");
    }
  }
  if ($("t_click").checked) {
    const arq = $("t_click_arq").value.trim();
    if (!arq || !fs.existsSync(arq)) { log("Não achei o som do clique: " + arq, "aviso"); return; }
    const idx = parseInt($("t_click_tri").value, 10);
    let todos = [];
    try { todos = (await jsxJson("mp_clipesDaCor(-99, \"v\", " + idx + ")")).todos; } catch (e) { log("Cliques: " + e.message, "aviso"); return; }
    todos.sort((a, b) => a.inicio - b.inicio);
    const juntas = [];
    for (let k = 1; k < todos.length; k++) {
      const t = todos[k].inicio;
      if (Math.abs(todos[k - 1].fim - t) < 0.05 && !pontos.some((p) => Math.abs(p.t - t) < 0.15)) juntas.push({ arquivo: arq, t });
    }
    if (!juntas.length) { log("Nenhum b-roll emendado direto em outro na V" + (idx + 1) + ".", "aviso"); return; }
    const sons = await sonsNoPico(juntas, c);
    const r = await jsxJson("mp_inserir(" + str(JSON.stringify(sons)) + ", " + c.trilha + ", \"SFX\", true)");
    log(r.inseridos + " clique(s) entre b-rolls (V" + (idx + 1) + ") na A" + (c.trilha + 1), "ok");
  }
}));
