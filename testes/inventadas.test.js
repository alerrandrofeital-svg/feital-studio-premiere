const test = require("node:test"), assert = require("node:assert");
const n = require("../MeuPainel/nucleo.js");
const w = (s, t, d = 0.25) => s.split(" ").map((x, i) => ({ palavra: x.toLowerCase(), bruto: x, t: +(t + i * d).toFixed(2), f: +(t + i * d + d).toFixed(2) }));
const juntas = (s, t) => s.split(" ").map((x) => ({ palavra: x.toLowerCase(), bruto: x, t, f: t + 0.08 }));
test("frase inventada pelo whisper (palavras grudadas no mesmo instante) sai", () => {
  const l = [...w("de graça.", 105), ...juntas("E se você quiser, se inscreva no canal.", 106.97), ...w("Você só precisa clicar", 107.3)];
  assert.deepEqual(n.tiraNaoFala(l).map((x) => x.bruto).join(" "), "de graça. Você só precisa clicar");
  // 2 grudadas: só some se for frase clássica
  assert.equal(n.tiraNaoFala([...w("ficar", 98), ...juntas("Tchau tchau.", 98.82), ...w("menos", 99.4)]).length, 2);
  assert.equal(n.tiraNaoFala([...w("ficar", 98), ...juntas("o jato", 98.82)]).length, 3);
  // 3 grudadas de fala real (o whisper espremeu) ficam
  assert.equal(n.tiraNaoFala([...w("em menos", 349.9), ...juntas("de três semanas,", 350.72), ...w("voltou", 351.5)]).length, 6);
  assert.equal(n.tiraNaoFala([...w("ficou", 145), ...juntas("Até a próxima.", 145.64)]).length, 1);
  // fala normal fica inteira
  assert.equal(n.tiraNaoFala(w("Até a próxima, pessoal.", 10)).length, 4);
});
