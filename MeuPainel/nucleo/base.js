// nucleo/base.js — peças comuns: rodar programas, normalizar texto
const cp = require("child_process");
const fs = require("fs");
const path = require("path");

const normalizar = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
function rodar(exe, args) {
  return new Promise((ok, falha) => {
    cp.execFile(exe, args, { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (err, out, errOut) => {
      if (err) falha(new Error(`${path.basename(exe)} falhou: ${(errOut || err.message).toString().slice(-400)}`)); else ok(out);
    });
  });
}
// lista "isto = aquilo" (correções do whisper). Linhas com # são comentário.
function lerLista(arq) {
  if (!arq || !fs.existsSync(arq)) return [];
  return fs.readFileSync(arq, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => { const i = l.indexOf("="); return { tokens: normalizar(l.slice(0, i)).split(" ").filter(Boolean), valor: l.slice(i + 1).trim() }; })
    .filter((r) => r.tokens.length && r.valor);
}
// Renderiza a legenda animada. Normal: .mov transparente só dos trechos com fala, cortado em pedaços (um por trecho).
// Prévia: .mp4 pequeno com fundo, pra mostrar o estilo no painel.
// Roda um programa lendo a saída linha a linha enquanto ele trabalha (pra mostrar andamento)
function rodarAoVivo(exe, args, aoLer) {
  return new Promise((ok, falha) => {
    const p = cp.spawn(exe, args, { windowsHide: true });
    let resto = "", fimErro = "";
    const ler = (l) => { try { if (l && aoLer) aoLer(l); } catch (e) { /* ok */ } };
    p.stdout.on("data", (d) => { resto += d; const ls = resto.split(/\r?\n|\r/); resto = ls.pop(); ls.forEach(ler); });
    p.stderr.on("data", (d) => { fimErro = (fimErro + d).slice(-4000); String(d).split(/\r?\n/).forEach(ler); });
    p.on("error", falha);
    p.on("close", (code) => { ler(resto); if (code === 0) ok(); else falha(new Error(path.basename(exe) + " falhou: " + fimErro.slice(-400))); });
  });
}
// Lê as linhas "@hf-progress {...}" do HyperFrames e devolve um texto de andamento com previsão
function acompanhaRender(avisar) {
  const t0 = Date.now();
  let cap0 = null, enc0 = null, ultimoPct = -1, ultimoAviso = 0, ultimoEvento = Date.now(), esperando = false, texto = "";
  const fmtS = (s) => (s >= 60 ? Math.floor(s / 60) + " min " + String(Math.round(s % 60)).padStart(2, "0") + " s" : Math.max(1, Math.round(s)) + " s");
  const ETAPAS = { compile: "preparando", extract_video: "preparando", process_audio: "preparando", start_browsers: "abrindo o navegador",
    capture: "desenhando os quadros", encode: "gravando o vídeo", assemble: "juntando as partes" };
  const ler = (l) => {
    const linha = String(l).trim();
    if (!linha.startsWith("@hf-progress")) {
      if (!esperando && /(waiting|another render|render lock|aguardando)/i.test(linha)) { esperando = true; avisar("  ⏳ esperando outro render terminar (tem um render antigo rodando)…", true); }
      return;
    }
    let j; try { j = JSON.parse(linha.slice(linha.indexOf("{"))); } catch (e) { return; }
    const agora = Date.now(); ultimoEvento = agora;
    let prev = "";
    if (j.code === "capture" && j.total) {
      if (!cap0 && j.done > 0) cap0 = { t: agora, d: j.done };
      if (cap0 && j.done > cap0.d && agora > cap0.t) {
        const porSeg = (j.done - cap0.d) / ((agora - cap0.t) / 1000);
        // falta desenhar o resto + gravar o vídeo (essa etapa vai mais ou menos a 3/4 da velocidade da captura)
        prev = " · faltam ~" + fmtS((j.total - j.done) / porSeg + j.total / (porSeg * 0.75) + 2);
      }
    } else if (j.code === "encode" && j.total) {
      if (!enc0 && j.done > 0) enc0 = { t: agora, d: j.done };
      if (enc0 && j.done > enc0.d && agora > enc0.t) prev = " · faltam ~" + fmtS((j.total - j.done) / ((j.done - enc0.d) / ((agora - enc0.t) / 1000)) + 2);
    }
    if (j.pct === ultimoPct && agora - ultimoAviso < 3000) return;
    ultimoPct = j.pct; ultimoAviso = agora;
    texto = "  render: " + j.pct + "% · " + (ETAPAS[j.code] || j.code) + (j.total ? " (" + j.done + "/" + j.total + ")" : "") + prev + " · " + fmtS((agora - t0) / 1000) + " até agora";
    avisar(texto);
  };
  // chamado de tempos em tempos: avisa se ficou muito tempo sem novidade
  const tick = () => {
    const parado = (Date.now() - ultimoEvento) / 1000;
    if (parado >= 45 && !esperando) avisar((texto || "  render: começando…") + " · sem novidade há " + fmtS(parado) + " (ainda trabalhando)");
  };
  return { ler, tick };
}
// 🔤 texto queimado no b-roll (letreiro, legenda, título) pelo OCR do próprio Windows: 3 quadros por vídeo, com cache
const execA = (bin, args, op = {}) => new Promise((ok) => cp.execFile(bin, args, Object.assign({ windowsHide: true, maxBuffer: 64 << 20, timeout: 120000 }, op), (e, so) => ok(String(so || ""))));
// fundo verde (chroma key): fração de pixels bem verdes num quadro de 24×24 do meio do clipe
const execBuf = (bin, args) => new Promise((ok) => cp.execFile(bin, args, { windowsHide: true, encoding: "buffer", maxBuffer: 1 << 20, timeout: 60000 }, (e, so) => ok(so || Buffer.alloc(0))));

// corta um .mov (ProRes) no quadro exato, sem recodificar. Com -ss/-t no tempo redondo o ffmpeg às vezes pula 1 quadro
// e o pedaço termina com 1 quadro do vizinho (legenda seguinte piscando).
const cortarQuadros = (origem, destino, ini, dur, fps, ffmpeg) => rodar(ffmpeg || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", ((Math.round(ini * fps) + 0.25) / fps).toFixed(5), "-i", origem,
  "-frames:v", String(Math.max(1, Math.round(dur * fps))), "-c", "copy", "-avoid_negative_ts", "make_zero", destino]);

module.exports = { cortarQuadros, normalizar, rodar, rodarAoVivo, acompanhaRender, execA, execBuf, lerLista };
