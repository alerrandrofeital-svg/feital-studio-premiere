// 🎵 Músicas do painel: as pastas que você escolheu (cada subpasta = um clima) em vez do índice inteiro.
// Cada criativo ganha uma música diferente, e as que foram usadas há pouco ficam por último (variação entre os testes).
const fs = require("fs"), path = require("path");
const EXT_MUSICA = /\.(mp3|wav|m4a|aac|ogg|flac)$/i;
// [{caminho, nome, clima}]: clima = a subpasta logo abaixo da raiz (ou o nome da raiz, pra arquivo solto nela)
function listarMusicas(raizes) {
  const out = [], vistos = new Set();
  const anda = (d, clima, prof) => {
    let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of es) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (prof < 3) anda(p, prof === 0 ? e.name : clima, prof + 1); }
      else if (EXT_MUSICA.test(e.name) && !vistos.has(p.toLowerCase())) { vistos.add(p.toLowerCase()); out.push({ caminho: p, nome: e.name.replace(EXT_MUSICA, ""), clima }); }
    }
  };
  for (const r of raizes || []) if (r) anda(r, path.basename(r), 0);
  return out;
}
const climasDe = (lista) => [...new Set(lista.map((m) => m.clima))];
// n músicas diferentes. clima: "variar" (um clima por criativo, em rodízio), "todas" ou o nome de um clima.
// usadas = {caminho: quando foi usada}: as nunca usadas (ou usadas há mais tempo) vêm primeiro; sorteio entre as melhores
function escolherMusicas(lista, n, { clima = "variar", usadas = {}, sorteio = Math.random, evitar = [] } = {}) {
  const climas = climasDe(lista), out = [], fora = new Set(evitar);
  if (!lista.length) return out;
  const ini = Math.floor(sorteio() * climas.length);
  for (let k = 0; k < n; k++) {
    const c = clima === "variar" ? climas[(ini + k) % climas.length] : clima === "todas" ? null : clima;
    let cand = lista.filter((m) => (!c || m.clima === c) && !out.includes(m.caminho) && !fora.has(m.caminho));
    if (!cand.length) cand = lista.filter((m) => !out.includes(m.caminho) && !fora.has(m.caminho));   // o clima acabou: pega de outro
    if (!cand.length) cand = lista.filter((m) => !out.includes(m.caminho));
    if (!cand.length) cand = lista.slice();
    cand.sort((a, b) => (usadas[a.caminho] || 0) - (usadas[b.caminho] || 0));
    const menos = cand.filter((m) => (usadas[m.caminho] || 0) === (usadas[cand[0].caminho] || 0));
    const grupo = menos;   // sorteia só entre as menos usadas (nunca usadas primeiro)
    out.push(grupo[Math.floor(sorteio() * grupo.length) % grupo.length].caminho);
  }
  return out;
}
module.exports = { listarMusicas, climasDe, escolherMusicas };
