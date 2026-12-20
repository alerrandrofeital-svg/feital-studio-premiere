// avatar sem quadrinho verde e b-roll sem buraco (números da microlead de 19/12, 25 fps)
const test = require("node:test"), assert = require("node:assert"), n = require("../MeuPainel/nucleo.js");
const cl = (...x) => x.map(([inicio, fim]) => ({ inicio, fim })), pal = (...x) => x.map(([bruto, t, f]) => ({ bruto, t, f }));
const iv = (s) => s.map((x) => [x.ini, x.fim]);
test("o rosa encosta no corte: nem 1 quadro verde antes, nem 2 quadros do pedaço seguinte", () => {
  const c = cl([6.16, 10.92], [10.92, 13.52], [13.52, 19.76], [49.12, 51.92], [51.92, 54.88], [54.88, 55.68], [55.68, 57.44]);
  const p = pal(["cravo.", 10.56, 10.9], ["Essa", 10.98, 11.12], ["Paulo.", 19.36, 19.6], ["visualizações.", 50.979, 51.959], ["Ficou", 51.959, 52.239], ["motivo?", 55.219, 55.779], ["Homens", 55.779, 56.159]);
  assert.deepEqual(iv(n.grudaNosPedacos([{ ini: 10.96, fim: 19.76 }, { ini: 51.96, fim: 55.76 }], c, p)), [[10.92, 19.76], [51.92, 55.68]]);
});
test("o respiro vai junto, mas nunca uma palavra do vizinho", () => {
  const c = cl([0, 5], [5, 10]), p = pal(["fim.", 4.4, 4.7], ["Oi", 5.4, 5.6], ["tchau", 9.0, 9.4]);
  assert.deepEqual(iv(n.grudaNosPedacos([{ ini: 5.3, fim: 9.6 }], c, p)), [[5, 10]]);
  assert.deepEqual(iv(n.grudaNosPedacos([{ ini: 5.3, fim: 9.6 }], c, [...p, ...pal(["é", 5.05, 5.15], ["e", 9.7, 9.8])])), [[5.3, 9.6]]);
});
test("pausa sem fala entre dois trechos rosa vira rosa; com fala no meio não", () => {
  const c = cl([0, 20]), s = [{ ini: 2, fim: 5 }, { ini: 5.6, fim: 9 }];
  assert.deepEqual(iv(n.grudaNosPedacos(s, c, [])), [[2, 5.6], [5.6, 9]]);
  assert.deepEqual(iv(n.grudaNosPedacos(s, c, pal(["não", 5.2, 5.4]))), [[2, 5], [5.6, 9]]);
});
test("b-roll cobre todo o espaço livre, inclusive a sobra curta antes do avatar, e não entra no vazio entre criativos", () => {
  const livres = [[0, 10.92], [46.6, 51.92], [55.68, 66.08]], t = (ini, fim) => ({ ini, fim, dur: fim - ini, texto: "x" });
  const r = n.cobreLivres([t(0.2, 3.92), t(3.92, 6.22), t(6.22, 10.04), t(10.04, 14), t(14, 19.9), t(46.739, 49.219), t(49.219, 53), t(53, 57), t(57, 63.3), t(63.3, 67)], livres, [], { fps: 25 });
  assert.deepEqual(n.subtrair(livres, iv(r)), []);
  for (const x of r) { assert.ok(livres.some(([a, b]) => x.ini >= a - 1e-6 && x.fim <= b + 1e-6), JSON.stringify(x)); assert.ok(x.dur >= 1 && x.dur <= 6.01); }
  r.forEach((x, i) => i && assert.ok(x.ini >= r[i - 1].fim - 1e-6));
});
test("espaço livre sem fala também ganha b-roll, e pausa comprida é repartida", () => {
  const r = n.cobreLivres([{ ini: 0, fim: 3, texto: "a" }, { ini: 13, fim: 15, texto: "b" }], [[0, 15], [20, 22]], []);
  assert.deepEqual(n.subtrair([[0, 15], [20, 22]], iv(r)), []); assert.ok(r.every((x) => x.dur <= 6.01)); assert.equal(r[r.length - 1].texto, "b");
});
