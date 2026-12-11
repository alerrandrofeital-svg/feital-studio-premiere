// MeuPainel — parte que roda no Node (sem Premiere): áudio, whisper, regras. Dá pra testar fora do Premiere.
const cp = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const normalizar = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();

function rodar(exe, args) {
  return new Promise((ok, falha) => {
    cp.execFile(exe, args, { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (err, out, errOut) => {
      if (err) falha(new Error(`${path.basename(exe)} falhou: ${(errOut || err.message).toString().slice(-400)}`)); else ok(out);
    });
  });
}

// Corta o trecho usado do clipe e transcreve palavra por palavra. Devolve [{palavra, t}] em tempo de linha do tempo.
async function transcreverClipe(clipe, cfg, log) {
  const tmp = path.join(os.tmpdir(), "meupainel"); fs.mkdirSync(tmp, { recursive: true });
  const base = path.join(tmp, "trecho_" + Date.now());
  const dur = Math.max(0.1, clipe.saida - clipe.entrada);
  await rodar(cfg.ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(clipe.entrada), "-t", String(dur), "-i", clipe.midia, "-vn", "-ar", "16000", "-ac", "1", base + ".wav"]);
  log && log(`  áudio extraído (${dur.toFixed(1)} s), transcrevendo…`);
  // DTW: tempo de cada palavra bem mais preciso (testado contra o gabarito da ElevenLabs: erro típico 40 ms x 80–110 ms)
  const nomeModelo = (path.basename(cfg.modelo || "").match(/ggml-(tiny|base|small|medium|large-v3-turbo|large-v3|large-v2|large-v1)/) || [])[1];
  const dtw = { "large-v3-turbo": "large.v3.turbo", "large-v3": "large.v3", "large-v2": "large.v2", "large-v1": "large.v1" }[nomeModelo] || nomeModelo;
  const thr = String(Math.max(2, os.cpus().length - 2));
  if (dtw) {
    try {
      await rodar(cfg.whisper, ["-m", cfg.modelo, "-l", cfg.idioma || "pt", "-dtw", dtw, "-nfa", "-ojf", "-of", base, "-t", thr, "-f", base + ".wav"]);
      const jd = JSON.parse(fs.readFileSync(base + ".json", "utf8"));
      const ws = [];   // junta os tokens em palavras (token que começa com espaço abre palavra nova)
      for (const seg of jd.transcription || []) for (const tk of seg.tokens || []) {
        const tx = String(tk.text || ""); if (!tx || /^\[_?[A-Z]/.test(tx.trim()) || /^\[.*\]$/.test(tx.trim())) continue;
        const td = tk.t_dtw != null && tk.t_dtw >= 0 ? tk.t_dtw / 100 - 0.12 : (tk.offsets ? tk.offsets.from / 1000 : 0);
        const fim = tk.offsets ? tk.offsets.to / 1000 : td + 0.2;
        if (/^\s/.test(tx) || !ws.length) ws.push({ bruto: tx.trim(), t: td, fimTk: fim }); else { const u = ws[ws.length - 1]; u.bruto += tx; u.fimTk = fim; }
      }
      if (ws.length && ws.some((w) => w.t > 0)) {
        try { fs.unlinkSync(base + ".wav"); fs.unlinkSync(base + ".json"); } catch (e) { /* ok */ }
        const pal = [];
        ws.forEach((w, i) => {
          const prox = ws[i + 1], t = Math.max(0, w.t), f = prox ? Math.max(t + 0.08, Math.min(prox.t, w.fimTk + 0.1)) : Math.max(t + 0.2, w.fimTk);
          const nn = normalizar(w.bruto);
          if (!nn) { if (pal.length) pal[pal.length - 1].bruto += w.bruto; return; }   // pontuação solta
          for (const p of nn.split(" ")) pal.push({ palavra: p, bruto: w.bruto, t: +(clipe.inicio + t).toFixed(3), f: +(clipe.inicio + f).toFixed(3), v: 2 });
        });
        return pal;
      }
    } catch (e) { /* sem DTW nessa versão do whisper: cai no modo antigo */ }
  }
  await rodar(cfg.whisper, ["-m", cfg.modelo, "-l", cfg.idioma || "pt", "-ml", "1", "-sow", "-oj", "-of", base, "-t", thr, "-f", base + ".wav"]);
  const j = JSON.parse(fs.readFileSync(base + ".json", "utf8"));
  try { fs.unlinkSync(base + ".wav"); fs.unlinkSync(base + ".json"); } catch (e) { /* ok */ }
  const palavras = [];
  for (const seg of j.transcription || []) {
    const t0 = clipe.inicio + ((seg.offsets && seg.offsets.from != null ? seg.offsets.from : 0) / 1000);
    const t1 = clipe.inicio + ((seg.offsets && seg.offsets.to != null ? seg.offsets.to : 0) / 1000);
    for (const w of String(seg.text).trim().split(/\s+/)) {
      if (!w) continue;
      const n = normalizar(w);
      if (!n) { if (palavras.length) palavras[palavras.length - 1].bruto += w; continue; }   // pontuação solta
      for (const p of n.split(" ")) palavras.push({ palavra: p, bruto: w, t: t0, f: Math.max(t1, t0 + 0.08) });
    }
  }
  return palavras;
}

// regras.txt: "palavra ou frase = arquivo.wav" (linhas com # são comentário)
function lerRegras(pastaSfx) {
  const arq = path.join(pastaSfx, "regras.txt");
  if (!fs.existsSync(arq)) throw new Error(`Não achei ${arq}. Crie esse arquivo (veja o regras-exemplo.txt do painel).`);
  const regras = [];
  for (const linha of fs.readFileSync(arq, "utf8").split(/\r?\n/)) {
    const l = linha.trim(); if (!l || l.startsWith("#") || !l.includes("=")) continue;
    const [chave, arquivo] = l.split("=").map((x) => x.trim());
    const tokens = /^@numero/i.test(chave) ? ["@numero"] : normalizar(chave).split(" ").filter(Boolean);
    if (!tokens.length || !arquivo) continue;
    regras.push({ chave, tokens, arquivo: path.isAbsolute(arquivo) ? arquivo : path.join(pastaSfx, arquivo) });
  }
  return regras;
}

// "@numero" nas regras: qualquer número falado (dígitos ou por extenso) e valores em reais/porcentagem
const NUMEROS = new Set(("dois tres quatro cinco seis sete oito nove dez onze doze quinze vinte trinta quarenta cinquenta sessenta setenta oitenta noventa " +
  "cem cento duzentos trezentos quinhentos mil milhao milhoes reais real porcento metade dobro triplo").split(" "));
const ehNumero = (w) => /\d/.test(w) || NUMEROS.has(w);

// Procura cada regra na sequência de palavras; frases mais longas têm prioridade
function casarRegras(palavras, regras, intervalo = 0.8) {
  const ordem = [...regras].sort((a, b) => b.tokens.length - a.tokens.length);
  const achados = [];
  for (let i = 0; i < palavras.length; i++) {
    for (const r of ordem) {
      if (r.tokens.every((tk, k) => palavras[i + k] && (tk === "@numero" ? ehNumero(palavras[i + k].palavra) : palavras[i + k].palavra === tk))) { achados.push({ t: palavras[i].t, arquivo: r.arquivo, chave: r.chave }); break; }
    }
  }
  achados.sort((a, b) => a.t - b.t);
  const final = []; let ultimo = -1e9;
  for (const a of achados) if (a.t - ultimo >= intervalo) { final.push(a); ultimo = a.t; }
  return { final, descartados: achados.length - final.length };
}

// Escolhe o som de um marcador: nome do marcador = começo do nome do arquivo; senão, sorteia
function somDoMarcador(nome, pastaSfx) {
  const arquivos = fs.readdirSync(pastaSfx).filter((f) => /\.(wav|mp3|aif|aiff|m4a)$/i.test(f));
  if (!arquivos.length) throw new Error("A pasta de SFX não tem arquivos de áudio.");
  const n = normalizar(nome);
  const achado = n && arquivos.find((f) => normalizar(path.parse(f).name).startsWith(n));
  return { arquivo: path.join(pastaSfx, achado || arquivos[Math.floor(Math.random() * arquivos.length)]), sorteado: !achado };
}

// ---------------- legendas ----------------
const PALAVROES = ["porra", "caralho", "merda", "puta", "puto", "foda", "foder", "fodase", "fodido", "fodeu", "cacete", "buceta", "bosta", "cu", "arrombado", "desgraca", "pqp", "vsf", "fdp", "babaca"];
const ehPalavrao = (n) => PALAVROES.includes(n) || /^(porr|fod|caralh|merd)/.test(n);

// lista "isto = aquilo" (correções do whisper). Linhas com # são comentário.
function lerLista(arq) {
  if (!arq || !fs.existsSync(arq)) return [];
  return fs.readFileSync(arq, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => { const i = l.indexOf("="); return { tokens: normalizar(l.slice(0, i)).split(" ").filter(Boolean), valor: l.slice(i + 1).trim() }; })
    .filter((r) => r.tokens.length && r.valor);
}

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
  const dir = path.join(__dirname, "legendas", "estilos");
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
  const dirMotor = path.join(__dirname, "legendas");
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
async function renderizarLegenda({ palavras, estilo, largura, altura, fps, dur, pasta, cfg, log, previa = false, progresso = null, perso = null, leve = "completo", limites = null }) {
  const dirMotor = path.join(__dirname, "legendas");
  const job = path.join(pasta, previa ? "render-previa-" + estilo : "render"); fs.mkdirSync(job, { recursive: true });
  const E = JSON.parse(fs.readFileSync(path.join(dirMotor, "estilos", estilo + ".json"), "utf8"));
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
  const trechos = previa ? [{ ini: 0, dur, off: 0 }] : trechosDeFala(palavras, fpsR, 0.15, 0.95, 0.7, dur, limites);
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
<div id="root" data-composition-id="main" data-start="0" data-duration="${D}" data-width="${W}" data-height="${H}"><div id="leg" data-layout-allow-overflow></div></div>
<script src="dados.js"></script><script src="motor.js"></script>
<script>window.__timelines = window.__timelines || {}; const tl = gsap.timeline({ paused: true }); tl.to({}, { duration: ${D} }, 0); window.__timelines["main"] = tl;</script>
</body></html>`);
  const id = Date.now().toString(36);
  const bruto = path.join(pasta, previa ? estilo + ".mp4" : "legenda-" + estilo + "-" + id + "-tudo.mov");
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
    const arq = path.join(pasta, `legenda-${estilo}-${id}-${String(i + 1).padStart(3, "0")}.mov`);
    await rodar(cfg.ffmpeg || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", t.off.toFixed(4), "-i", bruto, "-t", t.dur.toFixed(4), "-c", "copy", arq]);
    pecas.push({ arquivo: arq, t: t.ini, ajuste });
  }
  try { fs.unlinkSync(bruto); } catch (e) { /* ok */ }
  return pecas;
}

// ---------------- b-roll automático ----------------
// Divide a fala em trechos de ~2 a 4,5 s, quebrando nas frases. Cada trecho vira um b-roll.
function trechosBroll(palavras, { min = 2.0, max = 4.5, pausa = 0.8 } = {}) {
  const tr = []; let g = [];
  const fecha = (prox) => {
    if (!g.length) return;
    const ini = g[0].t, fim = prox && prox.t - g[g.length - 1].f < pausa ? prox.t : g[g.length - 1].f + 0.3;
    tr.push({ ini, fim, texto: g.map((p) => p.bruto).join(" ").replace(/\s+/g, " ").trim() }); g = [];
  };
  palavras.forEach((p, i) => {
    g.push(p);
    const prox = palavras[i + 1], dur = p.f - g[0].t;
    const pontua = /[.!?…]$/.test(p.bruto) || (/[,;:]$/.test(p.bruto) && dur >= min);
    if (!prox || prox.t - p.f > pausa || (pontua && dur >= min) || dur >= max) fecha(prox);
  });
  // trecho curto demais: junta com o anterior (se ficar até ~6 s)
  const out = [];
  for (const t of tr) {
    const u = out[out.length - 1];
    if (u && t.fim - t.ini < 1.3 && t.fim - u.ini <= 6 && t.ini - u.fim < 0.5) { u.fim = t.fim; u.texto += " " + t.texto; }
    else out.push({ ...t });
  }
  return out.map((t) => ({ ...t, ini: +t.ini.toFixed(3), fim: +t.fim.toFixed(3), dur: +(t.fim - t.ini).toFixed(3) }));
}

// Tira as palavras "vazias" da frase pra a busca focar no que dá pra ver
const VAZIAS = new Set(("a o as os um uma uns umas de do da dos das em no na nos nas por pra pro pras pros para com sem sob sobre que se e ou mas " +
  "eu tu ele ela nos vos eles elas voce voces me te lhe nos vos lhes meu minha meus minhas seu sua seus suas teu tua dele dela isso isto aquilo esse essa este esta aquele aquela " +
  "ja nao sim tambem so muito muita muitos muitas mais menos bem tao tudo nada todo toda todos todas algum alguma ai aqui ali la entao quando onde como porque pois ate " +
  "ser estar ter haver ir vai vou vem foi era sao esta estao tem tinha fica ficou faz fez fazer pode posso precisa deve olha sabe ne ta tipo coisa coisas gente cara " +
  "assim agora hoje ainda depois antes sempre nunca vez vezes dia mesmo mesma outro outra qualquer cada uns " +
  "escuta quem ouviu falar pior explico espera pouquinho tanto comecou chamada continua jeito conta").split(" "));
function consultaDe(texto) {
  const ws = normalizar(texto).split(" ").filter((w) => w.length > 2 && !VAZIAS.has(w) && !/^\d+$/.test(w));
  return ws.slice(0, 7).join(" ") || normalizar(texto);
}

// Dicionário de ideias: "gatilho, gatilho = busca" — quando a frase tem um gatilho, a busca vira a imagem que a ideia pede
function lerIdeias(arq) {
  if (!arq || !fs.existsSync(arq)) return [];
  return fs.readFileSync(arq, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => { const i = l.indexOf("="); return { gatilhos: l.slice(0, i).split(",").map((g) => normalizar(g)).filter(Boolean), busca: l.slice(i + 1).trim() }; })
    .filter((r) => r.gatilhos.length && r.busca);
}
function ideiaPara(texto, ideias, k = 0) {
  // vale o gatilho mais específico (mais longo); se a busca tiver variações separadas por vírgula, alterna entre elas
  const t = ' ' + normalizar(texto) + ' ';
  let melhor = null, tam = 0;
  for (const r of ideias) for (const g of r.gatilhos) if (g.length > tam && t.includes(' ' + g + ' ')) { melhor = r; tam = g.length; }
  if (!melhor) return '';
  const [busca, pasta] = melhor.busca.split("@").map((v) => v.trim());
  const vs = busca.split(',').map((v) => v.trim()).filter(Boolean);
  return { q: vs[k % vs.length], pasta: pasta || "" };
}

// ---------------- corte de silêncio e de takes repetidos ----------------
// palavras (tempo da sequência) + clipes da V1/A1 → o que fica, em tempo da mídia de cada clipe
// O whisper "estica" as palavras por cima das pausas, então o silêncio é medido no próprio áudio (FFmpeg silencedetect).
// Devolve [[ini, fim], ...] em tempo da sequência, só pausas de pelo menos minDur.
function detectarSilencios(clipe, cfg, { ruido = -35, minDur = 0.25 } = {}) {
  return new Promise((ok, falha) => {
    const dur = Math.max(0.1, clipe.saida - clipe.entrada);
    const args = ["-hide_banner", "-nostats", "-ss", String(clipe.entrada), "-t", String(dur), "-i", clipe.midia, "-vn", "-af", "silencedetect=noise=" + ruido + "dB:d=" + minDur, "-f", "null", "-"];
    cp.execFile(cfg.ffmpeg || "ffmpeg", args, { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (err, out, errOut) => {
      if (err) return falha(new Error("ffmpeg (silêncio) falhou: " + String(errOut || err.message).slice(-300)));
      const sil = []; let a = null;
      for (const l of String(errOut).split(/\r?\n/)) {
        let m = l.match(/silence_start: (-?[0-9.]+)/); if (m) a = Math.max(0, parseFloat(m[1]));
        m = l.match(/silence_end: ([0-9.]+)/); if (m && a != null) { sil.push([clipe.inicio + a, clipe.inicio + parseFloat(m[1])]); a = null; }
      }
      if (a != null) sil.push([clipe.inicio + a, clipe.inicio + dur]);
      ok(sil);
    });
  });
}

// Divide o clipe em blocos de fala (entre pausas) e transcreve cada um separado, numa rodada só do whisper.
// Devolve [{ini, fim, texto, palavras:[norm]}] em tempo da sequência.
async function transcreverBlocos(clipe, silencios, cfg, { pausa = 0.45 } = {}) {
  const tmp = path.join(os.tmpdir(), "meupainel", "blocos_" + Date.now()); fs.mkdirSync(tmp, { recursive: true });
  const cortes = silencios.filter(([a, b]) => b - a >= pausa);
  const blocos = []; let ini = clipe.inicio;
  for (const [a, b] of cortes) { if (a - ini > 0.25) blocos.push({ ini, fim: a }); ini = b; }
  if (clipe.fim - ini > 0.25) blocos.push({ ini, fim: clipe.fim });
  const arqs = [];
  for (const [i, b] of blocos.entries()) {
    const arq = path.join(tmp, "b" + String(i).padStart(3, "0") + ".wav");
    await rodar(cfg.ffmpeg || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(clipe.entrada + (b.ini - clipe.inicio)), "-t", String(b.fim - b.ini), "-i", clipe.midia, "-vn", "-ar", "16000", "-ac", "1", arq]);
    arqs.push(arq);
  }
  if (arqs.length) await rodar(cfg.whisper, ["-m", cfg.modelo, "-l", cfg.idioma || "pt", "-nt", "-otxt", "-t", String(Math.max(2, os.cpus().length - 2)), ...arqs]);
  for (const [i, b] of blocos.entries()) {
    let t = ""; try { t = fs.readFileSync(arqs[i] + ".txt", "utf8").replace(/\s+/g, " ").trim(); } catch (e) {}
    b.texto = t; b.palavras = normalizar(t).split(" ").filter(Boolean);
  }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  return blocos.filter((b) => b.palavras.length);
}

// Frases: quebra na pontuação ou quando tem uma pausa de verdade (>= 0,6 s) entre duas palavras
function frasesDe(palavras, silencios = []) {
  const pausas = silencios.filter(([a, b]) => b - a >= 0.6).map(([a, b]) => (a + b) / 2);
  const fr = []; let g = [];
  palavras.forEach((p, i) => {
    g.push(p); const prox = palavras[i + 1];
    const temPausa = prox && pausas.some((m) => m > p.t && m < prox.t);
    if (!prox || /[.!?…]$/.test(p.bruto) || temPausa || prox.t - p.f > 1.0) { fr.push(g); g = []; }
  });
  return fr;
}
function repeteTake(a, b) {
  // a = frase anterior, b = a seguinte: "a" é um take descartado se "b" recomeça a mesma fala
  const A = a.map((p) => (typeof p === "string" ? p : p.palavra)), B = b.map((p) => (typeof p === "string" ? p : p.palavra));
  if (!A.length || !B.length) return false;
  const k = Math.min(3, A.length, B.length);
  const comecoIgual = k >= 2 && A.slice(0, k).join(" ") === B.slice(0, k).join(" ");
  const sb = new Set(B), comuns = A.filter((w) => sb.has(w)).length;
  const fragmento = A.length <= 5 && A.every((w, i) => B[i] === w);           // começou, errou e recomeçou
  return fragmento || (comecoIgual && comuns / A.length >= 0.5) || (A.length >= 4 && comuns / A.length >= 0.8);
}
// tira de cada intervalo os pedaços de "corta"
function subtrair(iv, corta) {
  let r = iv.map((x) => x.slice());
  for (const [a, b] of corta) {
    const n = [];
    for (const [x, y] of r) {
      if (b <= x || a >= y) { n.push([x, y]); continue; }
      if (a > x) n.push([x, a]);
      if (b < y) n.push([b, y]);
    }
    r = n;
  }
  return r.filter(([x, y]) => y - x > 0.05);
}
function planoDeCorte(palavras, clipes, { silencios = [], blocos = null, limiar = 0.45, folga = 0.12, takes = true, desligados = [], marcas = [] } = {}) {
  const tiradas = [];
  if (blocos && blocos.length) blocos.forEach((f, i) => {
    const prox = blocos[i + 1], prox2 = blocos[i + 2];
    const viaProx = prox && repeteTake(f.palavras, prox.palavras), viaProx2 = !viaProx && prox2 && f.palavras.length <= 6 && repeteTake(f.palavras, prox2.palavras);
    if (!takes || !(viaProx || viaProx2)) return;
    const id = f.ini.toFixed(2);
    if (!desligados.includes(id)) tiradas.push({ id, t: f.ini, f: (viaProx ? prox : blocos[i + 1]).ini, texto: f.texto });
  });
  const frases = blocos && blocos.length ? [] : frasesDe(palavras, silencios);
  frases.forEach((f, i) => {
    const prox = frases[i + 1], prox2 = frases[i + 2];
    const viaProx = prox && repeteTake(f, prox), viaProx2 = !viaProx && prox2 && f.length <= 6 && repeteTake(f, prox2);
    if (!takes || !(viaProx || viaProx2)) return;
    const id = f[0].t.toFixed(2);
    if (desligados.includes(id)) return;
    // tira do começo do take errado até o começo da frase seguinte (o whisper erra o fim das palavras)
    const ate = prox ? prox[0].t : f[f.length - 1].f;
    tiradas.push({ id, t: f[0].t, f: ate, texto: f.map((p) => p.bruto).join(" ") });
  });
  // o que fica: cada clipe inteiro, menos as pausas longas (deixando um respiro) e menos os takes tirados
  const corta = silencios.filter(([a, b]) => b - a >= limiar).map(([a, b]) => [a + folga, b - folga]).filter(([a, b]) => b > a);
  for (const t of tiradas) corta.push([t.t - 0.05, t.f - 0.05]);
  for (const m of marcas) corta.push([m.t - 0.06, m.f + 0.1]);   // "hook 1", "hook 2", "corpo" falados
  corta.sort((x, y) => x[0] - y[0]);
  const manter = [];
  clipes.forEach((c, idx) => {
    for (const [x, y] of subtrair([[c.inicio, c.fim]], corta).filter(([x, y]) => y - x >= 0.2)) manter.push({ clipe: idx, ini: +(c.entrada + (x - c.inicio)).toFixed(3), fim: +(c.entrada + (y - c.inicio)).toFixed(3), t: x });
  });
  manter.sort((a, b) => a.t - b.t);
  const durAntes = clipes.reduce((s, c) => s + (c.fim - c.inicio), 0);
  const durDepois = manter.reduce((s, m) => s + (m.fim - m.ini), 0);
  const pausas = corta.length - tiradas.length;
  return { manter, tiradas, durAntes, durDepois, pausas };
}

// ---------------- trilha que abaixa sob a voz (ducking) ----------------
// Monta a voz da V1/A1 (clipes nos tempos da sequência), repete/corta a música até "dur",
// e comprime a música guiada pela voz. Sai um .wav pronto pra entrar numa trilha de áudio em 0 s.
async function trilhaComDucking({ clipes, musica, dur, saida, cfg, volume = 0.22, inicioMusica = 0, abaixar = 10, abaixo = 16 }) {
  const ff = cfg.ffmpeg || "ffmpeg";
  const usados = clipes.filter((c) => c.midia && fs.existsSync(c.midia));
  if (!usados.length) throw new Error("Nenhum clipe com mídia na V1/A1 pra servir de voz.");
  const midias = [...new Set(usados.map((c) => c.midia))];
  const ins = []; midias.forEach((m) => ins.push("-i", m));
  ins.push("-stream_loop", "-1", "-ss", String(inicioMusica), "-i", musica);
  const iMus = midias.length;
  let fc = "";
  const voz = usados.map((c, k) => {
    const i = midias.indexOf(c.midia);
    fc += "[" + i + ":a]atrim=" + c.entrada.toFixed(3) + ":" + c.saida.toFixed(3) + ",asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,adelay=" + Math.round(c.inicio * 1000) + ":all=1[v" + k + "];";
    return "[v" + k + "]";
  });
  // 1) monta a voz-guia num arquivo e mede o volume médio dela
  const guiaArq = saida.replace(/\.wav$/i, "") + "-guia.wav";
  await rodar(ff, ["-hide_banner", "-loglevel", "error", "-y", ...midias.flatMap((m) => ["-i", m]), "-filter_complex",
    fc + voz.join("") + "amix=inputs=" + voz.length + ":normalize=0:dropout_transition=0,apad,atrim=0:" + dur.toFixed(3) + "[g]", "-map", "[g]", "-c:a", "pcm_s16le", guiaArq]);
  const med = await new Promise((ok) => {
    const p = require("child_process").spawn(ff, ["-hide_banner", "-i", guiaArq, "-af", "volumedetect", "-f", "null", "-"]);
    let t = ""; p.stderr.on("data", (d) => (t += d)); p.on("close", () => { const m = /mean_volume:\s*(-?[\d.]+)/.exec(t); ok(m ? parseFloat(m[1]) : -20); });
  });
  // 2) onde tem fala (pausas medidas na própria voz)
  const silTxt = await new Promise((ok) => {
    const p = require("child_process").spawn(ff, ["-hide_banner", "-i", guiaArq, "-af", "silencedetect=n=" + Math.min(-45, med - 14).toFixed(0) + "dB:d=0.35", "-f", "null", "-"]);
    let t = ""; p.stderr.on("data", (d) => (t += d)); p.on("close", () => ok(t));
  });
  const sil = []; let ab = null;
  for (const l of silTxt.split(/\r?\n/)) {
    let m = /silence_start: (-?[0-9.]+)/.exec(l); if (m) ab = Math.max(0, parseFloat(m[1]));
    m = /silence_end: ([0-9.]+)/.exec(l); if (m && ab != null) { sil.push([ab, parseFloat(m[1])]); ab = null; }
  }
  if (ab != null) sil.push([ab, dur]);
  let falas = [], cur = 0;
  for (const [a, b] of sil) { if (a > cur) falas.push([cur, a]); cur = b; }
  if (cur < dur) falas.push([cur, dur]);
  const juntas = [];
  for (const f of falas) { const u = juntas[juntas.length - 1]; if (u && f[0] - u[1] < 0.8) u[1] = f[1]; else juntas.push(f.slice()); }
  falas = juntas.filter((f) => f[1] - f[0] >= 0.3).map((f) => [+f[0].toFixed(3), +f[1].toFixed(3)]);
  // 3) volume da música em relação à voz: livre = voz - 6 dB; sob a fala os pontos de volume abaixam mais "abaixar" dB
  const medMus = await new Promise((ok) => {
    const p = require("child_process").spawn(ff, ["-hide_banner", "-ss", String(inicioMusica), "-t", dur.toFixed(3), "-i", musica, "-af", "volumedetect", "-f", "null", "-"]);
    let t = ""; p.stderr.on("data", (d) => (t += d)); p.on("close", () => { const m = /mean_volume:\s*(-?[\d.]+)/.exec(t); ok(m ? parseFloat(m[1]) : -20); });
  });
  // volume constante: a música fica "abaixo" dB (LU) abaixo da voz do começo ao fim (sem pontos de volume)
  const lVoz = (await medirLoudness(guiaArq, cfg)).I, lMus = (await medirLoudness(musica, cfg, { ini: inicioMusica, dur })).I;
  const ganhoMus = isFinite(lVoz) && isFinite(lMus) ? Math.max(-40, Math.min(20, lVoz - abaixo - lMus)) : Math.max(-40, Math.min(20, med - abaixo - medMus));
  const fc2 = "[0:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:" + dur.toFixed(3) + ",volume=" + ganhoMus.toFixed(1) + "dB,afade=t=in:d=1,afade=t=out:st=" + Math.max(0, dur - 2.5).toFixed(2) + ":d=2.5[a]";
  await rodar(ff, ["-hide_banner", "-loglevel", "error", "-y", "-stream_loop", "-1", "-ss", String(inicioMusica), "-i", musica, "-filter_complex", fc2, "-map", "[a]", "-t", dur.toFixed(3), "-c:a", "pcm_s16le", saida]);
  try { fs.unlinkSync(guiaArq); } catch (e) {}
  return { saida, falas, vozDb: med, abaixar };
}

// Junta os pedaços que ficam no corte (tempo da mídia de cada clipe) num .wav só, na ordem. Devolve a duração.
async function audioDosPedacos(pedacos, clipes, saida, cfg) {
  const midias = [...new Set(pedacos.map((m) => clipes[m.clipe].midia))];
  const ins = []; midias.forEach((m) => ins.push("-i", m));
  let fc = "", dur = 0;
  const lbl = [];
  pedacos.forEach((m, k) => {
    const i = midias.indexOf(clipes[m.clipe].midia);
    if (m.t != null && m.t > dur + 0.01) {   // espaço vazio antes do pedaço (entre um criativo e outro)
      fc += "aevalsrc=0:s=48000:d=" + (m.t - dur).toFixed(3) + ",aformat=channel_layouts=mono[s" + k + "];";
      lbl.push("[s" + k + "]"); dur = m.t;
    }
    dur += m.fim - m.ini;
    fc += "[" + i + ":a]atrim=" + m.ini.toFixed(3) + ":" + m.fim.toFixed(3) + ",asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=mono[p" + k + "];";
    lbl.push("[p" + k + "]");
  });
  fc += lbl.join("") + "concat=n=" + lbl.length + ":v=0:a=1[a]";
  const codec = /\.mp3$/i.test(saida) ? ["-c:a", "libmp3lame", "-q:a", "2"] : ["-c:a", "pcm_s16le"];
  await rodar(cfg.ffmpeg || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...ins, "-filter_complex", fc, "-map", "[a]", ...codec, saida]);
  return dur;
}

// ---------------- punch-in ----------------
// Devolve [{t, m}] (tempo da sequência, multiplicador da escala). m = 1 é o enquadramento normal.
// alternado: alterna normal/fechado a cada frase (sem trocar antes de "minIntervalo")
// impacto: fecha nas frases com palavra-chave ou número e volta na frase seguinte
function eventosPunchin(palavras, { estilo = "alternado", forca = 0.12, chaves = [], minIntervalo = 2.0 } = {}) {
  const frases = frasesDe(palavras);
  const z = 1 + forca, ev = [{ t: 0, m: 1 }];
  if (estilo === "alternado") {
    let m = 1, ultimo = 0;
    for (const f of frases) {
      if (f[0].t - ultimo < minIntervalo) continue;
      m = m === 1 ? z : 1; ev.push({ t: +f[0].t.toFixed(3), m }); ultimo = f[0].t;
    }
  } else {
    const ch = new Set(chaves.map((c) => normalizar(c)).filter(Boolean));
    let ultimo = -1e9;
    frases.forEach((f, i) => {
      const alvo = f.find((p) => ch.has(p.palavra) || /\d/.test(p.palavra) || /!$/.test(p.bruto));
      if (!alvo || alvo.t - ultimo < minIntervalo + 1) return;
      ev.push({ t: +alvo.t.toFixed(3), m: z });
      const volta = frases[i + 1] ? frases[i + 1][0].t : f[f.length - 1].f + 0.5;
      ev.push({ t: +Math.min(volta, alvo.t + 3).toFixed(3), m: 1 });
      ultimo = alvo.t;
    });
  }
  return ev;
}

// pontos de volume da música: sobe nas pausas, abaixa "abaixar" dB onde tem fala
function chavesDucking(falas, abaixar = 10, dur = 0) {
  // Nunca dois pontos no mesmo instante: o segundo apagava o primeiro e o Premiere fazia uma rampa
  // lenta do começo ao fim (a música "subindo" ao longo do criativo). No mesmo instante fica o mais baixo.
  const fim = dur || Infinity, k = [];
  const poe = (t, db) => {
    t = +Math.max(0, Math.min(t, fim)).toFixed(3);
    const u = k[k.length - 1];
    if (u && t <= u.t + 0.02) { u.db = Math.min(u.db, db); return; }
    k.push({ t, db });
  };
  for (const [a, b] of falas) {
    const desce = a - 0.2, sobe = b + 0.4, u = k[k.length - 1];
    if (u && u.db === 0 && desce <= u.t + 0.05) k.pop();   // pausa curta demais: continua abaixado
    else if (desce > 0.02) poe(desce, 0);
    poe(Math.max(0, a), -abaixar);
    poe(b, -abaixar);
    if (sobe < fim - 0.02) poe(sobe, 0);                    // fala até o fim do vídeo: a música fica baixa até o fim (sem subir)
  }
  if (k.length && k[0].t > 0.02) k.unshift({ t: 0, db: 0 });
  return k;
}

// Agrupa clipes da linha do tempo em blocos (um por criativo): espaço >= minEspaco separa os blocos
function blocosDeClipes(clipes, minEspaco = 1.0) {
  const ord = clipes.map((c, i) => ({ ...c, i })).sort((a, b) => a.inicio - b.inicio), out = [];
  for (const c of ord) {
    const u = out[out.length - 1];
    if (u && c.inicio - u.fim < minEspaco) { u.fim = Math.max(u.fim, c.fim); u.clipes.push(c.i); }
    else out.push({ ini: c.inicio, fim: c.fim, clipes: [c.i] });
  }
  return out;
}
// Onde cada pedaço do corte vai: cada criativo continua no lugar onde começava (ou logo depois do anterior,
// com pelo menos "espaco" s de folga). Devolve os pedaços com t (início na sequência nova).
function posicionarPedacos(manter, clipes, { espaco = 2.0, fps = 30 } = {}) {
  const q = (x) => Math.round(x * fps) / fps, blocos = blocosDeClipes(clipes);
  const doBloco = (ci) => blocos.findIndex((b) => b.clipes.includes(ci));
  let cursor = 0, blocoAtual = -1;
  return manter.map((m) => {
    const b = doBloco(m.clipe);
    if (b !== blocoAtual) { cursor = blocoAtual < 0 ? q(blocos[b].ini) : q(Math.max(blocos[b].ini, cursor + espaco)); blocoAtual = b; }
    const t = cursor; cursor = q(cursor + (m.fim - m.ini));
    return { ...m, t, t0: m.t };
  });
}

// ---------------- avatar (HeyGen) ----------------
// Marcações faladas no áudio: "hook 1", "hook 2"... e "corpo" sozinho. Devolve [{secao, t, f}].
const PAL_HOOK = new Set(["hook", "huk", "hooke", "hoke", "rook", "ruk", "rock"]);
const NUM_HOOK = { um: 1, uma: 1, "1": 1, dois: 2, duas: 2, "2": 2, tres: 3, "3": 3, quatro: 4, "4": 4, cinco: 5, "5": 5 };
function marcasDeSecao(palavras) {
  const out = [];
  for (let i = 0; i < palavras.length; i++) {
    const p = palavras[i], w = p.palavra, nx = palavras[i + 1], ant = palavras[i - 1];
    const junto = /^(hook|huk|rook|ruk|rock)(\d)$/.exec(w);
    if (junto) { out.push({ secao: "H" + junto[2], t: p.t, f: p.f }); continue; }
    if (PAL_HOOK.has(w) && nx && NUM_HOOK[nx.palavra] != null && nx.t - p.f < 0.8) { out.push({ secao: "H" + NUM_HOOK[nx.palavra], t: p.t, f: nx.f }); i++; continue; }
    if (w === "corpo" && (!ant || p.t - ant.f > 0.35) && (!nx || nx.t - p.f > 0.35)) out.push({ secao: "corpo", t: p.t, f: p.f });
  }
  return out;
}

// Frases em que o avatar aparece: quando a pessoa fala de si, fala com quem assiste ou chama pra ação.
// Escolhe pelo contexto (não por número fixo), até "cobertura" do tempo de fala de cada criativo.
const AV_SI = ["eu", "me", "mim", "meu", "minha", "meus", "minhas", "comigo"];
const AV_VOCE = ["voce", "voces", "te", "ti", "contigo", "seu", "sua", "seus", "suas", "olha", "escuta", "imagina", "repara", "sabia"];
const AV_VOCE_FR = ["presta atencao", "deixa eu", "vou te", "quero te", "vem comigo", "fica ate o final", "se voce", "pra voce"];
const AV_CTA = ["clique", "clica", "toque", "toca", "link", "garanta", "garante", "aproveite", "aproveita", "compre", "botao", "saiba mais", "agora mesmo", "peca o seu", "pede o seu", "garantir"];
function trechosAvatar(palavras, { secoes = [], blocos = [], cobertura = 0.45 } = {}) {
  const inicios = secoes.map((s) => s.t).sort((a, b) => a - b);
  const secaoEm = (t) => { let s = secoes.length ? "corpo" : ""; for (const x of [...secoes].sort((a, b) => a.t - b.t)) if (x.t <= t + 0.01) s = x.secao; return s; };
  const blocoEm = (t) => { const i = blocos.findIndex((b) => t >= b.ini - 0.05 && t < b.fim + 0.05); return i < 0 ? 0 : i; };
  // frases, quebrando também onde começa uma seção
  const frases = [];
  // frases curtas: quebra no ponto, na vírgula (se já tem 1,5 s), em pausa > 0,5 s ou a cada ~7 s
  const curtas = []; let gg = [];
  palavras.forEach((p, i) => {
    gg.push(p); const prox = palavras[i + 1], dur = p.f - gg[0].t;
    if (!prox || /[.!?…]$/.test(p.bruto) || (/[,;:]$/.test(p.bruto) && dur >= 1.5) || prox.t - p.f > 0.5 || dur >= 7) { curtas.push(gg); gg = []; }
  });
  for (const f of curtas) {
    let g = [];
    for (const p of f) { if (g.length && inicios.some((t) => t > g[g.length - 1].t && t <= p.t + 0.01)) { frases.push(g); g = []; } g.push(p); }
    if (g.length) frases.push(g);
  }
  const lista = frases.map((f) => {
    const ws = f.map((p) => p.palavra), txt = " " + ws.join(" ") + " ";
    const si = ws.filter((w) => AV_SI.includes(w)).length;
    const voce = ws.filter((w) => AV_VOCE.includes(w)).length + AV_VOCE_FR.filter((x) => txt.includes(" " + x + " ")).length;
    const cta = AV_CTA.filter((x) => txt.includes(" " + x + " ")).length;
    const motivo = cta ? "chamada" : voce ? "fala com você" : si ? "fala de si" : "";
    return { ini: f[0].t, fim: f[f.length - 1].f, texto: f.map((p) => p.bruto).join(" ").replace(/\s+/g, " ").trim(), secao: secaoEm(f[0].t), bloco: blocoEm(f[0].t),
      pontos: si + voce * 2 + cta * 3, motivo, marcado: false };
  });
  // por criativo: as frases com mais pontos até a cobertura (o melhor trecho entra mesmo passando)
  const nb = Math.max(1, ...lista.map((x) => x.bloco + 1));
  for (let b = 0; b < nb; b++) {
    const fr = lista.filter((x) => x.bloco === b), total = fr.reduce((s, x) => s + x.fim - x.ini, 0);
    let usado = 0;
    for (const x of fr.filter((x) => x.pontos > 0).sort((a, c) => c.pontos - a.pontos || a.ini - c.ini)) {
      const d = x.fim - x.ini;
      if (usado > 0 && usado + d > total * cobertura) continue;
      x.marcado = true; usado += d;
    }
  }
  return lista;
}
// Junta frases marcadas vizinhas num trecho só (com uma folguinha) — é o que vira avatar.
function segmentosAvatar(lista, { antes = 0.08, depois = 0.15 } = {}) {
  const segs = [];
  lista.forEach((x, i) => {
    if (!x.marcado) return;
    const u = segs[segs.length - 1], ant = lista[i - 1];
    if (u && ant && ant.marcado && ant.bloco === x.bloco && ant.secao === x.secao && x.ini - u.fim < 0.6) { u.fim = x.fim; u.texto += " " + x.texto; return; }
    segs.push({ ini: x.ini, fim: x.fim, texto: x.texto, secao: x.secao, bloco: x.bloco });
  });
  return segs.map((s) => {
    const i = lista.findIndex((x) => x.ini >= s.fim - 0.001), prox = lista.find((x) => x.ini >= s.fim + 0.001);
    const antes2 = lista.filter((x) => x.fim <= s.ini + 0.001).pop();
    return { ...s, ini: +Math.max(antes2 ? antes2.fim : 0, s.ini - antes).toFixed(3), fim: +Math.min(prox ? prox.ini : s.fim + depois, s.fim + depois).toFixed(3) };
  });
}

// Junta os clipes rosa colados (só emendas do corte entre eles) em blocos: [{ini, fim, clipes:[i...]}]
function blocosRosa(clipes, juntarAte = 0.15) {
  const ord = clipes.map((c, i) => ({ ...c, i })).sort((a, b) => a.inicio - b.inicio), out = [];
  for (const c of ord) {
    const u = out[out.length - 1];
    if (u && c.inicio - u.fim <= juntarAte) { u.fim = Math.max(u.fim, c.fim); u.clipes.push(c.i); }
    else out.push({ ini: c.inicio, fim: c.fim, clipes: [c.i] });
  }
  return out;
}

// Recorta os trechos de b-roll pra caberem só nos intervalos permitidos ([[ini, fim], ...]).
// Cada trecho fica com o maior pedaço permitido; some se sobrar menos que minDur.
function limitarTrechos(trechos, permitidos, minDur = 1.0) {
  const iv = [...permitidos].sort((a, b) => a[0] - b[0]), juntos = [];
  for (const [a, b] of iv) { const u = juntos[juntos.length - 1]; if (u && a - u[1] <= 0.06) u[1] = Math.max(u[1], b); else juntos.push([a, b]); }
  const out = [];
  for (const t of trechos) {
    let melhor = null;
    for (const [a, b] of juntos) { const x = Math.max(a, t.ini), y = Math.min(b, t.fim); if (y - x > 0 && (!melhor || y - x > melhor[1] - melhor[0])) melhor = [x, y]; }
    if (melhor && melhor[1] - melhor[0] >= minDur) out.push({ ...t, ini: +melhor[0].toFixed(3), fim: +melhor[1].toFixed(3), dur: +(melhor[1] - melhor[0]).toFixed(3), cortado: melhor[0] > t.ini + 0.01 || melhor[1] < t.fim - 0.01 });
  }
  return out;
}

// ---------------- nível de áudio (sem animar nada: só ganho fixo) ----------------
// Mede a loudness: I = integrada (LUFS), M = maior momentânea (LUFS)
function medirLoudness(arq, cfg = {}, { ini = 0, dur = 0 } = {}) {
  return new Promise((ok) => {
    const a = ["-hide_banner", "-nostats"]; if (ini) a.push("-ss", String(ini)); if (dur) a.push("-t", String(dur));
    a.push("-i", arq, "-af", "ebur128=framelog=info", "-f", "null", "-");
    const p = cp.spawn(cfg.ffmpeg || "ffmpeg", a, { windowsHide: true }); let t = "";
    p.stderr.on("data", (d) => (t += d)); p.on("error", () => ok({ I: NaN, M: NaN }));
    p.on("close", () => {
      const is = [...t.matchAll(/I:\s+(-?[\d.]+) LUFS/g)], I = is.length ? parseFloat(is[is.length - 1][1]) : NaN;
      let M = -Infinity; for (const m of t.matchAll(/ M:\s*(-?[\d.]+)/g)) M = Math.max(M, parseFloat(m[1]));
      ok({ I, M: isFinite(M) ? M : NaN });
    });
  });
}
// Cópia do arquivo com ganho fixo (e limitador em -1 dBTP pra não estourar)
async function comGanho(arq, saida, ganhoDb, cfg = {}) {
  fs.mkdirSync(path.dirname(saida), { recursive: true });
  await rodar(cfg.ffmpeg || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", arq, "-vn", "-af", "volume=" + ganhoDb.toFixed(2) + "dB,alimiter=limit=0.891:level=false", "-ar", "48000", "-c:a", "pcm_s24le", saida]);
  return saida;
}
// Deixa o arquivo em "alvoI" LUFS integrados (2 passadas: o limitador come um pouco na primeira)
async function nivelarPara(arq, saida, alvoI, cfg = {}) {
  const { I } = await medirLoudness(arq, cfg); if (!isFinite(I)) throw new Error("não consegui medir " + path.basename(arq));
  let g = alvoI - I; await comGanho(arq, saida, g, cfg);
  const d = await medirLoudness(saida, cfg);
  if (isFinite(d.I) && Math.abs(alvoI - d.I) > 0.3) { g += alvoI - d.I; await comGanho(arq, saida, g, cfg); }
  return { antes: I, ganho: g };
}
// SFX nivelado: a parte mais alta do som fica em "alvoM" LUFS (perto da voz em -14). Fica em cache.
async function sfxNivelado(arq, cfg = {}, alvoM = -16) {
  let st; try { st = fs.statSync(arq); } catch (e) { return arq; }
  const dir = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "sfx-nivelado");
  const chave = require("crypto").createHash("md5").update(arq + "|" + st.size + "|" + st.mtimeMs + "|" + alvoM).digest("hex").slice(0, 12);
  const saida = path.join(dir, path.parse(arq).name.replace(/[^\w\- ]+/g, "_").slice(0, 40) + "-" + chave + ".wav");
  if (fs.existsSync(saida)) return saida;
  const { M } = await medirLoudness(arq, cfg);
  if (isFinite(M) && M > -70) return comGanho(arq, saida, Math.max(-30, Math.min(30, alvoM - M)), cfg);
  // som curto demais pra medir em LUFS (menos de 0,4 s): nivela pelo pico (pico ~10 dB acima do alvo)
  const pico = await new Promise((ok) => { const p = cp.spawn(cfg.ffmpeg || "ffmpeg", ["-hide_banner", "-i", arq, "-af", "volumedetect", "-f", "null", "-"], { windowsHide: true }); let t = ""; p.stderr.on("data", (d) => (t += d)); p.on("close", () => { const m = /max_volume:\s*(-?[\d.]+)/.exec(t); ok(m ? parseFloat(m[1]) : NaN); }); p.on("error", () => ok(NaN)); });
  if (!isFinite(pico)) return arq;
  return comGanho(arq, saida, Math.max(-30, Math.min(30, alvoM + 10 - pico)), cfg);
}
// Biblioteca de SFX (Mr. Horse + pastas do usuário) e categorias dos sons padrão
const CAT_SFX = { whoosh: ["swoosh", "whoosh", "woosh", "swish", "transition", "approach"], pop: ["pop", "bubble", "hollow pop", "small pop"],
  ding: ["ding", "beep", "clink", "chime", "bell", "glitter", "sparkle"], tick: ["tick", "click", "tap", "keyboard", "knock"], impacto: ["boom", "hit", "impact", "blast"] };
function categoriaDoSom(arq) {
  const b = normalizar(path.parse(String(arq)).name);
  if (/^(whoosh|swoosh)/.test(b)) return "whoosh"; if (/^pop/.test(b)) return "pop"; if (/^ding/.test(b)) return "ding"; if (/^tick/.test(b)) return "tick";
  if (/^(impacto|boom|hit)/.test(b)) return "impacto"; return null;
}
const _bib = { chave: "", lista: [], quando: 0 };
function bibliotecaSfx(pastas) {
  const chave = pastas.join("|");
  if (_bib.chave === chave && Date.now() - _bib.quando < 60000) return _bib.lista;
  const lista = [];
  const anda = (d, nivel) => { if (nivel > 8) return; let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) anda(p, nivel + 1); else if (/\.(wav|mp3|aif|aiff|m4a|ogg|flac)$/i.test(e.name)) lista.push({ caminho: p, nome: normalizar(path.parse(e.name).name) }); } };
  for (const p of pastas) if (p && fs.existsSync(p)) anda(p, 0);
  Object.assign(_bib, { chave, lista, quando: Date.now() });
  return lista;
}
function sfxDaBiblioteca(cat, lista) {
  const chaves = CAT_SFX[cat] || []; const ok = lista.filter((x) => chaves.some((k) => x.nome.includes(k)));
  return ok.length ? ok[Math.floor(Math.random() * ok.length)].caminho : null;
}

// ---------------- sincronia da legenda ----------------
// Envelope de volume (log) a cada 10 ms
function envelope(wav, cfg = {}) {
  // só a faixa da voz (tira grave de música e chiado) — a comparação fica mais firme com música por cima
  const r = cp.spawnSync(cfg.ffmpeg || "ffmpeg", ["-v", "error", "-i", wav, "-ac", "1", "-af", "highpass=f=300,lowpass=f=3400", "-ar", "8000", "-f", "f32le", "-"], { maxBuffer: 1 << 30, windowsHide: true });
  const b = r.stdout; if (!b || !b.length) return new Float32Array(0);
  const x = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)), n = Math.floor(x.length / 80), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * 80; k < i * 80 + 80; k++) s += x[k] * x[k]; e[i] = Math.log(1e-4 + Math.sqrt(s / 80)); }
  // "começo de sílaba": quanto o volume subiu em relação aos 30 ms anteriores (só a subida)
  const o = new Float32Array(n);
  for (let i = 3; i < n; i++) o[i] = Math.max(0, e[i] - Math.max(e[i - 1], e[i - 2], e[i - 3]));
  return o;
}
// Quanto B está deslocado em relação a A no trecho [ini, fim] (segundos; + = B atrasado). Devolve {lag, conf}
function deslocamento(A, B, ini, fim, maxLag = 2.0) {
  const i0 = Math.max(0, Math.round(ini * 100)), i1 = Math.min(A.length, Math.round(fim * 100)), M = Math.round(maxLag * 100);
  if (i1 - i0 < 200) return { lag: 0, conf: 0 };
  let ma = 0; for (let i = i0; i < i1; i++) ma += A[i]; ma /= i1 - i0;
  let melhor = { lag: 0, conf: -1 };
  for (let L = -M; L <= M; L++) {
    let s = 0, sa = 0, sb = 0, mb = 0, nb = 0;
    for (let i = i0; i < i1; i++) { const j = i + L; if (j >= 0 && j < B.length) { mb += B[j]; nb++; } }
    if (nb < 100) continue; mb /= nb;
    for (let i = i0; i < i1; i++) { const j = i + L; if (j < 0 || j >= B.length) continue; const a = A[i] - ma, c = B[j] - mb; s += a * c; sa += a * a; sb += c * c; }
    const r = s / Math.sqrt(sa * sb + 1e-9);
    if (r > melhor.conf) melhor = { lag: L / 100, conf: r };
  }
  return melhor;
}
// Começos de fala no áudio (fim de cada silêncio)
function iniciosDeFala(wav, cfg = {}) {
  const t = cp.spawnSync(cfg.ffmpeg || "ffmpeg", ["-hide_banner", "-i", wav, "-af", "silencedetect=n=-32dB:d=0.12", "-f", "null", "-"], { encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26 }).stderr || "";
  return [...t.matchAll(/silence_end: ([\d.]+)/g)].map((m) => parseFloat(m[1]));
}
// Corrige os tempos das palavras, criativo por criativo:
//  1) o whisper costuma marcar a fala um pouco antes da voz: encaixa no começo real (mediana por criativo)
//  2) se o áudio do Premiere (mix) estiver deslocado do áudio usado na transcrição, acompanha o Premiere
function sincronizarPalavras(palavras, { vozWav, mixWav, blocos, cfg = {} }) {
  const A = envelope(vozWav, cfg), B = mixWav ? envelope(mixWav, cfg) : null, ini = iniciosDeFala(vozWav, cfg);
  const rel = [], out = palavras.map((p) => ({ ...p }));
  const bl = blocos && blocos.length ? blocos : [{ ini: 0, fim: 1e9 }];
  bl.forEach((b, k) => {
    const ws = out.filter((p) => p.t >= b.ini - 0.5 && p.t < b.fim + 0.5);
    if (!ws.length) return;
    const d = [];
    for (const s of ini) { if (s < b.ini - 0.5 || s > b.fim) continue; const w = ws.find((p) => p.t >= s - 0.7 && p.t <= s + 0.9); if (w) d.push(w.t - s); }
    d.sort((x, y) => x - y);
    const lead = d.length >= 5 ? d[Math.floor(d.length / 2)] : 0;
    const ajuste = 0;   // (o "ajuste pela voz" saiu: com o DTW os tempos já batem; ele só piorava)
    let lag = 0, conf = 0;
    if (B) { const r = deslocamento(A, B, b.ini, Math.min(b.fim, A.length / 100)); conf = r.conf; if (r.conf > 0.3 && Math.abs(r.lag) >= 0.04) lag = r.lag; }
    const tot = ajuste + lag;
    for (const p of ws) { p.t = +(p.t + tot).toFixed(3); p.f = +(p.f + tot).toFixed(3); }
    rel.push({ bloco: k + 1, ajuste, lag, conf, total: tot, inicios: d.length });
  });
  return { palavras: out, relatorio: rel };
}

// Momento mais forte de um som (s): pra encaixar o pico do whoosh/clique bem no corte. Fica em cache.
const _picos = {};
function picoDoSom(arq, cfg = {}) {
  if (_picos[arq] != null) return _picos[arq];
  const r = cp.spawnSync(cfg.ffmpeg || "ffmpeg", ["-v", "error", "-i", arq, "-ac", "1", "-ar", "8000", "-f", "f32le", "-"], { maxBuffer: 1 << 28, windowsHide: true });
  const b = r.stdout; if (!b || !b.length) return 0;
  const x = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)), n = Math.floor(x.length / 80);
  let melhor = 0, iM = 0;
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * 80; k < i * 80 + 80; k++) s += x[k] * x[k]; if (s > melhor) { melhor = s; iM = i; } }
  return (_picos[arq] = +(iM * 0.01).toFixed(3));
}

// Som longo (ex.: chiado de glitch de 7 s): corta só em volta do pico, com fade. Curto: devolve o próprio.
function somCurto(arq, cfg = {}, antes = 0.25, depois = 0.45) {
  const dur = parseFloat(cp.spawnSync(cfg.ffprobe || "ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", arq], { windowsHide: true }).stdout) || 0;
  if (dur <= 1.5) return arq;
  const pico = picoDoSom(arq, cfg), ini = Math.max(0, pico - antes), d = antes + depois;
  const dir = path.join(os.homedir(), "AppData", "Roaming", "MeuPainel", "sfx-nivelado");
  fs.mkdirSync(dir, { recursive: true });
  const saida = path.join(dir, path.parse(arq).name.replace(/[^\w\- ]+/g, "_").slice(0, 40) + "-curto.wav");
  if (!fs.existsSync(saida)) cp.spawnSync(cfg.ffmpeg || "ffmpeg", ["-y", "-v", "error", "-ss", String(ini), "-t", String(d), "-i", arq, "-af", `afade=t=in:d=0.03,afade=t=out:st=${(d - 0.15).toFixed(2)}:d=0.15`, saida], { windowsHide: true });
  return fs.existsSync(saida) ? saida : arq;
}

// Light leaks próprios (brilho laranja/dourado transparente, 1,2 s, pico em 0,4 s). Gera uma vez e guarda.
function luzesTransicao(cfg = {}) {
  const dir = path.join(os.homedir(), "AppData", "Roaming", "MeuPainel", "luzes");
  fs.mkdirSync(dir, { recursive: true });
  const E = "if(lt(T,0.4),T/0.4,max(0,(1.2-T)/0.8))";
  const blob = (cx, cy, raio, forca) => `${forca}*exp(-(pow(X-(${cx}),2)+pow(Y-(${cy}),2))/(2*pow(${raio}*W,2)))*${E}`;
  const variantes = [
    { I: blob("W*(-0.3+1.4*T/1.2)", "H*(0.3+0.2*T)", 0.38, 1.25) + "+" + blob("W*(1.15-T*0.6)", "H*0.8", 0.3, 0.55), g: 0.5 },
    { I: blob("W*(1.3-1.4*T/1.2)", "H*(0.65-0.2*T)", 0.4, 1.2) + "+" + blob("W*(-0.1+T*0.5)", "H*0.15", 0.3, 0.5), g: 0.55 },
    { I: blob("W*(0.25+0.5*T)", "H*(-0.25+1.1*T/1.2)", 0.42, 1.2) + "+" + blob("W*0.9", "H*(1.1-T*0.5)", 0.28, 0.5), g: 0.4 },
  ];
  return variantes.map((v, k) => {
    const saida = path.join(dir, `feital-luz-${k + 1}.mov`);
    if (fs.existsSync(saida)) return saida;
    const I = `(${v.I})`, den = `max(0.004,min(1,${I}))`;
    const geq = `geq=r='255*min(1,${I})/${den}':g='255*min(1,${v.g}*${I}+0.22*pow(${I},2))/${den}':b='255*min(1,0.12*${I}+0.18*pow(${I},3))/${den}':a='255*min(1,${I})'`;
    const r = cp.spawnSync(cfg.ffmpeg || "ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black:s=135x240:r=30:d=1.2,format=rgba",
      "-vf", geq + ",scale=1080:1920:flags=bicubic", "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", saida], { windowsHide: true });
    if (r.status !== 0 || !fs.existsSync(saida)) throw new Error("não consegui gerar o light leak: " + String(r.stderr || "").slice(-300));
    return saida;
  });
}

// Cores que você deu aos clipes DIRETO na timeline: o script do Premiere não lê, mas o projeto salvo (.prproj) guarda.
// Lê a trilha (tipo "a"/"v", idx 0 = A1/V1) da sequência (pelo ID ou nome) e devolve [{inicio, fim, rot}] em segundos.
function coresDaTimeline(arqProj, seqId, seqNome, tipo, idx) {
  const zlib = require("zlib"), TPS = 254016000000;
  const xml = zlib.gunzipSync(fs.readFileSync(arqProj)).toString("utf8");
  const obj = {}, re = /<(\w+) Object(?:ID|UID)="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g;
  let m;
  while ((m = re.exec(xml))) obj[m[2]] = { tag: m[1], corpo: m[3] };
  let seq = obj[seqId] && obj[seqId].tag === "Sequence" ? obj[seqId] : null;
  if (!seq) seq = Object.values(obj).find((o) => o.tag === "Sequence" && (o.corpo.match(/<Name>([^<]*)<\/Name>/) || [])[1] === seqNome) || null;
  if (!seq) return null;
  const grupoTag = tipo === "v" ? "VideoTrackGroup" : "AudioTrackGroup";
  let grupo = null;
  for (const g of seq.corpo.matchAll(/ObjectRef="(\d+)"/g)) { const o = obj[g[1]]; if (o && o.tag === grupoTag) { grupo = o; break; } }
  if (!grupo) return null;
  const tr = [...grupo.corpo.matchAll(/<Track Index="(\d+)" ObjectURef="([^"]+)"/g)].find((t) => +t[1] === idx);
  const trilha = tr && obj[tr[2]];
  if (!trilha) return null;
  const out = [];
  for (const ti of trilha.corpo.matchAll(/<TrackItem Index="\d+" ObjectRef="(\d+)"/g)) {
    const it = obj[ti[1]]; if (!it) continue;
    const ini = +(it.corpo.match(/<Start>(-?\d+)<\/Start>/) || [0, 0])[1], fim = +(it.corpo.match(/<End>(-?\d+)<\/End>/) || [0, 0])[1];
    const sub = obj[(it.corpo.match(/<SubClip ObjectRef="(\d+)"/) || [])[1]];
    const clip = sub && obj[(sub.corpo.match(/<Clip ObjectRef="(\d+)"/) || [])[1]];
    const rot = clip ? +((clip.corpo.match(/LabelColors\.(\d+)</) || [0, -1])[1]) : -1;
    out.push({ inicio: ini / TPS, fim: fim / TPS, rot });
  }
  return out;
}

module.exports = { somCurto, picoDoSom, luzesTransicao, coresDaTimeline, cssPerso, htmlPrevia, envelope, deslocamento, sincronizarPalavras, nivelarPara, medirLoudness, comGanho, sfxNivelado, bibliotecaSfx, sfxDaBiblioteca, categoriaDoSom, limitarTrechos, blocosRosa, rodarAoVivo, acompanhaRender, marcasDeSecao, trechosAvatar, segmentosAvatar, blocosDeClipes, posicionarPedacos, chavesDucking, eventosPunchin, audioDosPedacos, trilhaComDucking, transcreverBlocos, detectarSilencios, subtrair, frasesDe, repeteTake, planoDeCorte, lerIdeias, ideiaPara, normalizar, transcreverClipe, lerRegras, casarRegras, somDoMarcador, rodar, lerLista, prepararPalavras, gerarSrt, listarEstilos, renderizarLegenda, trechosDeFala, trechosBroll, consultaDe };
