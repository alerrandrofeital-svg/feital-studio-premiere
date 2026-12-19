// legenda por frase: corrigir o texto e refazer só o pedaço que mudou
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), os = require("os"), path = require("path");
const n = require("../MeuPainel/nucleo.js"), { abrir } = require("./tela-falsa.js");
const pal = (txt, t0 = 0, passo = 0.4) => txt.split(" ").map((w, i) => ({ txt: w, t: +(t0 + i * passo).toFixed(3), f: +(t0 + i * passo + 0.32).toFixed(3), chave: false, censura: false }));
const cam = (palavras, dur, x) => ({ raiz: "r", estilo: "minimal", perso: {}, fps: 30, trechos: [{ ini: 0, dur }], palavras, ...x });
const txt = (l) => l.map((p) => p.txt).join(" ");

test("palavra trocada fica no tempo da antiga e o resto não se mexe", () => {
  const v = pal("a dor no joelho de novo"), r = n.retempoTexto(v, "a dor no cotovelo de novo");
  assert.deepEqual(r.map((p) => p.t), v.map((p) => p.t)); assert.equal(r[3].txt, "cotovelo");
});
test("palavra a mais, a menos, no começo e no fim: ordem certa, sem tempo negativo nem sobreposto", () => {
  const v = pal("minha dor no joelho sumiu");
  for (const t of ["a minha dor no joelho sumiu", "minha dor forte no joelho sumiu", "minha dor no joelho sumiu de vez", "dor joelho", "outra coisa bem diferente aqui mesmo", "minha", "de vez minha dor no joelho"]) {
    const r = n.retempoTexto(v, t); assert.equal(txt(r), t);
    r.forEach((p, i) => { assert.ok(p.f > p.t, t + ": " + JSON.stringify(p)); if (i) assert.ok(p.t >= r[i - 1].f - 1e-3, t + " " + JSON.stringify(r)); });
    assert.ok(r[0].t >= v[0].t - 1e-6);
  }
  assert.deepEqual(n.retempoTexto(v, "  "), []);
  assert.deepEqual(v, pal("minha dor no joelho sumiu"));   // não mexe na lista original
});
test("só o bloco que mudou é refeito num clipe comprido; clipe curto vai inteiro", () => {
  const v = pal("um dois três. quatro cinco seis. sete oito nove. dez onze doze."), novas = v.map((p, i) => (i === 4 ? { ...p, txt: "CINCO" } : p));
  const [j, ...resto] = n.janelasMudadas(v, novas, cam(v, 40), [[0, 40]]);
  assert.equal(resto.length, 0); assert.ok(j.ini <= v[3].t - 0.1 + 1e-3 && j.ini > v[2].t, JSON.stringify(j)); assert.ok(j.ini + j.dur >= v[6].t - 0.1 - 1e-3 && j.ini + j.dur < v[6].t);
  assert.ok(Math.abs(j.ini * 30 - Math.round(j.ini * 30)) < 0.01);
  assert.deepEqual(n.janelasMudadas(v, novas, cam(v, 6), [[0, 6]]), [{ ini: 0, dur: 6 }]);
  assert.deepEqual(n.janelasMudadas(v, v, cam(v, 40), [[0, 40]]), []);
});
test("tirar o começo da frase também refaz o bloco de antes, que ficaria mais tempo na tela", () => {
  const v = pal("um dois três. quatro cinco seis. sete oito."), j = n.janelasMudadas(v, v.filter((_, i) => i !== 3), cam(v, 40), [[0, 40]]);
  assert.ok(j[0].ini <= v[0].t);
});
test("o texto sai do arquivo que está na timeline: frase refeita no meio, e a frase continua inteira na lista", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "leg-")), v = pal("eu tenho dor no joelho toda manhã. depois passa."), novas = n.retempoTexto(v, "eu tenho dor no cotovelo toda manhã. depois passa.");
  n.gravaManifesto(d, "r", cam(v, 40), [{ arquivo: path.join(d, "legenda-a-001.mov"), t: 0, dur: 40 }]);
  const [j] = n.janelasMudadas(v, novas, cam(v, 40), [[0, 40]]), fim = j.ini + j.dur;
  n.gravaManifesto(d, "r2", cam(novas, 40), [{ arquivo: path.join(d, "legenda-b-001.mov"), t: j.ini, dur: j.dur }]);
  const c = (nome, ini, fi, entrada) => ({ tr: 2, ini: ini + 10, fim: fi + 10, entrada, midia: path.join(d, nome) });   // a legenda inteira foi arrastada 10 s
  const antes = n.lerTimeline([c("legenda-a-001.mov", 0, 40, 0)]), f = n.lerTimeline([c("legenda-a-001.mov", 0, j.ini, 0), c("legenda-b-001.mov", j.ini, fim, 0), c("legenda-a-001.mov", fim, 40, fim)]);
  assert.equal(txt(antes[0].palavras), txt(v)); assert.equal(f.length, 1); assert.equal(txt(f[0].palavras), txt(novas));
  assert.deepEqual(f[0].trechos, [{ ini: 0, dur: 40 }]);   // o fundo escurecido não pisca na emenda
  const fr = n.frasesDaTela(f); assert.deepEqual(fr.map((x) => txt(x.palavras)), ["eu tenho dor no cotovelo toda manhã.", "depois passa."]); assert.equal(fr[0].ini, 10);
});
test("a correção vai pra transcrição pelo tempo, e não mexe se a frase não está lá", () => {
  const tr = pal("eu bebo chá de jiló todo dia").map((p) => ({ palavra: p.txt, bruto: p.txt, t: p.t + 0.05, f: p.f, v: 3 })), v = pal("chá de jiló", 0.8), novas = n.retempoTexto(v, "chá de gengibre");
  const r = n.trocaNaLista(tr, v, novas, (p, x) => ({ bruto: p.txt, t: p.t, v: x.v }));
  assert.equal(r.map((p) => p.bruto).join(" "), "eu bebo chá de gengibre todo dia"); assert.equal(r[4].v, 3);
  assert.equal(n.trocaNaLista(tr, pal("nada a ver", 30), novas, (p) => p), null);
});
test("trocar em todas: ignora acento e maiúscula e mantém a pontuação", () => {
  const p = abrir(); assert.deepEqual(p.erros, []);
  const f = (t, t0) => { const x = pal(t, t0); return { palavras: x, novas: x.map((y) => ({ ...y })), sons: {} }; };
  p.ctx.fr = [f("Chá de Jiló, todo dia.", 0), f("sem isso", 9), f("o jilo ajuda", 12)];
  assert.equal(p.roda('lf = { frases: fr }; trocaEmTodas("jilo", "gengibre")'), 2);
  assert.equal(p.roda('lf.frases.map((x) => lfTexto(x.novas)).join(" | ")'), "Chá de gengibre, todo dia. | sem isso | o gengibre ajuda");
  assert.equal(p.roda("lfMudadas().length"), 2);
});
test("legenda antiga já corrigida uma vez: o trecho inteiro continua sendo o do começo", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "leg-")), v = pal("um dois três. quatro cinco seis. sete oito nove.");
  n.gravaManifesto(d, "r2", cam(v, 50, { trechos: [{ ini: 20, dur: 50 }] }), [{ arquivo: path.join(d, "legenda-b-001.mov"), t: 24, dur: 4 }]);
  const c = (nome, ini, fim, entrada) => ({ tr: 2, ini, fim, entrada, midia: path.join(d, nome) });
  const antiga = (x) => cam(v, 0, { trechos: [{ ini: x.ini - x.entrada, dur: x.entrada + x.fim - x.ini }] });
  const f = n.lerTimeline([c("legenda-a-001.mov", 20, 24, 0), c("legenda-b-001.mov", 24, 28, 0), c("legenda-a-001.mov", 28, 70, 8)], { antiga });
  assert.equal(f.length, 1); assert.deepEqual(f[0].trechos, [{ ini: 20, dur: 50 }]); assert.equal(f[0].antiga, true);
});
