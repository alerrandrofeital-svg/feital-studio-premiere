// nucleo/whisper-gpu.js — ⚡ transcrição igual em todo PC: whisper na placa NVIDIA + modelo large-v3-turbo (modo Precisa).
// Mora em <usuário>/whisper-cuda, fora do painel: sobrevive a reinstalar. Versões fixas, conferidas pelo sha256.
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process"), crypto = require("crypto");
const RAIZ_GPU = path.join(os.homedir(), "whisper-cuda");
const SYS = path.join(process.env.SystemRoot || "C:\\Windows", "System32");
const PACOTE_GPU = { nome: "whisper-bin-win-cuda-12.4.0-x64.zip", tamanho: 735571214, sha: "34f872ce724ca1ff0a4afca481853e5ee74250f8cb22153e499f953562846039", url: "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-win-cuda-12.4.0-x64.zip" };
const MODELO_TURBO = { nome: "ggml-large-v3-turbo.bin", tamanho: 1624555275, sha: "1fc70f774d38eb169993ac391eea357ef47c88757ef72ee5943879b7e8e2bc69", url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin" };

const exeGpu = (raiz = RAIZ_GPU) => path.join(raiz, "Release", "whisper-cli.exe");
// o turbo pode estar do lado do modelo small (PC do editor) ou na pasta da placa de vídeo. "" = não tem (ou veio cortado)
function acheTurbo(modeloSmall, raiz = RAIZ_GPU) {
  for (const p of [modeloSmall && path.join(path.dirname(modeloSmall), MODELO_TURBO.nome), path.join(raiz, MODELO_TURBO.nome)]) try { if (p && fs.statSync(p).size === MODELO_TURBO.tamanho) return p; } catch (e) {}
  return "";
}
// nome da placa NVIDIA, ou "" (sem placa ou sem driver)
function placaNvidia(smi = path.join(SYS, "nvidia-smi.exe")) {
  return new Promise((ok) => { try { cp.execFile(smi, ["--query-gpu=name", "--format=csv,noheader"], { windowsHide: true, timeout: 8000 }, (e, s) => ok(e ? "" : String(s).trim().split(/\r?\n/)[0])); } catch (e) { ok(""); } });
}
async function estadoTransc({ modelo = "", raiz = RAIZ_GPU, placa } = {}) {
  return { placa: placa === undefined ? await placaNvidia() : placa, gpu: fs.existsSync(exeGpu(raiz)), turbo: !!acheTurbo(modelo, raiz) };
}
function sha256(arq) { return new Promise((ok, falha) => { const h = crypto.createHash("sha256"); fs.createReadStream(arq).on("data", (d) => h.update(d)).on("end", () => ok(h.digest("hex"))).on("error", falha); }); }
async function confereArquivo(arq, item) {
  if ((await sha256(arq)) === item.sha) return arq;
  fs.unlinkSync(arq); throw new Error(item.nome + ": o arquivo baixado não confere com o oficial. Apaguei; clique de novo.");
}
const roda = (exe, args, limite) => new Promise((ok, falha) => cp.execFile(exe, args, { windowsHide: true, timeout: limite, maxBuffer: 1 << 26 }, (e, so, se) => (e ? falha(new Error(String(se || e.message).trim().split(/\r?\n/).pop())) : ok(so + se))));
// abre o .zip numa pasta de teste, transcreve 1 s de silêncio e só então põe no lugar: placa ou driver que não servem não quebram a transcrição
async function instalaGpu(zip, { modelo, ffmpeg = "ffmpeg", raiz = RAIZ_GPU } = {}) {
  const tmp = raiz + ".teste"; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  try {
    await roda(path.join(SYS, "tar.exe"), ["-xf", zip, "-C", tmp], 300000);
    const wav = path.join(tmp, "teste.wav"); await roda(ffmpeg, ["-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "1", wav], 30000);
    const s = await roda(exeGpu(tmp), ["-m", modelo, "-l", "pt", "-f", wav], 120000);
    if (!/CUDA0/i.test(s)) throw new Error("a transcrição não usou a placa de vídeo. Atualize o driver da NVIDIA e tente de novo");
    fs.mkdirSync(raiz, { recursive: true }); fs.rmSync(path.join(raiz, "Release"), { recursive: true, force: true }); fs.renameSync(path.join(tmp, "Release"), path.join(raiz, "Release"));
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
}
module.exports = { RAIZ_GPU, PACOTE_GPU, MODELO_TURBO, exeGpu, acheTurbo, placaNvidia, estadoTransc, confereArquivo, instalaGpu };
