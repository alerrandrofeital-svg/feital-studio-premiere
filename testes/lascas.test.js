// números do KIT TESTE (20/12/2026, 24 fps): rosa picado, b-roll de 1 s no meio e b-roll pulado por causa de 1 quadro a mais
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), vm = require("vm"), n = require("../MeuPainel/nucleo.js");
const iv = (l) => l.map((x) => [x.ini, x.fim]), s = (ini, fim, o) => ({ ini, fim, bloco: 0, secao: "", ...o });
const fora = [[5.083, 6.042], [17.333, 18.542]];
test("trecho de avatar com menos de 2 s sai, e o b-roll em cima da virada não fica espremido", () => {
  assert.deepEqual(iv(n.semLascas([s(3.333, 5.083), s(6.042, 9.292), s(19.958, 21.333), s(34.208, 39.208)], fora)), [[6.042, 9.292], [34.208, 39.208]]);
  assert.deepEqual(iv(n.semLascas([s(0, 5.083), s(6.042, 12)], fora)), [[0, 5.083], [7.083, 12]]);
});
test("sem virada no meio, o espaço curto vira avatar; marcado à mão nunca sai; sempre sobra o melhor", () => {
  assert.deepEqual(iv(n.semLascas([s(0, 1.5), s(2.5, 6)])), [[0, 6]]);
  assert.deepEqual(iv(n.semLascas([s(0, 1.5, { mao: true }), s(10, 11), s(20, 25)])), [[0, 1.5], [20, 25]]);
  assert.deepEqual(iv(n.semLascas([s(0, 1), s(10, 11.5)])), [[10, 11.5]]); assert.deepEqual(n.semLascas([]), []);
  assert.deepEqual(iv(n.semLascas([s(0, 4), s(5, 9, { bloco: 1 })])), [[0, 4], [5, 9]]);
  const l = [{ ini: 0, fim: 1, marcado: true }, { ini: 2, fim: 6, marcado: true }]; n.desmarcaSobras(l, [s(2, 6)]); assert.deepEqual(l.map((x) => x.marcado), [false, true]);
});
// Premiere de mentira: o subclipe entra com 1 quadro a mais, como aconteceu na timeline de 24 fps
function premiere({ quadro, jaTem = [], teimoso }) {
  const T = (x) => ({ seconds: x }), clips = [];
  const poe = (item, ini, fim) => { const c = { projectItem: item, start: T(ini), remove() { clips.splice(clips.indexOf(c), 1); clips.numItems = clips.length; } }; let f = fim;
    Object.defineProperty(c, "end", { get: () => T(f), set: (t) => { if (!teimoso) f = t.ticks ? +t.ticks / 254016000000 : t.seconds; } }); c._corta = (x) => { f = x; };
    for (const o of clips) if (o.end.seconds > ini && o.start.seconds < ini) o._corta(ini); clips.push(c); clips.sort((a, b) => a.start.seconds - b.start.seconds); clips.numItems = clips.length; };
  clips.numItems = 0; const item = (nome, d) => ({ name: nome, nodeId: nome, treePath: "", getMediaPath: () => nome, createSubClip: (nm, a, b) => item(nm, b.seconds - a.seconds), d });
  for (const [a, b] of jaTem) poe(item("meu.mp4", b - a), a, b);
  const seq = { videoTracks: Object.assign([{ clips: [] }, { clips, overwriteClip: (it, t) => poe(it, t.seconds, t.seconds + it.d + quadro) }], { numTracks: 2 }), audioTracks: { numTracks: 0 }, getSettings: () => ({ videoFrameRate: T(1 / 24) }) };
  const ctx = vm.createContext({ app: { project: { importFiles() {} } }, Time: function () {}, $: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../MeuPainel/host.jsx"), "utf8"), ctx);
  Object.assign(ctx, { mp_seq: () => seq, mp_bin: () => ({}), mp_achaNaBin: (b, a) => item(a, 0), mp_fotoAudio: () => [], mp_tempo: T });
  return { clips, coloca: (l) => JSON.parse(vm.runInContext("mp_colocarBrolls(" + JSON.stringify(JSON.stringify(l)) + ", 1, true)", ctx)) };
}
const lista = [[9.2917, 12.3334], [12.3334, 14.9584], [14.9584, 17.3751], [17.3751, 19.9585]].map(([a, b], i) => ({ arquivo: "C:/v" + i + ".mp4", t: a, dur: b - a, ini: 0 }));
test("b-rolls vizinhos: 1 quadro a mais no clipe não derruba o seguinte", () => {
  for (const teimoso of [false, true]) {
    const p = premiere({ quadro: 1 / 24, teimoso }), r = p.coloca(lista); assert.equal(r.pulados, 0, JSON.stringify(r)); assert.equal(r.colocados, 4);
    const l = p.clips.map((c) => [c.start.seconds, c.end.seconds]); assert.deepEqual(n.subtrair([[9.2917, 19.9585]], l).filter(([a, b]) => b - a > 0.01), []);
  }
});
test("clipe que você pôs à mão continua intocado", () => { const p = premiere({ quadro: 0, jaTem: [[9, 12.4]] }), r = p.coloca(lista); assert.equal(r.pulados, 2); assert.equal(p.clips[0].end.seconds, 12.4); });
