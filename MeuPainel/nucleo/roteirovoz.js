// Onde estão os textos do Feital Voz (audios/<nome>.roteiro.json), pra legenda usar o roteiro e o whisper só dar o tempo.
// Acha os projetos em qualquer pasta: as padrão, a pasta escolhida nas configurações do Feital Voz e a pasta de cada
// projeto salva nos dados dele. Lê também o manifesto.json do "Exportar escolhidos" (exportações antigas, sem .roteiro.json).
const fs = require("fs"), path = require("path");
const baseRoteiro = (f) => path.basename(String(f)).replace(/(\.(mp3|wav|m4a|mp4|mov|webm|roteiro\.json|json))+$/i, "").replace(/-nivelado-\d+LUFS$/i, "").replace(/\s*\(\d+\)$/, "").toLowerCase();
const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } };
const lista = (d) => { try { return fs.readdirSync(d); } catch (e) { return []; } };

// pastas de projeto do Feital Voz neste PC
function pastasFeitalVoz({ home, appdata, editor }) {
  const pastas = new Set(), raizes = new Set();
  if (editor) raizes.add(path.join(editor, "entrada", "Feital Voz"));
  if (home) raizes.add(path.join(home, "Documents", "Feital Voz"));
  // instalado: config em %APPDATA%\Feital Voz\config.json ("pasta" = onde ficam os projetos; "dados" = dados do app)
  const cfgs = [appdata && path.join(appdata, "Feital Voz", "config.json"), editor && path.join(editor, "projetos", "ferramentas", "feital-voz", "dados", "config.json")].filter(Boolean);
  const dados = new Set(editor ? [path.join(editor, "projetos", "ferramentas", "feital-voz", "dados")] : []);
  for (const f of cfgs) { const c = lerJson(f); if (!c) continue; if (c.pasta) { raizes.add(c.pasta); dados.add(path.join(c.pasta, "_dados do app")); } if (c.dados) dados.add(c.dados); }
  for (const r of raizes) { dados.add(path.join(r, "_dados do app")); for (const p of lista(r)) pastas.add(path.join(r, p)); }
  // a pasta que cada projeto guardou (pode estar em qualquer lugar)
  for (const d of dados) for (const slug of lista(path.join(d, "projetos"))) { const p = lerJson(path.join(d, "projetos", slug, "projeto.json")); if (p && p.pasta) pastas.add(p.pasta); }
  return [...pastas];
}
// { base do nome do áudio → caminho do .roteiro.json ou {texto, original} (do manifesto) }
function indiceRoteiros(pastas) {
  const idx = {};
  for (const p of pastas) for (const d of [path.join(p, "audios"), path.join(p, "audios", "escolhidos")]) {
    const arqs = lista(d);
    const man = arqs.filter((f) => /^manifesto.*\.json$/i.test(f)).map((f) => lerJson(path.join(d, f))).filter(Boolean);
    for (const m of man) for (const s of m.segmentos || []) if (s.audio && (s.textoFalado || s.textoOriginal)) {
      const k = baseRoteiro(s.audio); if (!idx[k]) idx[k] = { app: "Feital Voz", texto: s.textoFalado || s.textoOriginal, ...(s.textoOriginal && s.textoOriginal !== s.textoFalado ? { original: s.textoOriginal } : {}) };
    }
    for (const f of arqs) if (f.toLowerCase().endsWith(".roteiro.json")) idx[baseRoteiro(f)] = path.join(d, f);   // o arquivo vale mais que o manifesto
  }
  return idx;
}
// 📄 texto avulso (áudio feito fora: Fish Audio, gravação…): .json de blocos do Feital Voz, o .txt dele ("PRONTO PRA VOZ") ou texto qualquer
function blocosDoTexto(conteudo) {
  const t = String(conteudo || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  try { const j = JSON.parse(t); const bl = Array.isArray(j) ? j : j.blocos; if (Array.isArray(bl)) return bl.filter((b) => b && (b.texto || b.original)).map((b) => ({ rotulo: b.rotulo || "", texto: b.texto || b.original, ...(b.original && b.original !== b.texto ? { original: b.original } : {}) })); } catch (e) {}
  let corpo = t;
  const ini = t.indexOf("PRONTO PRA VOZ");
  if (ini >= 0) { corpo = t.slice(t.indexOf("\n", ini) + 1); const fim = corpo.search(/\n=+ [A-ZÇÃÕÉ ]+ =+/); if (fim >= 0) corpo = corpo.slice(0, fim); }
  const out = []; let atual = null;
  for (const linha of corpo.split("\n")) {
    const cab = linha.match(/^\s*\[([^\]]{1,80})\]\s*$/);
    if (cab) { atual = { rotulo: cab[1].trim(), texto: "" }; out.push(atual); continue; }
    if (!linha.trim()) { if (!cab && atual && !/\[/.test(corpo.slice(0, 1)) && ini < 0) atual = null; continue; }
    if (!atual) { atual = { rotulo: "", texto: "" }; out.push(atual); }
    atual.texto += (atual.texto ? " " : "") + linha.trim();
  }
  return out.filter((b) => b.texto.trim());
}
// qual pedaço do texto é esse áudio: 1 a 4 blocos seguidos (hook + corpo no mesmo áudio), nota = min(quanto do texto foi falado, quanto da fala está no texto)
function melhorTrecho(palavras, blocos, alinha) {
  let melhor = null;
  for (let i = 0; i < blocos.length; i++) for (let n = 1; n <= 4 && i + n <= blocos.length; n++) {
    const g = blocos.slice(i, i + n), rot = { texto: g.map((b) => b.texto).join(" "), original: g.some((b) => b.original) ? g.map((b) => b.original || b.texto).join(" ") : "" };
    const a = alinha(palavras, rot); if (!a) continue;
    const fala = palavras.length || 1, nota = Math.min(a.casou, Math.min(1, a.palavras.length / fala));
    if (!melhor || nota > melhor.nota) melhor = { nota, rotulo: g.map((b) => b.rotulo).filter(Boolean).join(" + "), texto: rot.texto, ...(rot.original ? { original: rot.original } : {}) };
  }
  return melhor;
}
module.exports = { baseRoteiro, pastasFeitalVoz, indiceRoteiros, blocosDoTexto, melhorTrecho };
