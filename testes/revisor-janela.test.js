// janela separada do Revisor: conversa com o painel principal e arquivos no lugar
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), { abrir, PAINEL } = require("./tela-falsa.js");
const le = (a) => fs.readFileSync(path.join(PAINEL, a), "utf8");
const SUG = [["buraco", 1, true], ["buraco", 2], ["transicao", 3], ["selo", 4]].map(([tipo, t, tela]) => ({ tipo, t, tela, titulo: tipo, detalhe: "x", marcado: true }));
function monta() {
  const p = abrir(); p.ctx.SUG = SUG.map((x) => ({ ...x })); p.ctx.Event = class { constructor(t) { this.type = t; } };
  p.roda('rev = { mapa: { nome: "S", video: [] }, palavras: [], sug: SUG, resumo: { planos: 3, media: 2 }, quando: 5 }; for (const k of RV_CAMPOS) $(k).dispatchEvent = () => {};');
  p.pede = (cmd, x) => p.ctx.__adobe_cep__.dispatchEvent({ type: "feital.revisor.pede", data: JSON.stringify({ cmd, ...x }) });
  p.estado = () => JSON.parse(p.enviados.filter((e) => e.type === "feital.revisor.estado").pop().data);
  return p;
}
test("as duas janelas estão no manifesto, e tudo que o Revisor usa existe", () => {
  const m = le("CSXS/manifest.xml"), html = le("revisor.html"), js = le("revisor/revisor.js"), index = le("index.html");
  for (const id of ["painel", "revisor"]) assert.equal(m.split('Id="br.feital.meupainel.' + id + '"').length, 3);
  for (const x of js.matchAll(/\$\("(\w+)"\)/g)) assert.ok(html.includes('id="' + x[1] + '"'), x[1]);
  for (const x of html.matchAll(/(?:src|href)="([^"#]+)"/g)) assert.ok(fs.existsSync(path.join(PAINEL, x[1])), x[1]);
  for (const k of html.match(/id="rv_\w+"/g)) assert.ok(index.includes(k), k);
  assert.ok(fs.existsSync(path.join(PAINEL, "fontes/nunito.woff2")));
});
test("a janela dá oi e recebe a lista por grupo; ajuste de corte vem só como aviso", () => {
  const p = monta(); p.pede("oi"); const e = p.estado();
  assert.deepEqual(e.rev.sug.map((x) => x.grupo), ["Imagem", "Corte", "Transições", "Selos"]);
  assert.deepEqual(e.rev.sug.map((x) => x.mao), [false, true, false, false]); assert.equal(e.rev.seq, "S");
});
test("sem a janela à vista, nada é enviado", () => { const p = monta(); p.roda("contaProRevisor(true)"); assert.equal(p.enviados.length, 0); });
test("desmarcar vale no painel; pedido desconhecido ou estragado é ignorado", () => {
  const p = monta(); p.pede("marcar", { ks: ["transicao@3.0"], on: false });
  assert.equal(p.roda("rev.sug[2].marcado"), false); assert.equal(p.estado().rev.sug[2].marcado, false);
  p.pede("constructor"); p.pede("naoexiste"); p.ctx.__adobe_cep__.dispatchEvent({ type: "feital.revisor.pede", data: "{quebrado" });
});
test("aplicar recusa, sem mexer em nada, se a lista mudou", async () => {
  const p = monta(); await assert.rejects(p.roda('aplicaPedido(["transicao@3.0", "sumiu@9.0"])'), /lista mudou/);
  assert.equal(p.roda("rev.sug.filter((x) => x.marcado).length"), 4);
});
test("vídeo pronto emendado (mais de 3 min sem corte) vira um aviso só", () => {
  const n = require(path.join(PAINEL, "nucleo.js")), c = (ini, fim) => ({ tr: 0, i: ini, nome: ini + ".mp4", midia: "C:/" + ini + ".mp4", ini, fim, escala: 100, fx: [] });
  const r = n.revisarTimeline({ nome: "S", w: 1080, h: 1440, fps: 30, fim: 1800, video: [c(0, 20), c(20, 1800)], audio: [] }, [], { tipos: { ritmo: true, transicoes: false, selos: false, problemas: false } }).sug.filter((x) => x.tipo === "ritmo");
  assert.equal(r.filter((x) => x.aviso).length, 1); assert.ok(r.length > 2 && r.length < 12); assert.ok(r.every((x) => x.aviso || x.t < 20));
});
test("mudar uma opção na janela muda no painel e pede nova conferida", () => {
  const p = monta(); p.roda('revAss = "abc"'); p.pede("opcao", { id: "rv_trans", valor: false });
  assert.equal(p.roda('$("rv_trans").checked'), false); assert.equal(p.roda("revAss"), "");
  p.pede("opcao", { id: "c_ffmpeg", valor: "x" }); assert.notEqual(p.roda('$("c_ffmpeg").value'), "x");
});
