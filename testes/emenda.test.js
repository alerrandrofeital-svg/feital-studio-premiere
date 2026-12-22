const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const n = require("../MeuPainel/nucleo.js");
const ff = (...a) => cp.execFileSync("ffmpeg", ["-v", "error", "-y", ...a], { maxBuffer: 1 << 26 });
// nível (dB) a cada 0,5 s
function niveis(arq) { const b = ff("-i", arq, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"), o = []; for (let k = 0; k + 8000 <= b.length; k += 8000) { let q = 0; for (let i = 0; i < 8000; i += 2) q += (b.readInt16LE(k + i) / 32768) ** 2; o.push(10 * Math.log10(q / 4000 + 1e-10)); } return o; }
test("música mais curta que o vídeo: repete misturada, sem sumir na emenda; comprida fica como está", async () => {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "emenda-")), m = path.join(T, "m.wav"), v = path.join(T, "v.wav"), s = path.join(T, "s.wav");
  ff("-f", "lavfi", "-i", "anoisesrc=d=20:a=0.3:c=pink:r=48000:seed=1", "-af", "afade=t=in:d=0.3,afade=t=out:st=17:d=3,apad=pad_dur=2", m);   // fade de 3 s + 2 s de silêncio
  ff("-f", "lavfi", "-i", "anoisesrc=d=70:a=0.3:c=pink:r=48000:seed=2", v);
  const u = await n.trechoUtil(m); assert.ok(u.fim > 17 && u.fim < 20, "fim útil antes do silêncio: " + u.fim);
  assert.equal(await n.musicaEmendada({ musica: m, dur: 15, saida: s }), null, "a música já cobre");
  await n.trilhaComDucking({ clipes: [{ midia: v, entrada: 0, saida: 70, inicio: 0, fim: 70 }], musica: m, dur: 70, saida: s, cfg: {} });
  const e = niveis(s); assert.ok(Math.abs(e.length / 2 - 70) < 0.6, "duração certa");
  const meio = e.slice(4, -8), med = meio.slice().sort((a, b) => a - b)[meio.length >> 1];
  assert.ok(Math.min(...meio) > med - 4, "sem buraco nas emendas: " + (Math.min(...meio) - med).toFixed(1));
  assert.ok(Math.max(...meio) < med + 4, "sem estouro nas emendas");
  assert.deepEqual(fs.readdirSync(T).sort(), ["m.wav", "s.wav", "v.wav"], "não deixa arquivo temporário");
  fs.rmSync(T, { recursive: true, force: true });
});
