// Criativos hook + corpo (seção 📦 do painel)
const test = require("node:test"), assert = require("node:assert/strict"), n = require("../MeuPainel/nucleo.js");
const B = (ini, fim) => ({ ini, fim });

test("H1 · H2 · corpo, repetido, vira um criativo por corpo", () => {
  const pecas = [B(0, 9.67), B(14.54, 20.83), B(26.63, 139.08), B(197.63, 208.13), B(216.88, 221.96), B(232.46, 332.33)];
  assert.deepEqual(n.criativosHookCorpo(pecas), [{ hooks: [0, 1], corpo: 2 }, { hooks: [3, 4], corpo: 5 }]);
});
test("3 hooks, corpo sem hook e hook sobrando no fim", () => {
  const pecas = [B(0, 5), B(10, 15), B(20, 25), B(30, 120), B(130, 200), B(210, 215)];
  assert.deepEqual(n.criativosHookCorpo(pecas), [{ hooks: [0, 1, 2], corpo: 3 }, { hooks: [], corpo: 4 }, { hooks: [5], corpo: null }]);
});
test("código do criativo pelo nome do arquivo", () => {
  assert.equal(n.codigoDoNome("01 - C25 (2) - H1 - Homem mais velho 2 - v1.mp3.mp4"), "C25");
  assert.equal(n.codigoDoNome("C107V2_DEZ_1_A_G4_H1.mp3"), "C107V2");
  assert.equal(n.codigoDoNome("c180 corpo.wav"), "C180");
  assert.equal(n.codigoDoNome("Homem mais velho 2.mp4"), "");
  assert.equal(n.codigoDoNome("MC25 teste"), "");
});
