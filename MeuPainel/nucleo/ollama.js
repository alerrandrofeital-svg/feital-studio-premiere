// nucleo/ollama.js — 🧠 Qwen local (Ollama): está instalado? ligado? quais modelos faltam? Baixa os que faltarem.
const http = require("http"), fs = require("fs"), path = require("path"), cp = require("child_process");
const URL_OLLAMA = "http://127.0.0.1:11434";
const MODELOS_QWEN = ["qwen3:8b", "qwen3-vl:8b"];   // lê o roteiro e casa as frases / olha o material do bloco
// instalador oficial (o endereço redireciona pra versão mais nova)
const EXE_OLLAMA = "https://ollama.com/download/OllamaSetup.exe";

function pedeOllama(url, rota, { corpo = null, limite = 4000, linha = null } = {}) {
  return new Promise((ok, falha) => {
    const u = new URL(rota, url);
    const r = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: corpo ? "POST" : "GET", headers: corpo ? { "Content-Type": "application/json" } : {} }, (res) => {
      let b = "", tudo = ""; res.setEncoding("utf8");
      res.on("data", (d) => { if (!linha) { tudo += d; return; } b += d; let i; while ((i = b.indexOf("\n")) >= 0) { const l = b.slice(0, i).trim(); b = b.slice(i + 1); if (l) linha(l); } });
      res.on("end", () => { if (linha && b.trim()) linha(b.trim()); if (res.statusCode >= 400 && !linha) return falha(new Error("o Ollama respondeu " + res.statusCode)); ok(tudo); });
      res.on("error", falha); res.on("aborted", () => falha(new Error("a conexão com o Ollama caiu")));
    });
    r.setTimeout(limite, () => r.destroy(new Error("sem resposta do Ollama"))); r.on("error", falha); r.end(corpo ? JSON.stringify(corpo) : undefined);
  });
}
const exeOllama = (local = process.env.LOCALAPPDATA) => { const p = local ? path.join(local, "Programs", "Ollama", "ollama.exe") : ""; return p && fs.existsSync(p) ? p : ""; };
// { ligado, instalado, faltam: [modelos] }
async function estadoQwen({ url = URL_OLLAMA, exe = exeOllama() } = {}) {
  try {
    const tem = new Set((JSON.parse(await pedeOllama(url, "/api/tags")).models || []).map((m) => m.name));
    return { ligado: true, instalado: true, faltam: MODELOS_QWEN.filter((m) => !tem.has(m)) };
  } catch (e) { return { ligado: false, instalado: !!exe, faltam: MODELOS_QWEN.slice() }; }
}
// espera o Ollama responder (depois do instalador, ou de ligar)
async function esperaOllama({ url = URL_OLLAMA, limite = 60000, passo = 2000 } = {}) {
  const fim = Date.now() + limite;
  for (;;) { const e = await estadoQwen({ url }); if (e.ligado) return e; if (Date.now() > fim) return null; await new Promise((r) => setTimeout(r, passo)); }
}
// instalado mas fechado: liga escondido
async function ligaOllama({ exe = exeOllama() } = {}) {
  if (!exe) throw new Error("O Ollama não está instalado.");
  const p = cp.spawn(exe, ["serve"], { detached: true, stdio: "ignore", windowsHide: true }); p.on("error", () => {}); p.unref();
  const e = await esperaOllama({ limite: 40000 }); if (!e) throw new Error("O Ollama não ligou. Abra o Ollama pelo menu Iniciar e tente de novo."); return e;
}
// baixa um modelo. progresso(feito, total) em bytes. Se cair no meio, pedir de novo continua de onde parou
async function baixaModelo(modelo, progresso, { url = URL_OLLAMA } = {}) {
  let erro = "", fim = false; const partes = new Map();
  await pedeOllama(url, "/api/pull", { corpo: { model: modelo, stream: true }, limite: 300000, linha: (l) => {
    let j; try { j = JSON.parse(l); } catch (e) { return; }
    if (j.error) erro = j.error; if (j.status === "success") fim = true;
    if (j.digest && j.total) { partes.set(j.digest, [j.completed || 0, j.total]); if (progresso) { let f = 0, t = 0; for (const [a, b] of partes.values()) { f += a; t += b; } progresso(f, t); } }
  } });
  if (erro) throw new Error(modelo + ": " + erro); if (!fim) throw new Error(modelo + ": o download parou no meio. Clique de novo pra continuar de onde parou.");
}
module.exports = { MODELOS_QWEN, EXE_OLLAMA, estadoQwen, esperaOllama, ligaOllama, baixaModelo, exeOllama };
