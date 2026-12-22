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
module.exports = { baseRoteiro, pastasFeitalVoz, indiceRoteiros };
