// Medidor da meta ⅓ / ⅓ / ⅓: quanto do vídeo é avatar, quanto é b-roll e quanto tem cartão/animação na tela.
// Em cada instante vale o que mais chama atenção: cartão/selo/animação por cima > b-roll > avatar (V1).
// Legenda e flash/luz não contam como cartão.
const ehCartao = (c) => {
  const s = (String(c.nome || "") + " " + String(c.midia || "")).replace(/\\/g, "/").toLowerCase();
  if (/legenda|feital-flash|feital-luz|light leak/.test(s)) return false;
  return /^selo-|\/selos\/|meupainel\/selos|\/animacoes\/|\/cartoes\/|\/cartao|pop_/.test(s) || /^selo-/i.test(String(c.nome || ""));
};
function medirTercos(mapa, { semCartao = 12 } = {}) {
  const todos = (mapa.video || []).filter((c) => c.fim - c.ini > 0.0005 && (c.midia || /^selo-/i.test(c.nome || "")));
  const cartoes = todos.filter(ehCartao), base = todos.filter((c) => !c.extra && !ehCartao(c));
  const fim = Math.max(mapa.duracao || 0, ...base.map((c) => c.fim), 0);
  const zero = { total: 0, avatar: 0, broll: 0, cartoes: 0, vazio: 0, pct: { avatar: 0, broll: 0, cartoes: 0 }, buracos: [] };
  if (!fim) return zero;
  const bordas = [...new Set([0, fim, ...todos.flatMap((c) => [+c.ini.toFixed(3), +c.fim.toFixed(3)])])].filter((t) => t >= 0 && t <= fim).sort((a, b) => a - b);
  const r = { total: fim, avatar: 0, broll: 0, cartoes: 0, vazio: 0 }, buracos = [];
  let ini = null, ult = 0;   // trecho com imagem e sem cartão que está correndo
  const fecha = () => { if (ini != null && ult - ini >= semCartao) buracos.push({ ini: +ini.toFixed(2), fim: +ult.toFixed(2), dur: +(ult - ini).toFixed(1) }); ini = null; };
  for (let k = 0; k + 1 < bordas.length; k++) {
    const a = bordas[k], b = bordas[k + 1], m = (a + b) / 2, d = b - a; if (d < 0.0005) continue;
    if (cartoes.some((c) => c.ini <= m && c.fim > m)) { r.cartoes += d; fecha(); continue; }
    const top = base.filter((c) => c.ini <= m && c.fim > m).sort((x, y) => y.tr - x.tr)[0];
    if (!top) { r.vazio += d; if (d > 1) fecha(); continue; }
    if (top.tr === 0) r.avatar += d; else r.broll += d;
    if (ini == null) ini = a; ult = b;
  }
  const util = r.total - r.vazio || 1;
  r.pct = { avatar: Math.round((r.avatar / util) * 100), broll: Math.round((r.broll / util) * 100), cartoes: Math.round((r.cartoes / util) * 100) };
  fecha(); r.buracos = buracos;   // trechos longos (com imagem) sem nenhum cartão/animação
  for (const k of ["total", "avatar", "broll", "cartoes", "vazio"]) r[k] = +r[k].toFixed(2);
  return r;
}
module.exports = { medirTercos, ehCartao };
