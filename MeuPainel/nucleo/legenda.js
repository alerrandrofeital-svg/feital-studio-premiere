// nucleo/legenda.js — legendas: preparar texto, estilos e render
const fs = require("fs");
const path = require("path");
const PAINEL = require("path").join(__dirname, "..");   // pasta do painel (legendas/, ocr.ps1)
const { normalizar, acompanhaRender, rodarAoVivo, rodar, cortarQuadros } = require("./base.js");

const PALAVROES = ["porra", "caralho", "merda", "puta", "puto", "foda", "foder", "fodase", "fodido", "fodeu", "cacete", "buceta", "bosta", "cu", "arrombado", "desgraca", "pqp", "vsf", "fdp", "babaca"];
const ehPalavrao = (n) => PALAVROES.includes(n) || /^(porr|fod|caralh|merd)/.test(n);
// Palavras do whisper → palavras da legenda: correções, destaques e censura
function prepararPalavras(palavras, { correcoes = [], destaques = [] } = {}) {
  const ord = [...correcoes].sort((a, b) => b.tokens.length - a.tokens.length);
  const saida = [];
  for (let i = 0; i < palavras.length; i++) {
    const r = ord.find((c) => c.tokens.every((tk, k) => palavras[i + k] && palavras[i + k].palavra === tk));
    if (r) {
      const n = r.tokens.length, ini = palavras[i].t, fim = palavras[i + n - 1].f, novas = r.valor.split(/\s+/);
      const pont = (palavras[i + n - 1].bruto.match(/[.,!?:;…]+$/) || [""])[0];
      novas.forEach((w, k) => saida.push({ palavra: normalizar(w), bruto: w + (k === novas.length - 1 ? pont : ""), t: ini + ((fim - ini) * k) / novas.length, f: ini + ((fim - ini) * (k + 1)) / novas.length, corrigida: true }));
      i += n - 1;
    } else saida.push({ ...palavras[i] });
  }
  // o whisper às vezes repete o mesmo texto bruto para tokens do mesmo segmento: junta
  const unicas = saida.filter((p, k) => !(k > 0 && saida[k - 1].bruto === p.bruto && saida[k - 1].t === p.t && !p.corrigida));
  const dest = new Set(destaques.map(normalizar).filter(Boolean));
  return unicas.map((p) => {
    const n = normalizar(p.bruto).replace(/ /g, "");
    const censura = ehPalavrao(n);
    const txt = censura ? p.bruto.replace(/^([^A-Za-zÀ-ÿ]*)([A-Za-zÀ-ÿ])[A-Za-zÀ-ÿ]*/, (m, a, c) => a + c + "***") : p.bruto;
    return { txt, t: +p.t.toFixed(3), f: +p.f.toFixed(3), chave: !censura && (dest.has(n) || /\d/.test(n) || p.corrigida === true || p.chave === true), censura };
  });
}
function tempoSrt(s) { const ms = Math.max(0, Math.round(s * 1000)); const p = (n, z = 2) => String(n).padStart(z, "0"); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; }
function gerarSrt(pal, maxPalavras = 6) {
  const blocos = []; let g = [];
  pal.forEach((p, i) => { g.push(p); const prox = pal[i + 1]; if (g.length >= maxPalavras || /[.?!]$/.test(p.txt) || !prox || prox.t - p.f > 0.6) { blocos.push(g); g = []; } });
  return blocos.map((b, i) => `${i + 1}\n${tempoSrt(b[0].t)} --> ${tempoSrt(b[b.length - 1].f + 0.2)}\n${b.map((p) => p.txt).join(" ")}\n`).join("\n");
}
function listarEstilos() {
  const dir = path.join(PAINEL, "legendas", "estilos");
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => ({ id: f.replace(/\.json$/, ""), ...JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) }));
}
// Trechos com fala (o resto do vídeo não precisa ser renderizado), alinhados aos quadros
function trechosDeFala(palavras, fps, folgaAntes = 0.15, folgaDepois = 0.95, juntarSe = 0.7, durMax = Infinity, limites = null) {
  const q = (x) => Math.round(x * fps) / fps;
  const tr = [];
  // limites = [[ini, fim], ...]: cada pedaço fica dentro do seu intervalo (ex.: só os clipes de uma cor)
  const limDe = (t) => (limites ? limites.findIndex(([a, b]) => t >= a - 0.05 && t < b) : -1);
  for (const p of palavras) {
    const li = limDe(p.t), L = li >= 0 ? limites[li] : null;
    const ini = Math.max(0, p.t - folgaAntes, L ? L[0] : 0), fim = Math.min(p.f + folgaDepois, L ? L[1] : Infinity), u = tr[tr.length - 1];
    if (u && u.li === li && ini - u.fim < juntarSe) u.fim = Math.max(u.fim, fim); else tr.push({ ini, fim, li });
  }
  let off = 0;
  return tr.map((t) => { const ini = q(t.ini), dur = Math.max(1 / fps, q(Math.min(t.fim, durMax)) - ini); const r = { ini, dur, off }; off = q(off + dur); return r; });
}
// Personalização do estilo (cor, tamanho, sombra, contorno, fontes) virando variáveis CSS
function cssPerso(perso = {}, padrao = {}) {
  const v = { ...padrao, ...perso }, out = [];
  if (v.cor) out.push("--cor: " + v.cor);
  if (v.corTexto) out.push("--cor-texto: " + v.corTexto);
  if (v.escala != null) out.push("--escala: " + (+v.escala || 1));
  if (v.sombra != null) out.push("--sombra: " + Math.max(0, Math.min(1, +v.sombra || 0)));
  if (v.contorno != null) out.push("--contorno: " + Math.max(0, +v.contorno || 0) + "rem");
  if (v.corContorno) out.push("--cor-contorno: " + v.corContorno);
  if (v.fonte) out.push('--fonte: "' + String(v.fonte).replace(/"/g, "") + '"');
  if (v.fonteDestaque) out.push('--fonte-destaque: "' + String(v.fonteDestaque).replace(/"/g, "") + '"');
  return ":root { " + out.join("; ") + "; }";
}
// Fontes usadas (pra carregar do Google Fonts na prévia)
function fontesDoEstilo(css, perso = {}, padrao = {}) {
  const f = new Set([...css.matchAll(/var\(--fonte(?:-destaque)?, "([^"]+)"\)/g)].map((m) => m[1]));
  for (const x of [padrao.fonte, padrao.fonteDestaque, perso.fonte, perso.fonteDestaque]) if (x) f.add(x);
  return [...f];
}
// HTML da prévia ao vivo (roda o motor dentro de um iframe do painel, sem renderizar)
function htmlPrevia(estilo, perso = {}, palavras = []) {
  const dirMotor = path.join(PAINEL, "legendas");
  const E = JSON.parse(fs.readFileSync(path.join(dirMotor, "estilos", estilo + ".json"), "utf8"));
  const css = fs.readFileSync(path.join(dirMotor, "estilos", estilo + ".css"), "utf8");
  const motor = fs.readFileSync(path.join(dirMotor, "motor.js"), "utf8");
  const D = palavras.length ? palavras[palavras.length - 1].f + 0.9 : 4;
  const fontes = fontesDoEstilo(css, perso, E.padrao || {}).map((f) => "family=" + encodeURIComponent(f).replace(/%20/g, "+") + ":ital@0;1").join("&");
  return '<!doctype html><html><head><meta charset="utf-8">' +
    (fontes ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?' + fontes + '&display=block">' : "") +
    '<style>* { margin: 0; padding: 0; box-sizing: border-box; } html { font-size: 1vh; } html, body { width: 100%; height: 100%; overflow: hidden; background: radial-gradient(120% 80% at 50% 30%, #4a3a8a 0%, #1d1640 55%, #0b0818 100%); }' +
    ' #root { position: relative; width: 100%; height: 100%; } #leg { position: absolute; left: 50%; transform: translate(-50%, -50%); width: max-content; max-width: 86vw; text-align: center; }\n' +
    css + '</style><style id="perso">' + cssPerso(perso, E.padrao || {}) + '</style></head><body><div id="root"><div id="leg"></div></div>' +
    '<script>window.LEG = ' + JSON.stringify({ dur: D, estilo: E, palavras }) + ';</script><script>' + motor + '</script>' +
    '<script>(function(){ var D = ' + D.toFixed(2) + ', toca = false, t0 = 0, parado = ' + (D * 0.55).toFixed(2) + ';' +
    ' function vai(t){ window.dispatchEvent(new CustomEvent("hf-seek", { detail: { time: t } })); }' +
    ' function laco(){ if (!toca) return; var t = ((performance.now() - t0) / 1000) % (D + 0.5); vai(Math.min(t, D)); requestAnimationFrame(laco); }' +
    ' window.addEventListener("message", function(e){ var d = e.data || {}; if (d.css != null) document.getElementById("perso").textContent = d.css;' +
    ' if (d.toca === true && !toca) { toca = true; t0 = performance.now(); laco(); } if (d.toca === false) { toca = false; vai(parado); } else if (!toca) vai(parado); });' +
    ' vai(parado); })();</script></body></html>';
}
async function renderizarLegenda({ palavras, estilo, largura, altura, fps, dur, pasta, cfg, log, previa = false, progresso = null, perso = null, leve = "completo", limites = null, escurecer = false, ajusteEstilo = null, rotulo = null, janelas = null, base = null, raiz = null }) {
  const dirMotor = path.join(PAINEL, "legendas");
  const job = path.join(pasta, previa ? "render-previa-" + estilo : "render"); fs.mkdirSync(job, { recursive: true });
  const E = Object.assign(JSON.parse(fs.readFileSync(path.join(dirMotor, "estilos", estilo + ".json"), "utf8")), ajusteEstilo || {});
  if (escurecer) leve = "completo";   // o escurecido cobre a tela toda
  const css = fs.readFileSync(path.join(dirMotor, "estilos", estilo + ".css"), "utf8") + "\n" + cssPerso(perso || {}, E.padrao || {});
  const W0 = Math.round(largura), H0 = Math.round(altura);
  // modo leve: renderiza só a faixa da tela onde a legenda aparece (e, no "faixa23", em 2/3 da resolução)
  const modo = previa ? "completo" : (leve || "completo"), fR = modo === "faixa23" ? 2 / 3 : 1;
  const Hf = H0 * fR, W = 2 * Math.round((W0 * fR) / 2);
  let H = 2 * Math.round(Hf / 2), topoPx = null, ajuste = null;
  if (modo !== "completo") {
    const esc = (perso && +perso.escala) || (E.padrao && +E.padrao.escala) || 1, posY = E.posY != null ? E.posY : 0.7;
    const alt = Math.min(1, (E.faixa || 0.3) * Math.max(1, esc) * 1.12);
    let a = Math.max(0, posY - alt / 2); const b = Math.min(1, a + alt); a = Math.max(0, b - alt);
    const topo = 2 * Math.floor((a * Hf) / 2); H = 2 * Math.ceil(((b - a) * Hf) / 2);
    topoPx = +(posY * Hf - topo).toFixed(2);
    ajuste = { x: 0.5, y: +((topo + H / 2) / Hf).toFixed(5), escala: +(100 / fR).toFixed(3) };
  }
  // legenda não precisa de 60 fps: acima de 30, renderiza na metade
  const fpsR = fps > 31 ? fps / 2 : fps;
  const taxa = Math.abs(fpsR - 29.97) < 0.02 ? "30000/1001" : Math.abs(fpsR - 23.976) < 0.02 ? "24000/1001" : Math.abs(fpsR - 59.94) < 0.02 ? "60000/1001" : String(Math.round(fpsR));
  const trechos = previa ? [{ ini: 0, dur, off: 0 }] : janelas ? janelas.reduce((l, j) => { const u = l[l.length - 1]; l.push({ ...j, off: u ? +(u.off + u.dur).toFixed(4) : 0 }); return l; }, [])   // legenda por frase: só estes pedaços
    : trechosDeFala(palavras, fpsR, 0.15, 0.95, 0.7, dur, limites);
  // o escurecido só entra e sai na beirada do trecho original; num pedaço do meio ele já está cheio
  const inteiros = base || trechos, beira = (t) => { const o = inteiros.find((x) => t.ini >= x.ini - 0.01 && t.ini + t.dur <= x.ini + x.dur + 0.01) || t; return [Math.abs(o.ini - t.ini) < 0.02, Math.abs(o.ini + o.dur - t.ini - t.dur) < 0.02]; };
  const D = Math.max(1 / fpsR, +trechos.reduce((s, t) => s + t.dur, 0).toFixed(4));
  fs.copyFileSync(path.join(dirMotor, "motor.js"), path.join(job, "motor.js"));
  fs.writeFileSync(path.join(job, "dados.js"), "window.LEG = " + JSON.stringify({ dur: D, estilo: E, palavras, trechos, topoPx }) + ";");
  fs.writeFileSync(path.join(job, "hyperframes.json"), JSON.stringify({ paths: { blocks: "compositions", components: "compositions/components", assets: "assets" } }, null, 1));
  fs.writeFileSync(path.join(job, "meta.json"), JSON.stringify({ id: "legenda", name: "legenda" }));
  const fundo = previa ? "radial-gradient(120% 80% at 50% 30%, #6b4fd8 0%, #2a1f5c 55%, #120d24 100%)" : "transparent";
  fs.writeFileSync(path.join(job, "index.html"), `<!doctype html>
<html lang="pt-BR"><head><meta charset="UTF-8" /><meta name="viewport" content="width=${W}, height=${H}" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html { font-size: ${(Hf / 100).toFixed(3)}px; }
html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${fundo}; }
#root { position: relative; width: 100%; height: 100%; }
#leg { position: absolute; left: 50%; transform: translate(-50%, -50%); width: max-content; max-width: ${Math.round(W * 0.86)}px; text-align: center; }
${css}
</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${D}" data-width="${W}" data-height="${H}">${escurecer ? '<div id="dim" style="position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse 95% 70% at 50% ' + Math.round((E.posY != null ? E.posY : 0.6) * 100) + '%, rgba(0,0,0,.9), rgba(0,0,0,.78))"></div>' : ""}<div id="leg" data-layout-allow-overflow></div></div>
<script src="dados.js"></script><script src="motor.js"></script>
<script>window.__timelines = window.__timelines || {}; const tl = gsap.timeline({ paused: true }); tl.to({}, { duration: ${D} }, 0);${escurecer ? trechos.map((t) => (beira(t)[0] ? `tl.fromTo("#dim", { opacity: 0 }, { opacity: 1, duration: 0.22, ease: "power2.out", immediateRender: false }, ${t.off.toFixed(3)});` : `tl.set("#dim", { opacity: 1 }, ${t.off.toFixed(3)});`) + (!beira(t)[1] ? "" : ` tl.to("#dim", { opacity: 0, duration: 0.25, ease: "power2.in" }, ${Math.max(t.off + 0.25, t.off + t.dur - 0.25).toFixed(3)});`)).join(" ") : ""} window.__timelines["main"] = tl;</script>
</body></html>`);
  const id = Date.now().toString(36);
  const nomeL = rotulo || estilo, bruto = path.join(pasta, previa ? estilo + ".mp4" : "legenda-" + nomeL + "-" + id + "-tudo.mov");
  log && log(`  renderizando ${W}×${H}${modo !== "completo" ? " (só a faixa da legenda" + (fR < 1 ? ", em 2/3" : "") + ")" : ""} a ${taxa} fps: ${D.toFixed(1)} s de fala${previa ? "" : ` (de ${dur.toFixed(1)} s da sequência, em ${trechos.length} trecho(s))`}…`);
  const args = [cfg.hyperframes, "render", job, "--format", previa ? "mp4" : "mov", "--fps", taxa, "-o", bruto, "--quiet", "--browser-gpu", "--experimental-fast-capture=true"];
  if (progresso) {
    // sem --quiet: o HyperFrames manda "@hf-progress" e o painel mostra a porcentagem e a previsão
    const ac = acompanhaRender(progresso), iv = setInterval(ac.tick, 15000);
    try { await rodarAoVivo(cfg.node || "node", args.filter((a) => a !== "--quiet"), ac.ler); } finally { clearInterval(iv); }
  } else await rodar(cfg.node || "node", args);
  if (!fs.existsSync(bruto)) throw new Error("O render terminou mas o arquivo não apareceu em " + bruto);
  if (previa) return bruto;
  // corta o .mov em um pedaço por trecho (ProRes: corte sem recodificar, quadro a quadro)
  const pecas = [];
  for (const [i, t] of trechos.entries()) {
    const arq = path.join(pasta, `legenda-${nomeL}-${id}-${String(i + 1).padStart(3, "0")}.mov`);
    await cortarQuadros(bruto, arq, t.off, t.dur, fpsR, cfg.ffmpeg);
    pecas.push({ arquivo: arq, t: t.ini, dur: t.dur, ajuste });
  }
  try { fs.unlinkSync(bruto); } catch (e) { /* ok */ }
  // cada arquivo lembra o próprio texto e estilo: é o que deixa corrigir uma frase depois sem refazer tudo
  const cid = nomeL + "-" + id;
  require("./frases.js").gravaManifesto(pasta, cid, { raiz: raiz || cid, estilo, perso, leve, escurecer, ajusteEstilo, rotulo, fps: fpsR, trechos: inteiros.map(({ ini, dur }) => ({ ini, dur })), palavras }, pecas);
  return pecas;
}
// ✨ destaques automáticos: uma palavra forte por frase (número, ou a palavra de conteúdo mais longa) vira "chave" (colorida)
const VAZ_D = new Set("a o as os um uma uns umas de do da dos das e em no na nos nas que se por pra pro pras pros para com sem eu tu ele ela eles elas nos voce voces me te lhe meu minha seu sua seus suas isso isto esse essa este esta aquele aquela aquilo muito muita mais menos ja nao sim tambem quando como onde porque entao mas ou foi era ser ter tem tinha estar esta estao sao vai vou faz fazer pode podem aqui ali agora depois antes sobre entre ainda sempre nunca cada todo toda todos todas outro outra coisa coisas gente".split(" "));
function marcarDestaques(palavras, { maxPalavras = 7 } = {}) {
  const lp = (s) => normalizar(s).replace(/[^a-z0-9]/g, ""), out = palavras.map((p) => ({ ...p })), grupos = []; let g = [];
  out.forEach((p, i) => { g.push(p); const prox = out[i + 1]; if (!prox || /[.!?,;:…]$/.test(p.txt) || prox.t - p.f > 0.35 || g.length >= maxPalavras) { grupos.push(g); g = []; } });
  const nota = (p) => { const n = lp(p.txt); if (/\d/.test(n)) return 100; if (VAZ_D.has(n) || n.length < 5) return -1; return n.length; };
  for (const gr of grupos) {
    if (gr.some((p) => p.chave || p.censura)) continue;
    const best = gr.reduce((m, p) => (nota(p) > nota(m) ? p : m), gr[0]);
    if (nota(best) > 0) best.chave = true;
  }
  return out;
}
// trechos de destaque: frases curtas e fortes (número, pergunta, exclamação) dentro das cenas de b-roll, uma a cada `cada` s no máximo
function trechosDestaque(palavras, cenas, { cada = 7, min = 0.9, max = 3.6 } = {}) {
  const br = cenas.filter((c) => c.tipo === "broll"), fr = []; let g = [];
  // frase inteira (até ponto ou pausa); se passar de 7 palavras, quebra na vírgula/pausa interna; pedaço sem onde quebrar fica de fora
  const inteiras = []; palavras.forEach((p, i) => { g.push(p); const prox = palavras[i + 1]; if (!prox || /[.!?…]$/.test(p.txt) || prox.t - p.f > 0.35) { inteiras.push({ g, prox }); g = []; } });
  for (const { g: fg, prox: fp } of inteiras) {
    if (fg.length <= 7) { fr.push({ g: fg, prox: fp }); continue; }
    let pd = [];
    fg.forEach((p, k) => { pd.push(p); const nx = fg[k + 1]; if (!nx || /[,;:]$/.test(p.txt) || nx.t - p.f > 0.2) { if (pd.length <= 7) fr.push({ g: pd, prox: nx || fp }); pd = []; } });
  }
  // o destaque é uma ideia inteira: começa no começo da frase (nunca no meio, tipo "não" | "lucra com um homem curado.")
  // e termina em pontuação; "exatamente o que" ou "e se sua vida sexual" ficam de fora
  const fimDe = /[.!?…]["”')]*$/, pausa = /[.!?…,;:]["”')]*$/;
  const cand = [];
  for (const { g, prox } of fr) {
    const ini = g[0].t, fim = g[g.length - 1].f, cena = br.find((c) => ini >= c.ini + 0.1 && fim <= c.fim - 0.05);
    if (!cena || fim - ini < min || fim - ini > max || g.length < 2) continue;
    const ant = palavras[palavras.indexOf(g[0]) - 1], ult = g[g.length - 1];
    if (!/^["“(]?[A-ZÀ-Ý0-9]/.test(g[0].txt || "") || (ant && !fimDe.test(ant.txt || "") && ini - ant.f <= 0.8)) continue;   // frase começa com maiúscula
    if (!pausa.test(ult.txt || "") && prox && prox.t - ult.f <= 0.8) continue;
    const txt = g.map((p) => p.txt).join(" ");
    const nota = (/\d/.test(txt) ? 3 : 0) + (/[!?]$/.test(txt) ? 2 : 0) + (g.some((p) => p.chave) ? 1 : 0) + (g.length <= 5 ? 1 : 0);
    cand.push({ ini: +Math.max(cena.ini, ini - 0.12).toFixed(3), fim: +Math.min(cena.fim, prox ? prox.t - 0.03 : fim + 0.5, fim + 0.45).toFixed(3), nota, txt });
  }
  const ok = [];
  for (const c of [...cand].sort((a, b) => b.nota - a.nota || a.ini - b.ini)) if (c.nota >= 1 && ok.every((o) => Math.abs(o.ini - c.ini) >= cada)) ok.push(c);
  return ok.sort((a, b) => a.ini - b.ini);
}

// palavra dita nos últimos quadros de uma cena e que já é o começo da frase seguinte: vai pra próxima cena,
// senão pisca sozinha no estilo errado ("A" | "dor melhora...")
function palavrasNaCena(palavras, cenas, perto = 0.25) {
  return palavras.map((p, i) => {
    const k = cenas.findIndex((c) => p.t >= c.ini - 0.02 && p.t < c.fim), c = cenas[k], v = cenas[k + 1], prox = palavras[i + 1];
    if (!c || !v || c.tipo === v.tipo || v.ini - c.fim > 0.05 || c.fim - p.t > perto || !prox || prox.t < c.fim) return p;
    if (/[.!?…,;:]["”')]*$/.test(p.txt || p.bruto || "") || prox.t - p.f > 0.5) return p;   // fim de frase fica onde está
    return { ...p, t: v.ini, f: Math.max(p.f, v.ini + 0.05) };
  });
}

module.exports = { palavrasNaCena, prepararPalavras, gerarSrt, listarEstilos, trechosDeFala, cssPerso, htmlPrevia, renderizarLegenda, marcarDestaques, trechosDestaque };
