// nucleo/timeline.js — ler a timeline: cores e cenas
const fs = require("fs");

// Cores que você deu aos clipes DIRETO na timeline: o script do Premiere não lê, mas o projeto salvo (.prproj) guarda.
// Lê a trilha (tipo "a"/"v", idx 0 = A1/V1) da sequência (pelo ID ou nome) e devolve [{inicio, fim, rot}] em segundos.
function coresDaTimeline(arqProj, seqId, seqNome, tipo, idx) {
  const zlib = require("zlib"), TPS = 254016000000;
  const xml = zlib.gunzipSync(fs.readFileSync(arqProj)).toString("utf8");
  const obj = {}, re = /<(\w+) Object(?:ID|UID)="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g;
  let m;
  while ((m = re.exec(xml))) obj[m[2]] = { tag: m[1], corpo: m[3] };
  let seq = obj[seqId] && obj[seqId].tag === "Sequence" ? obj[seqId] : null;
  if (!seq) seq = Object.values(obj).find((o) => o.tag === "Sequence" && (o.corpo.match(/<Name>([^<]*)<\/Name>/) || [])[1] === seqNome) || null;
  if (!seq) return null;
  const grupoTag = tipo === "v" ? "VideoTrackGroup" : "AudioTrackGroup";
  let grupo = null;
  for (const g of seq.corpo.matchAll(/ObjectRef="(\d+)"/g)) { const o = obj[g[1]]; if (o && o.tag === grupoTag) { grupo = o; break; } }
  if (!grupo) return null;
  const tr = [...grupo.corpo.matchAll(/<Track Index="(\d+)" ObjectURef="([^"]+)"/g)].find((t) => +t[1] === idx);
  const trilha = tr && obj[tr[2]];
  if (!trilha) return null;
  const out = [];
  for (const ti of trilha.corpo.matchAll(/<TrackItem Index="\d+" ObjectRef="(\d+)"/g)) {
    const it = obj[ti[1]]; if (!it) continue;
    const ini = +(it.corpo.match(/<Start>(-?\d+)<\/Start>/) || [0, 0])[1], fim = +(it.corpo.match(/<End>(-?\d+)<\/End>/) || [0, 0])[1];
    const sub = obj[(it.corpo.match(/<SubClip ObjectRef="(\d+)"/) || [])[1]];
    const clip = sub && obj[(sub.corpo.match(/<Clip ObjectRef="(\d+)"/) || [])[1]];
    const rot = clip ? +((clip.corpo.match(/LabelColors\.(\d+)</) || [0, -1])[1]) : -1;
    out.push({ inicio: ini / TPS, fim: fim / TPS, rot });
  }
  return out;
}
// Cenas da timeline: o que está na tela em cada instante. "avatar" = a V1 aparecendo (quem fala); "broll" = algo por cima dela
// (ou a V1 vazia). Cenas curtas (< minimo) são engolidas pela vizinha, pra legenda não trocar de estilo num piscar.
function cenasDaTimeline(mapa, { minimo = 0.6 } = {}) {
  const vis = (mapa.video || []).filter((c) => !c.extra && c.midia && c.fim - c.ini > 0.0005);
  const fim = Math.max(mapa.duracao || 0, ...vis.map((c) => c.fim), 0);
  if (!fim) return [];
  const bordas = [...new Set([0, fim, ...vis.flatMap((c) => [+c.ini.toFixed(4), +c.fim.toFixed(4)])])].filter((t) => t >= 0 && t <= fim).sort((a, b) => a - b);
  let cenas = [];
  for (let i = 0; i + 1 < bordas.length; i++) {
    const a = bordas[i], b = bordas[i + 1], m = (a + b) / 2;
    const top = vis.filter((c) => c.ini <= m && c.fim > m).sort((x, y) => y.tr - x.tr)[0];
    const tipo = top && top.tr === 0 ? "avatar" : "broll";
    const u = cenas[cenas.length - 1];
    if (u && u.tipo === tipo) u.fim = b; else cenas.push({ ini: a, fim: b, tipo });
  }
  // engole as curtas
  let mudou = true;
  while (mudou && cenas.length > 1) {
    mudou = false;
    const k = cenas.findIndex((c) => c.fim - c.ini < minimo);
    if (k < 0) break;
    const viz = k === 0 ? 1 : k === cenas.length - 1 ? k - 1 : (cenas[k - 1].fim - cenas[k - 1].ini >= cenas[k + 1].fim - cenas[k + 1].ini ? k - 1 : k + 1);
    cenas[viz] = { ini: Math.min(cenas[viz].ini, cenas[k].ini), fim: Math.max(cenas[viz].fim, cenas[k].fim), tipo: cenas[viz].tipo };
    cenas.splice(k, 1); mudou = true;
    for (let i = cenas.length - 1; i > 0; i--) if (cenas[i].tipo === cenas[i - 1].tipo) { cenas[i - 1].fim = cenas[i].fim; cenas.splice(i, 1); }
  }
  return cenas.map((c) => ({ ini: +c.ini.toFixed(3), fim: +c.fim.toFixed(3), tipo: c.tipo }));
}

module.exports = { coresDaTimeline, cenasDaTimeline };
