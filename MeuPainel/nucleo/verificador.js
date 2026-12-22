// nucleo/verificador.js — 🩺 Verificar os 3 apps (painel, Feital Pop, Feital Voz): arquivos no lugar, programas abrindo,
// app respondendo e versão. Só lê; quem conserta são os botões da tela (partes/verificador.js).
// Cada item: { app, nome, estado: "ok" | "aviso" | "erro" | "opcional", texto, acao? }
const fs = require("fs"), path = require("path"), http = require("http"), cp = require("child_process");
const { versaoMaior } = require("./atualizar.js"), { iaDoRosto } = require("./camera.js");
const REPO_VOZ = "alerrandrofeital-svg/feital-voz", EXE_VOZ = /^Feital-Voz-Instalador\.exe$/i;

// arquivo existe e tem pelo menos "min" bytes (antivírus e download cortado deixam arquivo vazio ou pela metade)
function temArquivo(p, min = 1) { try { const s = fs.statSync(p); return s.isDirectory() || s.size >= min; } catch (e) { return false; } }
// o programa abre? (código de saída não importa: o whisper responde a ajuda com código diferente de 0 em algumas versões)
function abre(exe, args, limite = 15000) {
  return new Promise((ok) => {
    let p, t, saiu = false; const fim = (v) => { if (saiu) return; saiu = true; clearTimeout(t); ok(v); };
    try { p = cp.spawn(exe, args, { windowsHide: true }); } catch (e) { return ok({ ok: false, erro: e.message }); }
    let s = ""; p.stdout.on("data", (d) => (s += d)); p.stderr.on("data", (d) => (s += d));
    p.on("error", (e) => fim({ ok: false, erro: e.code === "ENOENT" ? "não encontrado" : e.message }));
    p.on("close", (c) => fim(s.trim() ? { ok: true, saida: s } : { ok: false, erro: "não abriu (código " + c + ")" }));
    t = setTimeout(() => { try { p.kill(); } catch (e) {} fim({ ok: false, erro: "travou ao abrir" }); }, limite);
  });
}
function pedeLocal(porta, rota, { metodo = "GET", limite = 2500 } = {}) {
  return new Promise((ok, falha) => {
    const r = http.request({ host: "127.0.0.1", port: porta, path: rota, method: metodo }, (res) => {
      let s = ""; res.setEncoding("utf8"); res.on("data", (d) => (s += d));
      res.on("end", () => { try { if (res.statusCode >= 400) throw new Error("respondeu " + res.statusCode); ok(JSON.parse(s)); } catch (e) { falha(e); } });
    });
    r.on("error", falha); r.setTimeout(limite, () => r.destroy(new Error("não respondeu"))); r.end();
  });
}
// linha da versão. nova = release do GitHub, ou null quando não deu pra perguntar
function itemVersao(app, tenho, nova, acao) {
  if (!nova) return { app, nome: "Versão", estado: "aviso", texto: "você tem a " + tenho + "; não consegui perguntar ao GitHub qual é a mais nova (internet?)" };
  if (versaoMaior(nova.versao, tenho)) return { app, nome: "Versão", estado: "aviso", texto: "você tem a " + tenho + " e já saiu a " + nova.versao, acao };
  return { app, nome: "Versão", estado: "ok", texto: tenho + " (a mais nova)" };
}

// ---------- painel ----------
// portatil = instalado pelo Setup (os programas moram dentro do painel; reinstalar conserta)
// qwen = resultado do estadoQwen(); transc = resultado do estadoTransc(); musicas = quantas o painel acha
const TEM_ROSTO = (c) => { try { return !!iaDoRosto(c); } catch (e) { return false; } };
async function verificaPainel({ cfg, versao, nova, portatil = false, qwen = null, transc = null, musicas = null }) {
  const app = "painel", conserto = portatil ? "reinstalar-painel" : undefined, out = [itemVersao(app, versao, nova, "atualizar-painel")];
  const ruim = (nome, texto) => out.push({ app, nome, estado: "erro", texto, acao: conserto }), bom = (nome, texto) => out.push({ app, nome, estado: "ok", texto });
  const probe = path.isAbsolute(cfg.ffmpeg) ? path.join(path.dirname(cfg.ffmpeg), "ffprobe" + path.extname(cfg.ffmpeg)) : "ffprobe";
  const [f, p, w, n] = await Promise.all([abre(cfg.ffmpeg, ["-version"]), abre(probe, ["-version"]), abre(cfg.whisper, ["--help"]), abre(cfg.node, ["--version"])]);
  if (f.ok && p.ok) bom("Vídeo e áudio (FFmpeg)", "abrindo"); else ruim("Vídeo e áudio (FFmpeg)", (f.ok ? "ffprobe: " + p.erro : "ffmpeg: " + f.erro));
  if (!w.ok) ruim("Transcrição (whisper)", w.erro);
  else if (!temArquivo(cfg.modelo, 50e6)) ruim("Transcrição (whisper)", "o modelo de voz não está lá ou veio incompleto");
  else bom("Transcrição (whisper)", "abrindo, modelo no lugar");
  if (!n.ok) ruim("Legendas animadas", "Node: " + n.erro); else if (!temArquivo(cfg.hyperframes)) ruim("Legendas animadas", "o HyperFrames não está no lugar"); else bom("Legendas animadas", "Node e HyperFrames no lugar");
  let sons = 0; try { sons = fs.readdirSync(cfg.pastaSfx).filter((x) => /\.(wav|mp3)$/i.test(x)).length; } catch (e) {}
  if (sons) bom("Sons padrão", sons + " sons"); else ruim("Sons padrão", "a pasta de sons está vazia ou não existe");
  if (cfg.python && temArquivo(cfg.python) && temArquivo(path.join(cfg.indice || "", "servidor.py"))) bom("Busca de b-roll por IA", "instalada");
  else out.push({ app, nome: "Busca de b-roll por IA", estado: "aviso", texto: "falta o pacote Setup Feital Studio IA; sem ele não tem busca de b-roll", acao: portatil ? "instalar-ia" : undefined });
  if (TEM_ROSTO(cfg)) bom("Câmera no rosto", "instalada");
  else out.push({ app, nome: "Câmera no rosto", estado: "aviso", texto: "falta o pacote Setup Feital Studio IA 1.1.0 ou mais novo", acao: portatil ? "instalar-ia" : undefined });
  if (transc) {
    const falta = [transc.placa && !transc.gpu && "a transcrição na placa de vídeo (mais rápida)", !transc.turbo && "o modo Precisa"].filter(Boolean), nome = "Transcrição rápida e Precisa";
    if (falta.length) out.push({ app, nome, estado: "aviso", texto: "falta " + falta.join(" e "), acao: "instalar-transc" });
    else bom(nome, transc.gpu ? "na placa de vídeo, com o modo Precisa" : "modo Precisa pronto, no processador (sem placa NVIDIA)");
  }
  if (qwen) {
    if (qwen.ligado && !qwen.faltam.length) bom("Qwen (lê o roteiro e casa o material)", "ligado, com os 2 modelos");
    else out.push({ app, nome: "Qwen (lê o roteiro e casa o material)", estado: "aviso", acao: "instalar-qwen", texto: qwen.ligado ? "falta baixar: " + qwen.faltam.join(" e ") : qwen.instalado ? "o Ollama está instalado, mas fechado" : "não instalado; sem ele o painel casa só pela imagem e erra mais" });
  }
  if (musicas != null) out.push(musicas ? { app, nome: "Músicas", estado: "ok", texto: musicas + " nas pastas" } : { app, nome: "Músicas", estado: "aviso", texto: "nenhuma nas pastas de música" });
  return out;
}

// ---------- Feital Pop ----------
// ligar() = liga o Pop se preciso, confere o contrato com o painel e devolve { versao }; joga erro se não der
async function verificaPop({ dir, ligar, portatil = false }) {
  const app = "pop", conserto = portatil ? "reinstalar-painel" : undefined;
  const faltam = ["server.mjs", "comum", "modelos", "public"].filter((x) => !temArquivo(path.join(dir, x)));
  if (faltam.length) return [{ app, nome: "Arquivos", estado: "erro", texto: "faltam: " + faltam.join(", "), acao: conserto }];
  const out = [{ app, nome: "Arquivos", estado: "ok", texto: "no lugar" }];
  try { const r = await ligar(); out.push({ app, nome: "Funcionando", estado: "ok", texto: "versão " + r.versao + ", combina com este painel" }); }
  catch (e) { out.push({ app, nome: "Funcionando", estado: "erro", texto: String(e.message || e), acao: conserto }); }
  return out;
}

// ---------- Feital Voz ----------
const dirVoz = (local = process.env.LOCALAPPDATA) => (local ? path.join(local, "Programs", "Feital Voz") : "");
// porta 3911 = o instalado (3910 é o de desenvolvimento, que não se atualiza)
async function verificaVoz({ dir = dirVoz(), nova, porta = 3911 } = {}) {
  const app = "voz"; let versao = "";
  if (!dir || !temArquivo(dir)) return [{ app, nome: "Instalação", estado: "opcional", texto: "não instalado neste computador", acao: nova && nova.exe ? "instalar-voz" : undefined }];
  try { versao = fs.readFileSync(path.join(dir, "versao.txt"), "utf8").replace(/^\uFEFF/, "").trim(); } catch (e) {}
  const faltam = ["server.mjs", "public/app.js", "abrir.vbs", "node"].filter((x) => !temArquivo(path.join(dir, x)));
  if (!versao) faltam.push("versao.txt");
  if (faltam.length) return [{ app, nome: "Arquivos", estado: "erro", texto: "faltam: " + faltam.join(", "), acao: nova && nova.exe ? "instalar-voz" : undefined }];
  const out = [itemVersao(app, versao, nova, "atualizar-voz"), { app, nome: "Arquivos", estado: "ok", texto: "no lugar" }];
  let est = null; try { est = await pedeLocal(porta, "/api/atualizacao"); } catch (e) {}
  if (!est) out.push({ app, nome: "Aberto agora", estado: "opcional", texto: "fechado (só precisa abrir quando for usar)" });
  else if (est.pronta && versaoMaior(est.pronta, est.versao)) out.push({ app, nome: "Aberto agora", estado: "aviso", texto: "a " + est.pronta + " já foi baixada; ele reinicia sozinho quando ficar parado 1 minuto" });
  else out.push({ app, nome: "Aberto agora", estado: "ok", texto: "respondendo" });
  let manda = false; try { manda = fs.readFileSync(path.join(dir, "server.mjs"), "utf8").includes(".roteiro.json"); } catch (e) {}
  out.push(manda ? { app, nome: "Texto para a legenda", estado: "ok", texto: "este Voz manda o roteiro para o painel" }
    : { app, nome: "Texto para a legenda", estado: "aviso", texto: "este Voz ainda não manda o roteiro para o painel; a legenda usa a transcrição" });
  return out;
}
// o Voz aberto baixa e troca os próprios arquivos (pode levar um tempo). Devolve o estado dele
const atualizaVozAberto = (porta = 3911) => pedeLocal(porta, "/api/atualizacao", { metodo: "POST", limite: 180000 });

const PESO = { ok: 0, opcional: 0, aviso: 1, erro: 2 };
const piorEstado = (itens) => ["ok", "aviso", "erro"][Math.max(0, ...itens.map((i) => PESO[i.estado]))];
module.exports = { temArquivo, abre, itemVersao, verificaPainel, verificaPop, verificaVoz, atualizaVozAberto, piorEstado, dirVoz, REPO_VOZ, EXE_VOZ };
