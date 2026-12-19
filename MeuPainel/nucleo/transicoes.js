// nucleo/transicoes.js — vídeos das transições (flash e luz)
const cp = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

// Flash branco transparente (0,5 s; pico em 0,07 s). Gera uma vez e guarda.
function flashTransicao(cfg = {}) {
  const dir = path.join(os.homedir(), "AppData", "Roaming", "MeuPainel", "luzes"); fs.mkdirSync(dir, { recursive: true });
  const saida = path.join(dir, "feital-flash.mov");
  if (fs.existsSync(saida)) return saida;
  const A = "if(lt(T,0.07),T/0.07,pow(max(0,1-(T-0.07)/0.4),2))";
  const r = cp.spawnSync(cfg.ffmpeg || "ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=black:s=108x192:r=30:d=0.5,format=rgba",
    "-vf", `geq=r='255':g='250':b='240':a='255*${A}',scale=1080:1920`, "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", saida], { windowsHide: true });
  if (r.status !== 0 || !fs.existsSync(saida)) throw new Error("não consegui gerar o flash: " + String(r.stderr || "").slice(-300));
  return saida;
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

module.exports = { flashTransicao, luzesTransicao };
