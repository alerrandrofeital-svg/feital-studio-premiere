// nucleo/broll.js — b-roll automático: trechos, buscas (Qwen/palavras), texto na imagem
const fs = require("fs");
const path = require("path");
const os = require("os");
const PAINEL = require("path").join(__dirname, "..");   // pasta do painel (legendas/, ocr.ps1)
const { normalizar, execA, execBuf } = require("./base.js");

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
function letrasDoOcr(txt) {   // conta as "palavras de verdade" (3+ letras) lidas
  const ws = String(txt || "").split(/[^A-Za-zÀ-ÿ]+/).filter((w) => w.length >= 3);
  return { n: ws.length, letras: ws.reduce((a, w) => a + w.length, 0), maior: ws.reduce((a, w) => Math.max(a, w.length), 0) };
}
async function verdeDoArquivo(a, ff, fp) {
  let ss = 0; if (!/\.(png|jpe?g|webp|bmp)$/i.test(a)) ss = (parseFloat(await execA(fp, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a])) || 0) / 2;
  const b = await execBuf(ff, ["-v", "error", "-ss", String(ss), "-i", a, "-frames:v", "1", "-vf", "scale=24:24", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  let n = 0, v = 0; for (let i = 0; i + 2 < b.length; i += 3) { n++; const r = b[i], g = b[i + 1], bl = b[i + 2]; if (g > 110 && g > r * 1.45 && g > bl * 1.45) v++; }
  return n ? +(v / n).toFixed(3) : 0;
}
async function textoNoVideo(arquivos, cfg = {}) {
  const dir = path.join(os.homedir(), "AppData", "Roaming", "MeuPainel", "ocr"), arqCache = path.join(dir, "cache.json");
  fs.mkdirSync(dir, { recursive: true });
  let cache = {}; try { cache = JSON.parse(fs.readFileSync(arqCache, "utf8")); } catch (e) {}
  const chave = (a) => { try { const st = fs.statSync(a); return a.toLowerCase() + "|" + st.size + "|" + Math.round(st.mtimeMs); } catch (e) { return null; } };
  const falta = [...new Set(arquivos.filter(Boolean))].filter((a) => { const k = chave(a); return k && (!cache[k] || cache[k].v !== 2); });
  if (falta.length) {
    const quadros = {}, verdes = {}, ff = cfg.ffmpeg || "ffmpeg", fp = cfg.ffprobe || "ffprobe";
    await Promise.all(falta.map(async (a, i) => {
      quadros[a] = []; verdes[a] = await verdeDoArquivo(a, ff, fp);
      if (/\.(png|jpe?g|webp|bmp)$/i.test(a)) { quadros[a].push(path.normalize(a)); return; }
      const dur = parseFloat(await execA(fp, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a])) || 0;
      for (const [j, f] of [0.1, 0.3, 0.5, 0.7, 0.9].entries()) {
        const q = path.join(dir, "q" + i + "-" + j + ".png");
        try { fs.unlinkSync(q); } catch (e) {}
        await execA(ff, ["-v", "error", "-y", "-ss", String(Math.max(0, dur * f)), "-i", a, "-frames:v", "1", "-vf", "scale='min(1600,iw)':-2", q]);
        if (fs.existsSync(q)) quadros[a].push(q);
      }
    }));
    const todas = Object.values(quadros).flat(), lista = path.join(dir, "lista.txt");
    fs.writeFileSync(lista, todas.join("\r\n"), "utf8");
    let lido = {}; try { lido = JSON.parse(await execA("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(PAINEL, "ocr.ps1"), lista])); } catch (e) {}
    for (const a of falta) {
      const txts = quadros[a].map((q) => lido[q] || ""), ms = txts.map(letrasDoOcr);
      // tem texto: 2+ palavras (ou uma de 6+ letras) num quadro, e em mais de um quadro quando é pouca coisa
      const fortes = ms.filter((m) => m.n >= 2 || m.letras >= 6).length, muito = ms.some((m) => m.n >= 4 || m.maior >= 6);
      const k = chave(a); if (k) cache[k] = { tem: muito || fortes >= 2 || (quadros[a].length === 1 && fortes >= 1), verde: verdes[a] || 0, v: 2, txt: txts.filter(Boolean).join(" / ").slice(0, 120) };
    }
    for (const q of Object.values(quadros).flat()) if (q.startsWith(dir)) try { fs.unlinkSync(q); } catch (e) {}
    fs.writeFileSync(arqCache, JSON.stringify(cache));
  }
  const out = {}; for (const a of arquivos) { const k = chave(a); out[a] = (k && cache[k]) || { tem: false, txt: "" }; }
  return out;
}
// Ponto de entrada do b-roll no clipe: o segundo do quadro que mais combina com a frase (op.melhorSeg, vem da busca no índice),
// sem passar do fim do clipe (entrada + dur <= duração). Sem esse segundo (índice antigo, material do bloco): até 1 s depois do começo.
function entradaBroll(op, dur) {
  const total = (op && op.duracao) || dur, folga = Math.max(0, total - dur), seg = op ? Number(op.melhorSeg) : NaN;
  if (op && op.melhorSeg != null && Number.isFinite(seg)) return +Math.max(0, Math.min(folga, seg)).toFixed(3);
  return +Math.max(0, Math.min(1.0, folga / 3)).toFixed(3);
}
// Qual miniatura mostrar: a do quadro mais perto de op.melhorSeg (op.tempos = segundo de cada miniatura); sem tempos, a do meio.
function miniaturaDoMelhor(op) {
  const mins = (op && op.miniaturas) || [], ts = (op && op.tempos) || [], seg = op ? Number(op.melhorSeg) : NaN;
  if (!mins.length) return -1;
  if (ts.length !== mins.length || op.melhorSeg == null || !Number.isFinite(seg)) return Math.floor(mins.length / 2);
  let k = 0; ts.forEach((t, i) => { if (Math.abs(t - seg) < Math.abs(ts[k] - seg)) k = i; });
  return k;
}
// b-roll gruda no corte do avatar: se o avatar (V1) apareceria menos de `raio` s antes/depois do b-roll, estica o b-roll até o corte
function grudaNosCortes(lista, cortes, raio = 0.5) {
  const cs = [...new Set(cortes.map((c) => +c.toFixed(3)))].sort((a, b) => a - b), out = lista.map((x) => ({ ...x })).sort((a, b) => a.t - b.t);
  out.forEach((x, k) => {
    const ant = out[k - 1], prox = out[k + 1], fim = x.t + x.dur;
    const c0 = cs.filter((c) => c < x.t - 0.001 && x.t - c < raio && (!ant || ant.t + ant.dur <= c + 0.001)).pop();
    if (c0 != null) { x.dur += x.t - c0; x.t = c0; x.grudou = true; }
    const c1 = cs.find((c) => c > fim + 0.001 && c - fim < raio && (!prox || prox.t >= c - 0.001));
    if (c1 != null) { x.dur = c1 - x.t; x.grudou = true; }
    x.dur = +x.dur.toFixed(3); x.t = +x.t.toFixed(3);
  });
  return out;
}
// 🧠 busca visual: o Qwen local (Ollama) lê o roteiro inteiro e escreve, pra cada trecho, uma CENA filmável em inglês
// ("ele age como um ladrão" → "masked thief breaking into house at night"). Em blocos de 10, conferindo o número de cada um.
// Devolve um array do tamanho de `trechos` (null onde não deu). Sem Ollama: lança erro (o painel volta pra busca pelas palavras).
const ollamaGerar = (url, corpo, ms) => ollamaPede(url, "/api/generate", corpo, (j) => j.response || "", ms);
const ollamaChat = (url, corpo, ms) => ollamaPede(url, "/api/chat", corpo, (j) => (j.message || {}).content || "", ms);
function ollamaPede(url, rota, corpo, le, ms = 240000) {
  return new Promise((ok, falha) => {
    const u = new URL(url + rota), dados = Buffer.from(JSON.stringify(corpo));
    const req = require("http").request({ hostname: u.hostname, port: u.port, path: u.pathname, method: "POST", headers: { "Content-Type": "application/json", "Content-Length": dados.length } }, (res) => {
      let b = ""; res.on("data", (d) => (b += d)); res.on("end", () => { try { const j = JSON.parse(b); j.error ? falha(new Error(j.error)) : ok(le(j)); } catch (e) { falha(new Error("resposta estranha do Ollama")); } });
    });
    req.on("error", (e) => falha(new Error("Ollama não respondeu (" + e.code + ")"))); req.setTimeout(ms, () => req.destroy(new Error("Ollama demorou demais")));
    req.end(dados);
  });
}
async function buscasVisuais(trechos, { url = "http://127.0.0.1:11434", modelo = "qwen3:8b", publico = "", bloco = 10 } = {}, aviso) {
  const roteiro = trechos.map((t, i) => i + ": " + t.texto).join("\n"), out = new Array(trechos.length).fill(null);
  for (let a = 0; a < trechos.length; a += bloco) {
    const ids = trechos.slice(a, a + bloco).map((_, k) => a + k);
    const prompt = `Você é editor de vídeo de anúncios. Este é o roteiro inteiro, em trechos numerados (use para entender o tema):
${roteiro}

Agora, SÓ para os trechos ${ids[0]} a ${ids[ids.length - 1]}, escreva uma busca curta EM INGLÊS (3 a 7 palavras) descrevendo uma CENA FILMÁVEL de banco de vídeos que ilustre aquele trecho.
Regras: só coisas visíveis (pessoa, objeto, ação, lugar, animação médica 3D); nada abstrato; metáfora vira cena concreta (ex.: "ladrão que age à noite" -> "masked thief breaking into house at night"); chamada para ação ("clique no botão", "assista o vídeo") -> "finger tapping smartphone screen"; dinheiro/preço -> "hands counting money bills"; nome de médico/especialista -> "doctor talking in office".${publico ? " Pessoas: " + publico + "." : ""}
Responda só JSON: {"buscas":[{"i":${ids[0]},"q":"..."}, ...]} com exatamente estes números: ${ids.join(", ")}.`;
    try {
      const r = JSON.parse(await ollamaGerar(url, { model: modelo, prompt, think: false, stream: false, format: "json", options: { temperature: 0.2, num_ctx: 8192 } }));
      for (const x of r.buscas || []) { const i = +x.i, q = String(x.q || "").trim(); if (ids.includes(i) && q && q.split(" ").length <= 12 && /[a-z]/i.test(q)) out[i] = q.toLowerCase(); }
      aviso && aviso(Math.min(a + bloco, trechos.length), trechos.length);
    } catch (e) { if (a === 0) throw e; }   // falhou logo no começo: sem IA; no meio: fica o que deu
  }
  return out;
}

module.exports = { entradaBroll, miniaturaDoMelhor, trechosBroll, consultaDe, lerIdeias, ideiaPara, textoNoVideo, grudaNosCortes, buscasVisuais, ollamaGerar, ollamaChat };
