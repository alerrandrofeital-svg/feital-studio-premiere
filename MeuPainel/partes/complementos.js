// partes/complementos.js — 🧠 o que completa o painel: Qwen (Ollama) e o pacote Feital Studio IA. Os botões moram no 🩺 Verificar
let qwenBaixando = false;
const avisaVer = (t) => { $("ver_andamento").textContent = t; };
// roda fora do "ocupado": são uns 13 GB, e dá pra editar enquanto baixa
async function instalaQwen() {
  if (qwenBaixando) { log("O Qwen já está sendo baixado.", "aviso"); return; }
  qwenBaixando = true;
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
  qwenBaixando = false;
}
async function instalaIA() {
  const r = await nucleo.ultimaVersao(undefined, nucleo.EXE_IA); if (!r.exe) throw new Error("O Setup Feital Studio IA não está na página da versão " + r.versao + ". Procure nas versões anteriores do GitHub.");
  await baixaEAbre(r.exe, "Feche o Premiere quando ele pedir. Depois, em Ajustes, escolha as suas pastas e atualize o índice.");
}
