// índice com mais quadros: o b-roll começa no segundo que mais combina com a frase
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), cp = require("child_process");
const n = require("../MeuPainel/nucleo.js");

test("b-roll entra no segundo do melhor quadro", () => {
  assert.equal(n.entradaBroll({ duracao: 30, melhorSeg: 13.5 }, 3), 13.5);
  assert.equal(n.entradaBroll({ duracao: 30, melhorSeg: 0 }, 3), 0);
});
test("nunca passa do fim do clipe", () => {
  assert.equal(n.entradaBroll({ duracao: 20, melhorSeg: 19.5 }, 4), 16);
  assert.equal(n.entradaBroll({ duracao: 3, melhorSeg: 1.5 }, 4), 0);      // clipe mais curto que o trecho: do começo
  const e = n.entradaBroll({ duracao: 10.4, melhorSeg: 9.9 }, 3.25);
  assert.ok(e + 3.25 <= 10.4 + 1e-9);
});
test("sem o segundo (índice antigo, material do bloco): até 1 s depois do começo, como antes", () => {
  assert.equal(n.entradaBroll({ duracao: 30 }, 3), 1);
  assert.equal(n.entradaBroll({ duracao: 4.5 }, 3), 0.5);
  assert.equal(n.entradaBroll({ duracao: 30, melhorSeg: null }, 3), 1);
  assert.equal(n.entradaBroll({ duracao: 30, melhorSeg: "x" }, 3), 1);
  assert.equal(n.entradaBroll({}, 3), 0);
});
test("galeria mostra a miniatura do melhor quadro", () => {
  const op = { miniaturas: ["a", "b", "c", "d"], tempos: [1.5, 4.5, 7.5, 10.5], melhorSeg: 7.5 };
  assert.equal(n.miniaturaDoMelhor(op), 2);
  assert.equal(n.miniaturaDoMelhor({ ...op, melhorSeg: 11 }), 3);
  assert.equal(n.miniaturaDoMelhor({ miniaturas: ["a", "b", "c"] }), 1);                  // índice antigo: a do meio
  assert.equal(n.miniaturaDoMelhor({ ...op, tempos: [1, 2] }), 2);                        // tempos não batem: a do meio
  assert.equal(n.miniaturaDoMelhor({ miniaturas: [] }), -1);
});

// testes do formato no Python (quadros.py); só roda onde tem o Python do índice com numpy
const pyIdx = path.join(__dirname, "..", "indice"), py = [path.join(__dirname, "..", "..", "indice-assets", ".venv", "Scripts", "python.exe"), process.env.MEUPAINEL_PYTHON].find((p) => p && fs.existsSync(p));
test("formato de quadros variáveis (Python)", { skip: !py || !fs.existsSync(path.join(pyIdx, "teste_quadros.py")) ? "sem Python do índice" : false }, () => {
  const r = cp.spawnSync(py, ["-m", "unittest", "teste_quadros"], { cwd: pyIdx, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});
