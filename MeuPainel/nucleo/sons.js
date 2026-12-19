// nucleo/sons.js — efeitos sonoros: regras, biblioteca, kit e sons das transições
const cp = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { normalizar } = require("./base.js");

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
// 🔊 Kit de sons das transições: separa a biblioteca inteira por tipo de som (pelo nome do arquivo e da pasta)
const KIT_CAT = [
  ["dinheiro", /\bmoney\b|dinheiro|\bcash\b|\bcoins?\b/], ["reverso", /revers/], ["glitch", /glitch|oscillating|teleport|sci.?fi trans/], ["flash", /shutter|camera tirando/],
  ["riser", /riser|rising/], ["zoom", /\bzoom\b|rewind|rebobin|slowdown|slow motion|decelerat/],
  ["impacto", /impact|cinematic hit|boom|blast|blockbuster|bass drop|\bhit\b/],
  ["whoosh", /swoosh|whoosh|woosh|swish|transition|\bslide\b/],
  ["pop", /\bpop\b|bubble/], ["ding", /\bding\b|beep|clink|chime|clang|\bbell\b/], ["tick", /\btick|click|\btap\b|knock/],
];
function kitSfx(pastas) {
  const lista = bibliotecaSfx(pastas.filter(Boolean)), tem = new Set(lista.map((x) => x.caminho.toLowerCase())), kit = {}, vistos = new Set();
  for (const x of lista) {
    if (/__macosx|[\\/]\._/i.test(x.caminho)) continue;
    if (/\.mp3$/i.test(x.caminho) && tem.has(x.caminho.toLowerCase().replace(/\.mp3$/, ".wav"))) continue;   // tem o .wav igual
    if (/loop|ambien|heartbeat|batida de cora|chuva|rain|fire|fogo|typing|digitando|clock|relogio/i.test(normalizar(x.caminho))) continue;
    const alvo = normalizar(path.basename(path.dirname(x.caminho)) + " " + x.nome);
    if (/\bgun\b|shot|tiro/.test(alvo)) continue;
    const cat = KIT_CAT.find(([, re]) => re.test(alvo)), base = normalizar(path.parse(x.caminho).name);
    if (!cat || vistos.has(base)) continue;   // o mesmo som em duas pastas conta uma vez
    vistos.add(base); (kit[cat[0]] = kit[cat[0]] || []).push(x.caminho);
  }
  // whoosh tocado de trás pra frente vira "sucção" pro zoom in (marcado com ↺, gerado na hora)
  if (kit.whoosh) kit.reverso = [...(kit.reverso || []), ...kit.whoosh.filter((a, i) => i % 3 === 0).map((a) => "↺" + a)];
  return kit;
}
// camadas de som por transição: [categorias (a 1ª que existir), ganho em dB, só no modo "cheio"]
const SOM_TRANS = {
  deslize: [["whoosh", 0]],
  zoomin: [["reverso|whoosh", 0], ["impacto", -9, true]],
  zoomout: [["zoom|whoosh", 0], ["tick", -10, true]],
  glitch: [["glitch|whoosh", 0], ["impacto", -12, true]],
  luz: [["whoosh", -3], ["riser|reverso", -12, true]],
  flash: [["flash|impacto", -2], ["impacto", -10, true]],   // obturador de câmera (+ impacto bem baixo)
};
// sorteia sem repetir os últimos sons da categoria (mem guarda o histórico entre chamadas)
function sorteiaSom(kit, cats, mem) {
  for (const c of cats.split("|")) {
    const l = kit[c]; if (!l || !l.length) continue;
    const rec = mem[c] || (mem[c] = []), livres = l.filter((a) => !rec.includes(a)), pool = livres.length ? livres : l;
    const a = pool[Math.floor(Math.random() * pool.length)];
    rec.push(a); while (rec.length > Math.min(5, l.length - 1)) rec.shift();
    return a;
  }
  return null;
}
function sonsDaTransicao(tipo, kit, { nivel = "cheio", mem = {} } = {}) {
  const out = [];
  for (const [cats, ganho, soCheio] of SOM_TRANS[tipo] || SOM_TRANS.deslize) {
    if (soCheio && nivel !== "cheio") continue;
    let a = sorteiaSom(kit, cats, mem);
    if (a && a[0] === "↺") a = reversoSom(a.slice(1));
    if (a && !out.some((o) => o.arquivo === a)) out.push({ arquivo: a, ganho, cat: cats });
  }
  return out;
}
function reversoSom(arq, cfg = {}) {
  const dir = path.join(os.homedir(), "AppData", "Roaming", "MeuPainel", "sfx-var"); fs.mkdirSync(dir, { recursive: true });
  const saida = path.join(dir, path.parse(arq).name.replace(/[^\w\- ]+/g, "_").slice(0, 40) + "-rev.wav");
  if (!fs.existsSync(saida)) cp.spawnSync(cfg.ffmpeg || "ffmpeg", ["-y", "-v", "error", "-i", arq, "-af", "areverse,afade=t=in:d=0.05", saida], { windowsHide: true });
  return fs.existsSync(saida) ? saida : arq;
}
// variação de tom (sem soar igual duas vezes): fator 0.9 = mais grave e mais longo
function variacaoSom(arq, fator, cfg = {}) {
  if (!fator || Math.abs(fator - 1) < 0.01) return arq;
  const dir = path.join(os.homedir(), "AppData", "Roaming", "MeuPainel", "sfx-var"); fs.mkdirSync(dir, { recursive: true });
  const saida = path.join(dir, path.parse(arq).name.replace(/[^\w\- ]+/g, "_").slice(0, 40) + "-" + Math.round(fator * 100) + ".wav");
  if (!fs.existsSync(saida)) cp.spawnSync(cfg.ffmpeg || "ffmpeg", ["-y", "-v", "error", "-i", arq, "-af", `aresample=48000,asetrate=${Math.round(48000 * fator)},aresample=48000`, saida], { windowsHide: true });
  return fs.existsSync(saida) ? saida : arq;
}

module.exports = { lerRegras, ehNumero, casarRegras, somDoMarcador, categoriaDoSom, bibliotecaSfx, sfxDaBiblioteca, picoDoSom, somCurto, kitSfx, sonsDaTransicao, variacaoSom };
