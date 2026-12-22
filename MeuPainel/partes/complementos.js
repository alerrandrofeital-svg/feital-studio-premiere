// partes/complementos.js — 🧠 o que completa o painel: Qwen (Ollama), transcrição na placa de vídeo e o pacote Feital Studio IA. Os botões moram no 🩺 Verificar
let baixandoAgora = "";   // um download grande por vez
const avisaVer = (t) => { $("ver_andamento").textContent = t; };
// roda fora do "ocupado": são uns 13 GB, e dá pra editar enquanto baixa
async function instalaQwen() {
  if (baixandoAgora) { log("Espere terminar o download de agora (" + baixandoAgora + ").", "aviso"); return; }
  baixandoAgora = "Qwen";
  try {
    let e = await nucleo.estadoQwen();
    if (!e.ligado && e.instalado) { log("🧠 Ligando o Ollama…"); e = await nucleo.ligaOllama(); }
    if (!e.ligado) {
      const pasta = path.join(require("os").homedir(), "Downloads"), dest = path.join(fs.existsSync(pasta) ? pasta : require("os").tmpdir(), "OllamaSetup.exe");
      log("🧠 Baixando o Ollama do site oficial (uns 2 GB). Pode continuar editando.");
      let ult = -1;
      await nucleo.baixarInstalador({ url: nucleo.EXE_OLLAMA }, dest, (f, t) => { const p = t ? Math.floor((100 * f) / t) : 0; if (p > ult) { ult = p; avisaVer("Ollama: " + p + "%"); } });
      cpr.spawn("cmd.exe", ["/c", "start", "", dest], { detached: true, stdio: "ignore", windowsHide: true }).unref();
      log("🧠 Instalador do Ollama aberto. Clique em Install; o painel continua sozinho depois.", "ok"); avisaVer("Esperando você concluir o instalador do Ollama…");
      e = await nucleo.esperaOllama({ limite: 20 * 60000 }); if (!e) throw new Error("não vi o Ollama ligar. Termine a instalação dele e clique de novo.");
    }
    for (const m of e.faltam) {
      log("🧠 Baixando " + m + " (uns 5 a 6 GB)…"); let ult = -1;
      await nucleo.baixaModelo(m, (f, t) => { const p = Math.floor((100 * f) / t); if (p !== ult) { ult = p; avisaVer(m + ": " + p + "% de " + (t / 1e9).toFixed(1) + " GB"); } });
      log("✅ " + m + " pronto.", "ok");
    }
    avisaVer("🧠 Qwen pronto."); log("✅ Qwen pronto: o B-roll e o Material do bloco já usam.", "ok");
  } catch (x) { avisaVer("Qwen: " + x.message); log("Qwen: " + x.message, "erro"); }
  baixandoAgora = "";
}
// baixa (ou reaproveita o que já está inteiro) e confere com o arquivo oficial
async function baixaConferido(item, dest) {
  if (!fs.existsSync(dest) || fs.statSync(dest).size !== item.tamanho) { let ult = -1; await nucleo.baixarInstalador(item, dest, (f, t) => { const p = t ? Math.floor((100 * f) / t) : 0; if (p > ult) { ult = p; avisaVer(item.nome + ": " + p + "% de " + (item.tamanho / 1e9).toFixed(1) + " GB"); } }); }
  avisaVer("Conferindo " + item.nome + "…"); return nucleo.confereArquivo(dest, item);
}
// ⚡ placa NVIDIA: whisper na placa. Todo PC: modelo do modo Precisa. Também roda fora do "ocupado"
async function instalaTransc() {
  if (baixandoAgora) { log("Espere terminar o download de agora (" + baixandoAgora + ").", "aviso"); return; }
  baixandoAgora = "transcrição";
  try {
    const small = $("c_modelo").value.trim(), e = await nucleo.estadoTransc({ modelo: small }), raiz = nucleo.RAIZ_GPU; fs.mkdirSync(raiz, { recursive: true });
    let semGpu = "";
    if (e.placa && !e.gpu) try {
      log("⚡ " + e.placa + ": baixando a transcrição na placa de vídeo (0,7 GB). Pode continuar editando.");
      const zip = await baixaConferido(nucleo.PACOTE_GPU, path.join(raiz, nucleo.PACOTE_GPU.nome)); avisaVer("Instalando e testando na placa de vídeo…");
      await nucleo.instalaGpu(zip, { modelo: small, ffmpeg: cfg().ffmpeg }); fs.unlinkSync(zip); log("✅ Transcrição na placa de vídeo pronta.", "ok");
    } catch (x) { semGpu = x.message; log("Placa de vídeo: " + semGpu + ". A transcrição continua no processador.", "aviso"); }   // o modo Precisa ainda vale
    if (!e.turbo) { log("⚡ Baixando o modelo do modo Precisa (1,6 GB)…"); await baixaConferido(nucleo.MODELO_TURBO, path.join(raiz, nucleo.MODELO_TURBO.nome)); log("✅ Modo Precisa pronto. Escolha em Ajustes → Transcrição.", "ok"); }
    avisaVer(semGpu ? "Modo Precisa pronto. Placa de vídeo: " + semGpu : "⚡ Transcrição pronta.");
  } catch (x) { avisaVer("Transcrição: " + x.message); log("Transcrição: " + x.message, "erro"); }
  baixandoAgora = "";
}
async function instalaIA() {
  const r = await nucleo.ultimaVersao(undefined, nucleo.EXE_IA); if (!r.exe) throw new Error("O Setup Feital Studio IA não está na página da versão " + r.versao + ". Procure nas versões anteriores do GitHub.");
  await baixaEAbre(r.exe, "Feche o Premiere quando ele pedir. Depois, em Ajustes, escolha as suas pastas e atualize o índice.");
}
