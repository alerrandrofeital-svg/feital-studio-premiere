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

test("frases: fala partida entre duas camadas (b-roll → avatar) vira uma frase só, e a correção volta pra cada camada", () => {
  const A = { delta: 0 }, B = { delta: 0 }, w = (txt, t) => ({ txt, t, f: t + 0.3 });
  const fr = [
    { folha: A, ini: 1, fim: 1.9, palavras: [w("ela", 1), w("lucra", 1.6)] },
    { folha: B, ini: 2, fim: 2.9, palavras: [w("com", 2), w("remedio.", 2.6)] },
    { folha: A, ini: 3.2, fim: 3.5, palavras: [w("Outra.", 3.2)] },
  ];
  const g = n.agrupaFrases(fr);
  assert.equal(g.length, 2); assert.equal(g[0].partes.length, 2);
  const o = n.retempoGrupo(g[0].partes, "ela lucra com remédio.");
  assert.deepEqual(o.map((l) => l.map((p) => p.txt)), [["ela", "lucra"], ["com", "remédio."]]);
});

test("frases: palavra repetida no corte (nas duas camadas) aparece uma vez e a correção vai pras duas", () => {
  const A = { delta: 0 }, B = { delta: 0 }, w = (txt, t) => ({ txt, t, f: t + 0.3 });
  const g = n.agrupaFrases([
    { folha: A, ini: 1, fim: 2.3, palavras: [w("Quantos", 1), w("comprimidos", 1.4), w("você", 1.8), w("tome.", 2.0)] },
    { folha: B, ini: 1.8, fim: 2.3, palavras: [w("você", 1.8), w("tome.", 2.0)] },
  ]);
  assert.equal(g.length, 1);
  assert.equal(n.palavrasDoGrupo(g[0].partes).map((x) => x.p.txt).join(" "), "Quantos comprimidos você tome.");
  const o = n.retempoGrupo(g[0].partes, "Quantos comprimidos você toma.");
  assert.deepEqual(o.map((l) => l.map((p) => p.txt).join(" ")), ["Quantos comprimidos você toma.", "você toma."]);
});

test("frases: palavra repetida com tempo diferente (correção espremida numa camada) conta uma vez, no tempo da cópia boa", () => {
  const A = { delta: 0 }, B = { delta: 0 };
  const partes = [
    { folha: A, palavras: [{ txt: "comprimidos", t: 84.17, f: 84.63 }, { txt: "você", t: 84.63, f: 84.71 }, { txt: "tome", t: 84.63, f: 84.83 }] },
    { folha: B, palavras: [{ txt: "você", t: 84.87, f: 85.14 }, { txt: "tome.", t: 85.15, f: 85.45 }] },
  ];
  assert.ok(n.repeteNoCorte(partes));
  assert.equal(n.palavrasDoGrupo(partes).map((x) => x.p.txt).join(" "), "comprimidos você tome.");
  const o = n.retempoGrupo(partes, "comprimidos você tome.");
  assert.deepEqual(o.map((l) => l.map((p) => p.txt).join(" ")), ["comprimidos", "você tome."]);
});

test("câmera estável: cortes seguidos do mesmo vídeo ganham o mesmo centro, e a câmera não anda", () => {
  const ro = { W: 1080, H: 1440, amostras: [] }; for (let t = 0; t <= 20; t += 0.1) ro.amostras.push([+t.toFixed(1), 0.4 + 0.1 * Math.sin(t), 0.35, 0.3, 0.3]);
  const a = { midia: "av", ini: 0, fim: 3, entrada: 0 }, b = { midia: "av", ini: 3, fim: 6, entrada: 4 }, c = { midia: "outro", ini: 6, fim: 8, entrada: 0 };
  const m = n.centrosEstaveis([a, b, c], { av: ro, outro: ro });
  assert.strictEqual(m.get(a), m.get(b)); assert.notStrictEqual(m.get(a), m.get(c));
  const r = n.caminhoCamera(ro, { ...a, mov: { s: 100, x: 0.5, y: 0.5 } }, { W: 1080, H: 1440, fps: 24 }, { modo: "estavel", fixo: m.get(a) });
  assert.ok(r.chaves.every((k) => k.x === r.chaves[0].x && k.y === r.chaves[0].y && k.s === r.chaves[0].s));
});

test("roteiro na transcrição: texto do documento com o tempo do whisper; alucinação sai; frase cortada sai", () => {
  const w = (s, t0) => s.split(" ").map((x, i) => ({ palavra: n.normalizar(x).replace(/[^a-z0-9]/g, ""), bruto: x, t: t0 + i * 0.4, f: t0 + i * 0.4 + 0.3 }));
  const pal = [...w("Sua próstata! Continuem inchada. depois de quatorze anos", 0), ...w("se inscreva no canal", 3.0).map((p) => ({ ...p, t: 3, f: 3 })), ...w("o tomate chega.", 4)];
  const r = n.alinhaRoteiro(pal, { texto: "Sua próstata continua inchada depois de quatorze anos. Isso foi cortado da edição aqui. O Tomate chega.", original: "Sua próstata continua inchada depois de 14 anos. Isso foi cortado da edição aqui. O Tomate chega." });
  assert.strictEqual(r.palavras.map((p) => p.bruto).join(" "), "Sua próstata continua inchada depois de 14 anos. O Tomate chega.");
  assert.ok(r.usouOriginal); assert.strictEqual(r.palavras[2].t, 0.8); assert.strictEqual(r.soRoteiro.length, 1);
});
