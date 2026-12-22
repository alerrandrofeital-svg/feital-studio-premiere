// nucleo/audio.js — nível da voz e trilha (ganho fixo)
const cp = require("child_process");
const fs = require("fs");
const path = require("path");
const { rodar } = require("./base.js");

// Onde a música toca de verdade: {dur, ini, fim} em segundos (sem o silêncio/fade do começo e do fim)
function trechoUtil(musica, cfg = {}) {
  return new Promise((ok) => {
    const p = cp.spawn(cfg.ffmpeg || "ffmpeg", ["-v", "error", "-i", musica, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], { windowsHide: true });
    const ps = []; p.stdout.on("data", (d) => ps.push(d)); p.stderr.on("data", () => {}); p.on("error", () => ok(null));
    p.on("close", () => {
      const b = Buffer.concat(ps), J = 2000, n = Math.floor(b.length / 2 / J), e = [];   // janelas de 0,25 s
      if (!n) return ok(null);
      for (let k = 0; k < n; k++) { let q = 0; for (let i = 0; i < J; i++) { const v = b.readInt16LE((k * J + i) * 2) / 32768; q += v * v; } e.push(10 * Math.log10(q / J + 1e-10)); }
      const med = e.slice().sort((x, y) => x - y)[Math.floor(n / 2)];
      const ini = e.findIndex((x) => x > med - 10); let fim = n - 1; while (fim > ini && e[fim] <= med - 7) fim--;
      ok({ dur: b.length / 2 / 8000, ini: ini * 0.25, fim: (fim + 1) * 0.25 });
    });
  });
}
// Música mais curta que o vídeo: repete misturando o fim com o começo (4 s), em vez de sumir e recomeçar do zero.
// Devolve o .wav pronto, ou null se não precisa (a música já cobre) ou se ela é curta demais pra emendar.
async function musicaEmendada({ musica, dur, saida, cfg = {}, inicio = 0, mistura = 4 }) {
  const u = await trechoUtil(musica, cfg); if (!u || u.dur - inicio >= dur) return null;
  const volta = u.fim - u.ini, x = Math.min(mistura, volta / 4), prim = u.fim - inicio;
  if (volta < 8 || prim < 2 * x) return null;
  const n = 1 + Math.max(1, Math.ceil((dur - prim) / (volta - x))); if (n > 60) return null;
  const ins = []; let fc = "", ult = "[m0]";
  for (let k = 0; k < n; k++) {
    ins.push("-ss", (k ? u.ini : inicio).toFixed(3), "-t", (k ? volta : prim).toFixed(3), "-i", musica);
    fc += "[" + k + ":a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[m" + k + "];";
  }
  for (let k = 1; k < n; k++) { fc += ult + "[m" + k + "]acrossfade=d=" + x.toFixed(3) + ":c1=qsin:c2=qsin[x" + k + "];"; ult = "[x" + k + "]"; }
  await rodar(cfg.ffmpeg || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...ins, "-filter_complex", fc + ult + "atrim=0:" + dur.toFixed(3) + "[a]", "-map", "[a]", "-c:a", "pcm_s16le", saida]);
  return saida;
}

// Monta a voz da V1/A1 (clipes nos tempos da sequência), repete/corta a música até "dur",
// e comprime a música guiada pela voz. Sai um .wav pronto pra entrar numa trilha de áudio em 0 s.
async function trilhaComDucking({ clipes, musica, dur, saida, cfg, volume = 0.22, inicioMusica = 0, abaixar = 10, abaixo = 16 }) {
  const ff = cfg.ffmpeg || "ffmpeg";
  const emendada = await musicaEmendada({ musica, dur, saida: saida.replace(/\.wav$/i, "") + "-emenda.wav", cfg, inicio: inicioMusica });
  if (emendada) { musica = emendada; inicioMusica = 0; }
  const usados = clipes.filter((c) => c.midia && fs.existsSync(c.midia));
  if (!usados.length) throw new Error("Nenhum clipe com mídia na V1/A1 pra servir de voz.");
  const midias = [...new Set(usados.map((c) => c.midia))];
  let fc = "";
  const voz = usados.map((c, k) => {
    const i = midias.indexOf(c.midia);
    fc += "[" + i + ":a]atrim=" + c.entrada.toFixed(3) + ":" + c.saida.toFixed(3) + ",asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,adelay=" + Math.round(c.inicio * 1000) + ":all=1[v" + k + "];";
    return "[v" + k + "]";
  });
  // 1) monta a voz-guia num arquivo e mede o volume médio dela
  const guiaArq = saida.replace(/\.wav$/i, "") + "-guia.wav";
  await rodar(ff, ["-hide_banner", "-loglevel", "error", "-y", ...midias.flatMap((m) => ["-i", m]), "-filter_complex",
    fc + voz.join("") + "amix=inputs=" + voz.length + ":normalize=0:dropout_transition=0,apad=whole_dur=" + dur.toFixed(3) + ",atrim=0:" + dur.toFixed(3) + "[g]", "-map", "[g]", "-c:a", "pcm_s16le", guiaArq]);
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
  for (const f of [guiaArq, emendada]) if (f) try { fs.unlinkSync(f); } catch (e) {}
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

module.exports = { trilhaComDucking, trechoUtil, musicaEmendada, audioDosPedacos, chavesDucking, medirLoudness, comGanho, nivelarPara, sfxNivelado };
