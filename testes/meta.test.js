// Dream Face: o avatar chega na porcentagem pedida sem nunca mostrar loop
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path");
const n = require(path.join(__dirname, "..", "MeuPainel", "nucleo.js"));
const fala = (ias, dur = 3) => ias.map((ia, i) => ({ ini: i * dur, fim: (i + 1) * dur, texto: "f" + i, secao: "", bloco: 0, pontos: 0, motivo: "", ia, marcado: false }));
const roda = (l, meta, fora = []) => {
  const blocos = [{ ini: 0, fim: l[l.length - 1].fim }], medir = () => n.semLascas(n.limpaTrechos(n.segmentosAvatar(l, { blocos }), fora), fora);
  n.marcaLimpos(l, fora); n.marcarPelaIA(l, meta); const p = n.completarMeta(l, { meta, blocos, medir })[0]; return { p, segs: medir() };
};
const encosta = (segs, fora) => segs.some((s) => fora.some(([a, b]) => Math.min(b, s.fim) - Math.max(a, s.ini) > 0.02));
test("meta: a IA só gostou de uma frase, mas o avatar chega perto da porcentagem, pelas melhores notas", () => {
  for (const meta of [0.35, 0.45, 0.5, 0.65]) { const l = fala([0.7, 0.1, 0.4, 0.2, 0.45, 0.1, 0.3, 0.15, 0.2, 0.48, 0.1, 0.35]); const { p } = roda(l, meta); assert.ok(Math.abs(p.parte - meta) <= 0.08, meta + " deu " + p.parte); assert.ok(l[0].marcado && l[9].marcado); }
});
test("meta: loop vem antes da porcentagem; se não couber, fica abaixo em vez de mostrar loop", () => {
  const ias = Array.from({ length: 14 }, (_, i) => 0.2 + (i % 5) / 10), fora = [5, 11, 17, 23, 29, 35].map((t) => [t - 0.75, t + 0.75]);
  const a = roda(fala(ias), 0.5, fora); assert.ok(!encosta(a.segs, fora)); assert.ok(Math.abs(a.p.parte - 0.5) <= 0.08, String(a.p.parte));
  const quase = [[0, 15], [18, 42]], b = roda(fala(ias), 0.5, quase); assert.ok(!encosta(b.segs, quase)); assert.ok(b.p.parte < 0.1);
});
test("meta: o que você desmarcou à mão não volta", () => {
  const l = fala([0.4, 0.9, 0.4, 0.4]); l[1].mao = false; const blocos = [{ ini: 0, fim: 12 }], medir = () => n.semLascas(n.segmentosAvatar(l, { blocos }));
  n.completarMeta(l, { meta: 0.5, blocos, medir }); assert.equal(l[1].marcado, false); assert.ok(l.some((x) => x.marcado));
});
test("meta: VSL longa não trava", () => { const t = Date.now(), fora = Array.from({ length: 190 }, (_, i) => [i * 8 + 4, i * 8 + 5.5]); const { p } = roda(fala(Array.from({ length: 500 }, (_, i) => ((i * 37) % 100) / 100)), 0.5, fora); assert.ok(p.parte > 0.42); assert.ok(Date.now() - t < 8000, Date.now() - t + " ms"); });
