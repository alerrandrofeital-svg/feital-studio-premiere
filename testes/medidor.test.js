const test = require("node:test"), assert = require("node:assert");
const n = require("../MeuPainel/nucleo.js");
test("medidor ⅓/⅓/⅓: cartão por cima vence, legenda e flash não contam", () => {
  const mapa = { duracao: 60, video: [
    { tr: 0, ini: 0, fim: 60, midia: "C:/a/avatar.mp4", extra: false },
    { tr: 1, ini: 10, fim: 30, midia: "F:/broll/x.mp4", extra: false },
    { tr: 1, ini: 40, fim: 45, midia: "C:/Users/x/saida/animacoes/pop_cartoes.mov", extra: false },
    { tr: 3, ini: 20, fim: 25, nome: "selo-abc.mov", midia: "C:/x/meupainel/selos/a.mov", extra: true },
    { tr: 2, ini: 0, fim: 60, nome: "legenda-minimal", midia: "C:/x/meupainel-legendas/l.mov", extra: true },
    { tr: 4, ini: 9.8, fim: 10.2, nome: "feital-flash.mov", midia: "C:/x/feital-flash.mov", extra: true },
  ] };
  const r = n.medirTercos(mapa);
  assert.equal(r.cartoes, 10); assert.equal(r.broll, 15); assert.equal(r.avatar, 35);
  assert.deepEqual(r.pct, { avatar: 58, broll: 25, cartoes: 17 });
  assert.deepEqual(r.buracos.map((b) => [b.ini, b.fim]), [[0, 20], [25, 40], [45, 60]]);
  // trecho vazio na timeline (entre dois criativos) não vira "sem cartão"
  const r2 = n.medirTercos({ duracao: 40, video: [{ tr: 0, ini: 0, fim: 10, midia: "a.mp4" }, { tr: 0, ini: 25, fim: 40, midia: "b.mp4" }] });
  assert.equal(r2.vazio, 15); assert.deepEqual(r2.buracos.map((b) => [b.ini, b.fim]), [[25, 40]]); assert.equal(r2.pct.avatar, 100);
});
