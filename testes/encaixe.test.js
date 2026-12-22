// Encaixar avatar: correlação de áudio
const test = require("node:test"), assert = require("node:assert/strict"), n = require("../MeuPainel/nucleo.js");
const SR = 8000;
// "voz" falsa: rajadas de ruído com volumes e pausas diferentes, sempre igual (semente fixa)
function voz(seg, semente) {
  let x = semente; const r = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1;
  const s = new Float32Array(Math.round(seg * SR)); let i = 0;
  while (i < s.length) { const d = Math.round((0.1 + Math.abs(r()) * 0.4) * SR), v = Math.abs(r()) > 0.3 ? 0.2 + Math.abs(r()) * 0.6 : 0; for (let k = 0; k < d && i < s.length; k++, i++) s[i] = r() * v; }
  return s;
}
const junta = (...l) => { const s = new Float32Array(l.reduce((a, b) => a + b.length, 0)); let o = 0; for (const b of l) { s.set(b, o); o += b.length; } return s; };
const silencio = (seg) => new Float32Array(Math.round(seg * SR));

test("acha o trecho dentro do vídeo, no tempo certo", () => {
  const a = voz(3, 1), b = voz(4, 2), c = voz(2.5, 3);
  const video = junta(silencio(0.5), a, silencio(0.7), b, silencio(0.4), c, silencio(1));
  const rb = n.acharTrecho(b, video), rc = n.acharTrecho(c, video);
  assert.ok(Math.abs(rb.off - (0.5 + 3 + 0.7)) < 0.002, "b em " + rb.off);
  assert.ok(Math.abs(rc.off - (0.5 + 3 + 0.7 + 4 + 0.4)) < 0.002, "c em " + rc.off);
  assert.ok(rb.nota > 0.95 && rc.nota > 0.95);
});
test("trecho que não está no vídeo tem nota baixa; volume diferente não atrapalha", () => {
  const a = voz(3, 1), video = junta(silencio(1), a.map((x) => x * 0.3), silencio(1));
  assert.ok(n.acharTrecho(a, video).nota > 0.95);
  assert.ok(n.acharTrecho(voz(3, 9), video).nota < 0.6);
});
test("escolhe o vídeo certo mesmo com nome trocado e marca repetidos", () => {
  const p = n.escolherPares([{ ini: 0, fim: 3 }, { ini: 10, fim: 12 }, { ini: 20, fim: 22 }, { ini: 30, fim: 31 }],
    [[{ off: 1, nota: 0.3 }, { off: 5, nota: 0.97 }], [{ off: 2, nota: 0.9 }, { off: 0, nota: 0.2 }], [{ off: 0, nota: 0.4 }, { off: 0, nota: 0.5 }], [{ off: 2.5, nota: 0.88 }, null]]);
  assert.deepEqual(p.map((x) => x.video), [1, 0, -1, 0]);
  assert.equal(p[3].repete, 1);
});
