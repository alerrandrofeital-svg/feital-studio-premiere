// material deste bloco: casar uma pasta com as frases
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), os = require("os"), path = require("path");
const n = require("../MeuPainel/nucleo.js");

test("nome do arquivo vira dica de cena, sem código nem data", () => {
  assert.equal(n.nomeLimpo("C:\\x\\F27 arroz queimando.mp4"), "arroz queimando");
  assert.equal(n.nomeLimpo("Elderly_woman_looking_202608162101.mp4"), "Elderly woman looking");
  assert.equal(n.nomeLimpo("IMG_2033.jpg"), "");
  assert.equal(n.nomeLimpo("5524280-uhd_3840_2160_30fps.mp4"), "");
});
test("cada arquivo entra uma vez só, na frase de nota maior, e nota baixa não entra", () => {
  const r = n.casaMaterial([[9, 8, 0], [10, 2, 3], [6.9, 6, 5.4]]);
  assert.deepEqual(r.map((x) => [x.k, x.j]), [[0, 1], [1, 0]]);
});
test("arquivo que não cabe na frase (curto ou já usado) vai pra outra", () => {
  const r = n.casaMaterial([[9], [8]], { pode: (k) => k !== 0 });
  assert.deepEqual(r.map((x) => [x.k, x.j]), [[1, 0]]);
});
test("acha a frase copiada mesmo com pontuação diferente, e recusa invenção", () => {
  const f = ["Tempo ouvindo uma história do seu neto.", "Não era apenas o arroz queimado."];
  assert.equal(n.achaFrase("não era apenas o arroz queimado", f), 1);
  assert.equal(n.achaFrase("um texto que não está no roteiro", f), -1);
});
test("1 a cada N: material sempre entra e o b-roll do lado dá lugar", () => {
  assert.deepEqual(n.marcaFrequencia(7, 2, [3]), [true, false, false, true, false, true, false]);
  assert.deepEqual(n.marcaFrequencia(3, 1, [1]), [true, true, true]);
  assert.deepEqual(n.marcaFrequencia(4, 2, [], (k) => k > 0), [false, true, false, true]);
});
test("Qwen: junta as notas dos dois sentidos e aguenta resposta quebrada", async () => {
  let c = 0;
  const gera = async (u, p) => { c++; if (p.prompt.startsWith("Roteiro")) return '{"trechos":[{"copia":"o arroz queimou na panela","nota":9}]}'; return c % 2 ? "{quebrado" : '{"m":[{"id":"A","nota":7},{"id":"Z","nota":9}]}'; };
  const q = await n.notasDoQwen(["bom dia pra você", "o arroz queimou na panela"], ["arroz queimando"], { gera });
  assert.equal(q.mat[1][0], 9); assert.equal(q.mat[0][0], 0);
  assert.equal(q.fra[0][0] + q.fra[1][0], 7);
});
test("Qwen fora do ar: avisa em vez de fingir que casou", async () => {
  await assert.rejects(n.notasDoQwen(["a b", "c d"], ["x", "y", "z", "w"], { gera: async () => { throw new Error("Ollama não respondeu"); } }), /Ollama/);
});
test("descrição fica guardada: só o arquivo novo é descrito", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "mat-")), cache = path.join(d, "c.json"), m = path.join(d, "a.jpg"); fs.writeFileSync(m, "x");
  let c = 0; const chat = async () => "cena " + ++c, i = (nome) => ({ caminho: nome, tamanho: 1, mtime: 1, miniaturas: [m] });
  assert.deepEqual(await n.descreveMaterial([i("a")], { cache, chat }), ["cena 1"]);
  assert.deepEqual(await n.descreveMaterial([i("a"), i("b")], { cache, chat }), ["cena 1", "cena 2"]);
});
test("arquivo citado em toda frase (coringa) perde o peso; o citado só uma vez fica igual", () => {
  const m = n.semCoringa(Array.from({ length: 10 }, (_, k) => [7, k === 3 ? 9 : 0]));
  assert.equal(m[0][0], 0); assert.equal(m[3][1], 9);
});
test("bloco: o mesmo arquivo entra uma vez em cada criativo; desligado, só num deles", () => {
  const notas = [[9], [8], [8.5]], grupo = (k) => (k < 2 ? 0 : 1);
  assert.deepEqual(n.casaMaterial(notas, { grupo, outros: true }).map((x) => x.k), [0, 2]);
  assert.deepEqual(n.casaMaterial(notas, { grupo }).map((x) => x.k), [0]);
});
test("repetir no mesmo vídeo: só com nota alta, longe da outra vez e sem tirar a vez de outro arquivo", () => {
  const ini = [0, 5, 30, 60], repete = { corte: 10, longe: (a, b) => Math.abs(ini[a] - ini[b]) >= 15 };
  assert.deepEqual(n.casaMaterial([[14], [13], [12], [9]], { repete }).map((x) => x.k), [0, 2]);
  assert.deepEqual(n.casaMaterial([[14, 0], [0, 0], [12, 8], [0, 0]], { repete }).map((x) => [x.k, x.j]), [[0, 0], [2, 1]]);
});
test("encaixar de novo: o que você escolheu à mão fica e conta como uso", () => {
  const r = n.casaMaterial([[9, 0], [8, 7.5]], { fixos: [{ k: 0, j: 0 }], pode: (k) => k !== 0 });
  assert.deepEqual(r.map((x) => [x.k, x.j]), [[1, 1]]);
});
test("encaixar de novo na tela: material novo entra, troca manual fica, material tirado volta pra biblioteca", async () => {
  const p = require("./tela-falsa.js").abrir();
  p.ctx.lado = (c, material) => ({ caminho: c, duracao: 9, material, semTextoOk: true });
  const r = await p.roda(`(async () => {
    const b = (c) => lado(c), m = (c) => lado(c, true);
    const t = (ini, x) => Object.assign({ ini, dur: 3, texto: "t", q: "q", q0: "q", ops: [b("b" + ini), b("c" + ini)], escolha: b("b" + ini), marcado: true, mat: [], par: null }, x);
    auto = [t(0), t(3, { manual: true, escolha: b("meu") }), t(6, { escolha: m("velho"), ops: [m("velho"), b("b6")] })]; autoCtx = { id: 1, freq: 1, tudo: true };
    atualizaMaterial = async () => {}; atualizaUsadosSeq = async () => {}; atualizaBloco = async () => {}; tiraTexto = async () => {};
    casaMaterialDoBloco = async (tr) => { for (const x of tr) { x.mat = []; x.par = null; } tr[0].mat = [m("novo")]; tr[0].par = "novo"; return 1; };
    window.__adobe_cep__.evalScript = (c, cb) => cb('{"ok":true,"id":1,"nome":"x"}');
    await encaixaDeNovo(); return JSON.stringify(auto.map((x) => [x.escolha.caminho, x.marcado]));
  })()`);
  assert.deepEqual(JSON.parse(r), [["novo", true], ["meu", true], ["b6", true]]);
});
test("a pasta guardada do jeito antigo (texto) continua valendo como lista", () => {
  const p = require("./tela-falsa.js").abrir();
  assert.equal(p.roda(`JSON.stringify([listaMat("C:/x"), listaMat(["a", "b"]), listaMat(undefined)])`), '[["C:/x"],["a","b"],[]]');
});
test("material: arquivo feito pro vídeo entra ao menos uma vez, na melhor frase livre", () => {
  // o 2º arquivo não passa do corte em lugar nenhum; sem garante ele some, com garante vai pra frase 2 (a 1 já é do 1º)
  const notas = [[9, 5], [0, 4], [0, 4.5]];
  assert.deepEqual(n.casaMaterial(notas).map((x) => [x.k, x.j]), [[0, 0]]);
  assert.deepEqual(n.casaMaterial(notas, { garante: 1 }).map((x) => [x.k, x.j]), [[0, 0], [2, 1]]);
  assert.deepEqual(n.casaMaterial([[9, 0.5]], { garante: 1 }).map((x) => x.j), [0], "sem sinal nenhum não entra no chute");
});
test("material: nome do arquivo ganha nota só na frase que se destaca pra ele", () => {
  // 6 frases; o arquivo 0 tem nome específico (frase 2 bem acima das outras), o 1 é genérico (todas iguais)
  const vf = [[1, 0], [1, 0], [0, 1], [1, 0], [1, 0], [1, 0]], vn = [[0, 1], [0.7, 0.7], null];
  const r = n.notaDoNome(vn, vf);
  assert.ok(r[2][0] > 2 && r[0][0] === 0, "o específico ganha na frase dele");
  assert.ok(r.every((l) => l[1] < 1), "o genérico não ganha em lugar nenhum");
  assert.ok(r.every((l) => l[2] === 0), "sem nome, zero");
});
