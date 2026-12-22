const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), os = require("os");
const n = require("../MeuPainel/nucleo.js");
test("músicas: subpasta = clima, uma diferente por criativo, as usadas há pouco ficam por último", () => {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "musica-"));
  for (const [c, ns] of [["Explicativo", ["a", "b", "c"]], ["Esperança", ["d", "e"]]]) { fs.mkdirSync(path.join(T, c)); for (const x of ns) fs.writeFileSync(path.join(T, c, x + ".wav"), ""); }
  fs.writeFileSync(path.join(T, "solta.mp3"), ""); fs.writeFileSync(path.join(T, "nota.txt"), "");
  const l = n.listarMusicas([T]);
  assert.equal(l.length, 6);
  assert.deepEqual(n.climasDe(l).sort(), ["Esperança", "Explicativo", path.basename(T)].sort());
  let i = 0; const sorteio = () => (i++ % 7) / 7;
  const e = n.escolherMusicas(l, 3, { clima: "variar", sorteio });
  assert.equal(new Set(e).size, 3, "3 criativos, 3 músicas");
  assert.equal(new Set(e.map((c) => l.find((m) => m.caminho === c).clima)).size, 3, "variar = um clima por criativo");
  const so = n.escolherMusicas(l, 2, { clima: "Explicativo", usadas: { [path.join(T, "Explicativo", "a.wav")]: 99 }, sorteio });
  assert.ok(!so.includes(path.join(T, "Explicativo", "a.wav")), "a usada há pouco fica de fora enquanto tem outra");
  fs.rmSync(T, { recursive: true, force: true });
});
