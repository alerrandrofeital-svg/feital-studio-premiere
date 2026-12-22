// partes/base.js — peças comuns: log, conversa com o Premiere, configurações e tarefas
const $ = (id) => document.getElementById(id);
const logEl = $("log");
const log = (msg, tipo = "") => { const d = document.createElement("div"); d.className = tipo; d.textContent = msg; logEl.appendChild(d); logEl.scrollTop = logEl.scrollHeight; return d; };

// ---------- Node + caminho da extensão ----------
let fs, path, nucleo, DIR = "";
try {
  fs = require("fs"); path = require("path");
  let dir = decodeURI(window.__adobe_cep__.getSystemPath("extension")).replace(/^file:\/{2,3}/, "");
  if (/^\/[A-Za-z]:/.test(dir)) dir = dir.slice(1);
  DIR = dir; nucleo = require(path.join(dir, "nucleo.js"));
} catch (e) { log("Node não está disponível no painel: " + e.message, "erro"); }

const jsx = (codigo) => new Promise((ok) => window.__adobe_cep__.evalScript(codigo, ok));
const jsxJson = async (codigo) => {
  const r = await jsx(codigo);
  let j; try { j = JSON.parse(r); } catch (e) { throw new Error("Resposta estranha do Premiere: " + r); }
  if (!j.ok) throw new Error(j.erro);
  return j;
};
const str = (s) => JSON.stringify(String(s));
// tempo que leva a agulha até ali: o mesmo botãozinho em todas as listas
function botaoTempo(t, txt) {
  const b = document.createElement("button"); b.type = "button"; b.className = "tempo"; b.textContent = "▸ " + (txt || fmt(t)); b.title = "Levar a agulha até aqui";
  b.addEventListener("click", async (e) => { e.preventDefault(); e.stopPropagation(); try { await jsxJson("mp_irPara(" + t + ")"); } catch (er) { log("Não consegui ir até lá: " + er.message, "aviso"); } });
  return b;
}

// ---------- escolher pasta ----------
// Abre a janela do Explorador (escolher.ps1): entra em atalhos, tem Acesso rápido e barra de endereço. Devolve "" se cancelar.
// ver: mostra também os vídeos e fotos de dentro. lugares: pastas fixadas na lateral. Se falhar, usa a janela antiga do Premiere.
// varios: escolhe arquivos em vez de pasta (inicial vale só na primeira vez; depois a janela lembra onde você parou).
let escolhendo = false;
const escolhePasta = async (titulo, inicial, op) => (await abreJanela(titulo, inicial, op))[0] || "";
const escolheArquivos = (titulo, inicial) => abreJanela(titulo, inicial, { varios: true });
async function abreJanela(titulo, inicial, { ver, lugares, varios } = {}) {
  if (escolhendo) return [];
  escolhendo = true;
  try {
    const args = ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", path.join(DIR, "escolher.ps1"), "-Titulo", titulo];
    if (inicial) args.push("-Inicial", path.resolve(inicial));
    if (lugares && lugares.length) args.push("-Lugares", lugares.join("|"));
    if (ver) args.push("-Ver");
    if (varios) args.push("-Varios", "-Botao", "Usar estes arquivos");
    const r = String(await nucleo.rodar(path.join(process.env.SystemRoot || "C:/Windows", "System32/WindowsPowerShell/v1.0/powershell.exe"), args));
    return r.split(/\r?\n/).map((x) => x.trim().replace(/\\/g, "/")).filter(Boolean);
  } catch (e) {
    log("A janela nova não abriu (" + String(e.message || e).slice(0, 120) + "); usei a antiga.", "aviso");
    const r = window.cep && window.cep.fs.showOpenDialog(!!varios, !varios, titulo, inicial || null); return (r && r.data) || [];
  } finally { escolhendo = false; }
}

// ---------- configurações ----------
// sem o Setup (rodando do código): tudo relativo à pasta do usuário, nada preso a um PC só
const CASA = require("os").homedir(), FERR = path.join(CASA, "Documents", "Editor de Video", "projetos", "ferramentas");
const PADRAO = {
  ffmpeg: "ffmpeg",
  whisper: path.join(CASA, "whisper.cpp", "whisper-cli.exe"),
  modelo: path.join(CASA, "whisper.cpp", "models", "ggml-small.bin"),
  idioma: "pt", intervalo: "0.8", trilha: "2", pastaSfx: DIR && fs.existsSync(path.join(DIR, "..", "sfx-padrao")) ? path.join(DIR, "..", "sfx-padrao") : path.join(FERR, "premiere", "sfx-padrao"),
  correcoes: path.join(FERR, "premiere", "correcoes.txt"),
  hyperframes: path.join(CASA, ".claude", "skills", "hyperframes", "scripts", "plugin-cli.mjs"),
  node: "C:/Program Files/nodejs/node.exe",
  python: path.join(FERR, "indice-assets", ".venv", "Scripts", "python.exe"),
  indice: path.join(FERR, "indice-assets"),
  ideias: path.join(FERR, "premiere", "ideias-broll.txt"),
  estilos: path.join(FERR, "estilos"),
};
// Versão instalada pelo Setup (outro PC): os programas e os dados vêm dentro da pasta do painel.
const BIN = DIR ? path.join(DIR, "bin") : "";
const PORTATIL = !!(BIN && fs.existsSync(path.join(BIN, "ffmpeg.exe")));
if (PORTATIL) {
  const D = (...p) => path.join(DIR, ...p);
  Object.assign(PADRAO, {
    ffmpeg: D("bin", "ffmpeg.exe"), whisper: D("bin", "whisper", "whisper-cli.exe"), modelo: D("bin", "whisper", "ggml-small.bin"),
    pastaSfx: D("dados", "sfx-padrao"), correcoes: D("dados", "correcoes.txt"), ideias: D("dados", "ideias-broll.txt"),
    hyperframes: D("bin", "hf", "node_modules", "hyperframes", "bin", "hyperframes.mjs"), node: D("bin", "node.exe"),
    python: "", indice: "", estilos: "",
  });
  // ffmpeg/ffprobe chamados pelo nome (e pelo HyperFrames) acham a cópia do painel
  process.env.PATH = BIN + path.delimiter + path.join(BIN, "whisper") + path.delimiter + (process.env.PATH || "");
  process.env.HYPERFRAMES_FFMPEG_PATH = PADRAO.ffmpeg;
  process.env.HYPERFRAMES_FFPROBE_PATH = path.join(BIN, "ffprobe.exe");
  process.env.HYPERFRAMES_NO_TELEMETRY = "1"; // não manda dados de uso do HyperFrames
  // Busca por IA (pacote opcional "Feital Studio IA"): Python em bin/py, scripts em bin/indice.
  // Índice, miniaturas, aprendizado e modelos ficam na pasta do usuário, longe da pasta do painel (sobrevivem a reinstalar).
  const DADOS_IA = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "indice");
  process.env.INDICE_DADOS = path.join(DADOS_IA, "dados");
  process.env.INDICE_CONFIG = path.join(DADOS_IA, "config.json");
  process.env.HF_HOME = path.join(DADOS_IA, "modelos");
  process.env.HF_HUB_DISABLE_TELEMETRY = "1";
  if (fs.existsSync(D("bin", "py", "python.exe"))) Object.assign(PADRAO, { python: D("bin", "py", "python.exe"), indice: D("bin", "indice") });
}
const IA_AUSENTE = "A busca por IA precisa do pacote opcional \"Feital Studio IA\". Instale o Setup Feital Studio IA e reabra o painel.";
// onde fica a lista de pastas que o índice varre (instalação: pasta do usuário; no PC do editor: config.json do índice)
const arqConfigIndice = (c) => process.env.INDICE_CONFIG || path.join(c.indice, "config.json");
const CAMPOS = Object.keys(PADRAO);
// transcrição: Rápida = GPU + small, Precisa = GPU + large-v3-turbo, CPU = o whisper de sempre. Sem a versão GPU, os dois modos rodam no processador
const WHISPER_GPU = nucleo.exeGpu();
const modoTransc = () => ($("c_modoTransc") && $("c_modoTransc").value) || "rapida";
const cfg = () => { const c = {}; for (const k of CAMPOS) c[k] = $("c_" + k).value.trim(); c.intervalo = parseFloat(c.intervalo) || 0.8; c.trilha = parseInt(c.trilha, 10) || 0;
  const m = modoTransc();
  if (m !== "cpu" && fs.existsSync(WHISPER_GPU)) c.whisper = WHISPER_GPU;
  if (m === "precisa") c.modelo = nucleo.acheTurbo(c.modelo) || c.modelo;
  return c; };
function carregar() { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel") || "{}"); } catch (e) {} for (const k of CAMPOS) $("c_" + k).value = s[k] != null && s[k] !== "" ? s[k] : PADRAO[k]; }
function salvar() { const s = {}; for (const k of CAMPOS) s[k] = $("c_" + k).value; try { localStorage.setItem("meupainel", JSON.stringify(s)); } catch (e) {} }
carregar();
for (const k of CAMPOS) $("c_" + k).addEventListener("change", salvar);
// 📁 pastas que o índice varre (config.json do índice). Áudio só aparece na instalação (no PC do editor ele varre os discos à parte).
function lerCfgIndice() { const c = cfg(); try { return JSON.parse(fs.readFileSync(arqConfigIndice(c), "utf8")); } catch (e) { return {}; } }
function gravarCfgIndice(ci) { const arq = arqConfigIndice(cfg()); fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq, JSON.stringify(ci, null, 2), "utf8"); }
function desenhaPastas() {
  const c = cfg(), ci = lerCfgIndice(), msg = $("pastasMsg");
  const semIA = !c.python || !c.indice;
  $("addPastaVid").disabled = $("addPastaAud").disabled = semIA;
  msg.textContent = semIA ? IA_AUSENTE : "";
  $("blocoPastasAud").style.display = PORTATIL || Array.isArray(ci.pastasAudio) ? "" : "none";
  if (document.activeElement !== $("pastasIgnorar")) $("pastasIgnorar").value = (ci.ignorar || ["referencias", "refs"]).join("\n");
  for (const [id, chave] of [["pastasVid", "pastas"], ["pastasAud", "pastasAudio"]]) {
    const box = $(id); box.innerHTML = ""; const lista = ci[chave] || [];
    if (!lista.length) { const v = document.createElement("div"); v.className = "vazio"; v.textContent = "Nenhuma pasta ainda."; box.appendChild(v); }
    lista.forEach((p, i) => {
      const d = document.createElement("div"); d.className = "pasta" + (fs.existsSync(p) ? "" : " falta"); d.title = fs.existsSync(p) ? p : "Pasta não encontrada: " + p;
      const s = document.createElement("span"); s.textContent = p; d.appendChild(s);
      const x = document.createElement("button"); x.className = "mini"; x.textContent = "✕"; x.title = "Tirar esta pasta da busca (os arquivos não são apagados)";
      x.addEventListener("click", () => { const n = lerCfgIndice(); n[chave] = (n[chave] || []).filter((_, k) => k !== i); gravarCfgIndice(n); desenhaPastas(); });
      d.appendChild(x); box.appendChild(d);
    });
  }
}
$("pastasIgnorar").addEventListener("change", () => { const n = lerCfgIndice(); n.ignorar = $("pastasIgnorar").value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean); gravarCfgIndice(n); log("Busca de b-roll vai ignorar: " + (n.ignorar.join(", ") || "nada") + ".", "ok"); });
for (const [btn, chave, titulo] of [["addPastaVid", "pastas", "Pasta de vídeos e imagens"], ["addPastaAud", "pastasAudio", "Pasta de músicas e efeitos"]]) {
  $(btn).addEventListener("click", async () => {
    const p = await escolhePasta(titulo, "", { ver: chave === "pastas" });
    if (!p) return;
    const n = lerCfgIndice(); n[chave] = n[chave] || [];
    if (n[chave].some((x) => path.resolve(x).toLowerCase() === path.resolve(p).toLowerCase())) return;
    n[chave].push(path.resolve(p)); if (chave === "pastas" && n.processos == null) Object.assign(n, { processos: 4, lote: 400 });
    gravarCfgIndice(n); desenhaPastas(); log("Pasta adicionada: " + p + ". Clique em 🔄 atualizar índice na ferramenta B-roll.", "ok");
  });
}
setTimeout(() => { try { desenhaPastas(); } catch (e) {} }, 0);

$("escolherPasta").addEventListener("click", async () => {
  const p = await escolhePasta("Pasta dos SFX", $("c_pastaSfx").value);
  if (p) { $("c_pastaSfx").value = p; salvar(); }
});

function conferir(c, precisaWhisper) {
  if (!c.pastaSfx || !fs.existsSync(c.pastaSfx)) throw new Error("Escolha a pasta dos SFX em Configurações.");
  if (precisaWhisper) {
    if (!fs.existsSync(c.whisper)) throw new Error("Não achei o whisper-cli em: " + c.whisper);
    if (!fs.existsSync(c.modelo)) throw new Error("Não achei o modelo em: " + c.modelo);
  }
}
let ocupado = false, tarefaAtual = "";
async function tarefa(nome, fn) {
  if (ocupado) { log("Espere a tarefa atual terminar.", "aviso"); return; }
  ocupado = true; tarefaAtual = nome; document.body.classList.add("ocupado"); log("— " + nome + " —", "titulo");
  try { await fn(); } catch (e) { log("Erro: " + e.message, "erro"); }
  ocupado = false; document.body.classList.remove("ocupado");
}
// velocidade da transcrição fica guardada neste PC
(function () { const k = "meupainel_modoTransc", el = $("c_modoTransc"); if (!el) return; const v = localStorage.getItem(k); if (v) el.value = v; el.addEventListener("change", () => { localStorage.setItem(k, el.value);
  if (el.value === "precisa" && !nucleo.acheTurbo(cfg().modelo)) log("O modo Precisa ainda não está instalado: por enquanto uso o modelo de sempre. Instale em Ajustes → Atualizações → 🩺 Verificar os 3 apps.", "aviso"); }); })();
