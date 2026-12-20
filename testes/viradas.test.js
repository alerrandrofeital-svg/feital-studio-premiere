const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const n = require("../MeuPainel/nucleo.js"), { abrir } = require("./tela-falsa.js");
// "vídeo" de ruído que anda: bola passando, ida e volta a cada P segundos (ou só ida)
const TAM = 48 * 64, FPS = 12;
function video(dur, P) {
  const F = Buffer.alloc(dur * FPS * TAM);
  for (let k = 0; k < dur * FPS; k++) { const t = k / FPS, s = P ? (Math.floor(t / P) % 2 ? P - (t % P) : t % P) : t; const x = (4 + s * 5) % 48, y = 32 + 14 * Math.cos(s * 1.1 + 1) + 9 * Math.sin(s * 2.9);
    for (let j = 0; j < 64; j++) for (let i = 0; i < 48; i++) F[k * TAM + j * 48 + i] = 255 * Math.exp(-((i - x) ** 2 + (j - y) ** 2) / 60); }
  return F;
}
const v = (...ts) => ts.map((t) => ({ t, nota: 0.2, forca: 2 }));
test("acha as viradas de um vídeo que vai e volta", async () => {
  const r = n.soComRitmo(await n.viradasDosQuadros(video(40, 8)), 40);
  assert.deepStrictEqual(r.map((x) => Math.round(x.t)), [8, 16, 24, 32]); for (const x of r) assert.ok(Math.abs(x.t - Math.round(x.t)) < 0.1);
});
test("vídeo que só vai pra frente não tem virada", async () => assert.strictEqual(n.soComRitmo(await n.viradasDosQuadros(video(40, 0)), 40).length, 0));
test("pontos soltos, sem ritmo, não contam; vídeo curto com uma virada conta", () => {
  assert.strictEqual(n.soComRitmo(v(44.1, 203, 241, 336.4), 374).length, 0);
  assert.strictEqual(n.soComRitmo(v(7.9), 13).length, 1); assert.strictEqual(n.soComRitmo(v(7.9, 11), 13).length, 1);
  assert.strictEqual(n.completaPeriodo(v(10, 20, 30), 41).length, 4);
});
test("virada vai pro lugar certo depois do corte, e some quando o corte caiu nela", () => {
  const M = { "a.mp4": { dur: 30, v: v(8, 16, 24) } };
  const r = n.viradasNaTimeline([{ ini: 0, fim: 6, ent: 4, sai: 10, midia: "a.mp4" }, { ini: 6, fim: 10, ent: 16, sai: 20, midia: "a.mp4" }], M);
  assert.deepStrictEqual(r.viradas.map((x) => x.t), [4]); assert.deepStrictEqual(r.fora, [[3.5, 4.5]]);
});
test("avatar andando: a volta inteira fica de fora, e dá pra inverter", () => {
  const M = { a: { dur: 24, v: v(8, 16).map((x) => ({ ...x, forca: 20 })) } }, c = [{ ini: 0, fim: 24, ent: 0, sai: 24, midia: "a" }];
  assert.deepStrictEqual(n.viradasNaTimeline(c, M).fora, [[7.5, 16.5]]);
  assert.deepStrictEqual(n.viradasNaTimeline(c, M, { evita: "idas" }).fora, [[0, 8.5], [15.5, 24]]);
});
test("trecho do avatar perde só o pedaço da virada; sobra pequena vira b-roll", () => {
  assert.deepStrictEqual(n.limpaTrechos([{ ini: 0, fim: 6 }, { ini: 10, fim: 12 }], [[3, 4], [10.5, 11.5]]).map((x) => [x.ini, x.fim]), [[0, 3], [4, 6]]);
  const l = [{ ini: 0, fim: 4, bloco: 0, ia: 0.9, motivo: "" }, { ini: 4, fim: 6, bloco: 0, ia: 0.8, motivo: "" }];
  n.marcaLimpos(l, [[1, 3]]); n.marcarPelaIA(l, 0.6); assert.deepStrictEqual(l.map((x) => x.marcado), [false, true]);
});
test("Revisor: só avisa da virada que está à mostra, sem deixar lasca de avatar", () => {
  const mapa = { fps: 30, video: [{ tr: 0, midia: "a", ini: 0, fim: 30 }, { tr: 1, midia: "b", ini: 7, fim: 9.5 }, { tr: 1, midia: "c", ini: 13, fim: 15.2 }] };
  const r = n.viradasVisiveis(mapa, [{ t: 8, midia: "a", forca: 5 }, { t: 16, midia: "a", forca: 5 }, { t: 24, midia: "a", forca: 5 }]);
  assert.deepStrictEqual(r.map((x) => [x.ini, x.fim]), [[15.2, 17.5], [23.5, 25.5]]);
});
test("no painel: mede a V1 uma vez, tira as viradas da escolha e obedece ao 'não evitar nada'", async () => {
  const p = abrir(); assert.deepStrictEqual(p.erros, []);
  p.ctx.__arq = __filename.replace(/\\/g, "/");
  const r = await p.roda(`(async () => {
    const arq = __arq + "/../x.mp4"; const ex = fs.existsSync; 
    const mapa = ({ video: [{ tr: 0, midia: arq, extra: false, ini: 0, fim: 20, ent: 0, sai: 20 }, { tr: 0, midia: "foto.png", ini: 20, fim: 30, ent: 0, sai: 10 }] });
    const real = nucleo.viradasDoVideo; nucleo.viradasDoVideo = async () => ({ dur: 20, v: [{ t: 8, nota: .2, forca: 3 }, { t: 16, nota: .2, forca: 3 }] }); fs.existsSync = () => true;
    try { const a = await viradasSeq({ mapa }); guardaVirOpcao([arq], "nada"); const b = await viradasSeq({ mapa }); return JSON.stringify([a.fora, b.fora, b.midias.length]); } finally { fs.existsSync = ex; nucleo.viradasDoVideo = real; }
  })()`);
  assert.strictEqual(r, JSON.stringify([[[7.5, 8.5], [15.5, 16.5]], [], 1]));
});
