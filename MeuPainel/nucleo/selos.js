// nucleo/selos.js — selos animados
const fs = require("fs");
const path = require("path");
const { rodar, cortarQuadros } = require("./base.js");

// Selos do Revisor: renderiza todos de uma vez no HyperFrames (fundo escurecido + palavra grande + complemento) e corta um .mov por selo
function partesDoSelo(texto) {
  const w = String(texto).trim().split(/\s+/).filter(Boolean);
  let n = 1; if (/^r\$$/i.test(w[0]) && w.length > 1) n = 2;
  return { topo: w.slice(0, n).join(" ").toUpperCase(), base: w.slice(n).join(" ").toLowerCase() };
}
// o selo dura só a fala dele: sai quando começa a próxima palavra (ou até 0,6 s depois, se vier pausa).
// Menos que SELO_MIN não dá pra ler: devolve 0 e a palavra fica na legenda normal.
const SELO_MIN = 0.5, SELO_MAX = 2.6;
function duracaoSelo(palavras, k, fimK) {
  const t = palavras[k].t, prox = palavras[fimK + 1], fim = Math.min(palavras[fimK].f + 0.6, prox ? prox.t - 0.02 : Infinity, t + SELO_MAX);
  return fim - t >= SELO_MIN ? +(fim - t).toFixed(3) : 0;
}
const durSelo = (x) => Math.min(SELO_MAX, Math.max(SELO_MIN, x.dur || 1));
// tira da legenda só o que o selo já mostra: palavra com o meio dentro do selo sai; as outras ficam, mesmo que encostem nele
function legendaSemSelos(palavras, limites, bloqueios) {
  const { subtrair } = require("./corte.js"), lim = subtrair(limites, bloqueios), out = [];
  for (const p of palavras) {
    if (bloqueios.some(([a, b]) => { const m = (p.t + Math.max(p.f, p.t)) / 2; return m >= a && m < b; })) continue;
    if (!limites.some(([a, b]) => p.t >= a - 0.05 && p.t < b)) continue;
    let L = lim.find(([a, b]) => p.t >= a - 0.02 && p.t < b);
    if (L) { out.push(p); continue; }
    L = lim.find(([a, b]) => a >= p.t && a < p.f);   // começou embaixo do selo, mas a maior parte é depois: entra quando o selo sai
    if (L) out.push({ ...p, t: L[0] });
  }
  return { limites: lim, palavras: out };
}
async function renderizarSelos({ selos, largura, altura, fps, pasta, cfg, log, topo = 66 }) {
  const job = path.join(pasta, "render-selos"); fs.mkdirSync(job, { recursive: true });
  const W = 2 * Math.round(largura / 2), H = 2 * Math.round(altura / 2);
  const taxa = Math.abs(fps - 29.97) < 0.02 ? "30000/1001" : Math.abs(fps - 23.976) < 0.02 ? "24000/1001" : Math.abs(fps - 59.94) < 0.02 ? "60000/1001" : String(Math.round(fps));
  let off = 0; const itens = selos.map((x) => { const d = Math.floor(durSelo(x) * fps + 0.01) / fps; const it = { ...partesDoSelo(x.texto), off, d, t: x.t }; off += d; return it; });
  const D = +off.toFixed(4);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const tam = (txt) => Math.round(Math.min(W * 0.26, (W * 0.8) / Math.max(1, txt.length * 0.66)));
  const html = itens.map((it, i) => `<div class="s" id="s${i}"><div class="esc"></div><div class="card"><div class="topo" style="font-size:${tam(it.topo)}px">${esc(it.topo)}</div>${it.base ? `<div class="base" style="font-size:${Math.round(W * 0.1)}px">${esc(it.base)}</div>` : ""}</div></div>`).join("\n");
  const anim = itens.map((it, i) => { const en = Math.min(0.38, it.d * 0.4).toFixed(3), sai = Math.min(0.2, it.d * 0.18); return `
tl.set("#s${i}", { opacity: 1 }, ${it.off});
tl.fromTo("#s${i} .esc", { opacity: 0 }, { opacity: 1, duration: 0.15, ease: "power1.out" }, ${it.off});
tl.fromTo("#s${i} .topo", { scale: 0.35, opacity: 0 }, { scale: 1, opacity: 1, duration: ${en}, ease: "back.out(1.8)" }, ${it.off + 0.04});
tl.fromTo("#s${i} .base", { y: ${Math.round(H * 0.02)}, opacity: 0 }, { y: 0, opacity: 1, duration: ${Math.min(0.3, it.d * 0.32).toFixed(3)}, ease: "power2.out" }, ${(it.off + Math.min(0.16, it.d * 0.14)).toFixed(3)});
tl.to("#s${i} .card", { scale: 0.85, opacity: 0, duration: ${sai.toFixed(3)}, ease: "power2.in" }, ${(it.off + it.d - sai - 0.02).toFixed(3)});
tl.to("#s${i} .esc", { opacity: 0, duration: ${sai.toFixed(3)} }, ${(it.off + it.d - sai).toFixed(3)});
tl.set("#s${i}", { opacity: 0 }, ${(it.off + it.d - 0.001).toFixed(3)});`; }).join("");
  fs.writeFileSync(path.join(job, "hyperframes.json"), JSON.stringify({ paths: { blocks: "compositions", components: "compositions/components", assets: "assets" } }, null, 1));
  fs.writeFileSync(path.join(job, "meta.json"), JSON.stringify({ id: "selos", name: "selos" }));
  fs.writeFileSync(path.join(job, "index.html"), `<!doctype html>
<html lang="pt-BR"><head><meta charset="UTF-8" /><meta name="viewport" content="width=${W}, height=${H}" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: transparent; }
#root { position: relative; width: 100%; height: 100%; }
.s { position: absolute; inset: 0; opacity: 0; }
.esc { position: absolute; inset: 0; background: radial-gradient(ellipse 80% 60% at 50% ${topo}%, rgba(0,0,0,.42), rgba(0,0,0,.62)); }
.card { position: absolute; left: 0; right: 0; top: ${topo}%; transform: translateY(-50%); text-align: center; }
.topo { font-family: "Archivo Black", sans-serif; color: #fff; line-height: .95; letter-spacing: -.01em; text-shadow: 0 .05em 0 rgba(0,0,0,.55), 0 0 .3em rgba(0,0,0,.45); }
.base { font-family: "Playfair Display", serif; font-style: italic; font-weight: 700; color: #B89CFF; margin-top: .15em; text-decoration: underline; text-decoration-thickness: .07em; text-underline-offset: .12em; text-shadow: 0 .05em .2em rgba(0,0,0,.6); }
</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${D}" data-width="${W}" data-height="${H}">
${html}
</div>
<script>window.__timelines = window.__timelines || {}; const tl = gsap.timeline({ paused: true }); tl.to({}, { duration: ${D} }, 0);${anim}
window.__timelines["main"] = tl;</script>
</body></html>`);
  const id = Date.now().toString(36), bruto = path.join(pasta, "selos-" + id + "-tudo.mov");
  log && log(`  renderizando ${itens.length} selo(s), ${W}×${H}, ${D.toFixed(1)} s…`);
  await rodar(cfg.node || "node", [cfg.hyperframes, "render", job, "--format", "mov", "--fps", taxa, "-o", bruto, "--quiet", "--browser-gpu", "--experimental-fast-capture=true"]);
  if (!fs.existsSync(bruto)) throw new Error("O render dos selos terminou mas o arquivo não apareceu em " + bruto);
  const pecas = [];
  for (const [i, it] of itens.entries()) {
    const arq = path.join(pasta, `selo-${id}-${String(i + 1).padStart(2, "0")}.mov`);
    await cortarQuadros(bruto, arq, it.off, it.d, fps, cfg.ffmpeg);
    pecas.push({ arquivo: arq, t: it.t });
  }
  try { fs.unlinkSync(bruto); } catch (e) {}
  return pecas;
}

module.exports = { duracaoSelo, durSelo, legendaSemSelos, partesDoSelo, renderizarSelos };
