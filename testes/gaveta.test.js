// gaveta de ferramentas: toda tela tem botão, todo botão tem tela, e nada que existia nas abas antigas sumiu
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { abrir, PAINEL } = require("./tela-falsa.js");
const html = fs.readFileSync(path.join(PAINEL, "index.html"), "utf8");
test("toda tela tem um caminho até ela, e todo botão leva a uma tela que existe", () => {
  const p = abrir(); assert.deepEqual(p.erros, []);
  const telas = [...html.matchAll(/id="aba-(\w+)"/g)].map((m) => m[1]).sort(), caminhos = [...p.roda("[...TELAS]")].sort(); assert.deepEqual(telas, caminhos);
  for (const m of html.matchAll(/href="#([gt]-\w+)"/g)) assert.ok(html.includes('id="' + m[1] + '"'), m[1]);
  for (const ic of p.roda("FERRAMENTAS.map((f) => f[1])")) assert.ok(html.includes('id="g-' + ic + '"'), ic);
});
test("cada ferramenta está na tela certa e nenhum id se repete", () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]); assert.equal(new Set(ids).size, ids.length);
  const onde = (id) => [...html.slice(0, html.indexOf('id="' + id + '"')).matchAll(/id="aba-(\w+)"/g)].pop()[1];
  for (const [id, t] of Object.entries({ bCortar: "cor", bPrimeiro: "cor", bAvTudo: "av", v_res: "av", bPunch: "cam", bCamera: "cam", bTrans: "tra", bAuto: "vid", bBuscar: "vid", bPin: "pin", bRevAplicar: "rev", bTeste: "cfg", bEsquecer: "cfg", c_ffmpeg: "cfg", c_pastaSfx: "cfg", c_trilha: "cfg", temas: "cfg", gaveta: "ini" })) assert.equal(onde(id), t, id);
  assert.equal((html.match(/<details/g) || []).length, (html.match(/<\/details>/g) || []).length); assert.equal((html.match(/<section/g) || []).length, (html.match(/<\/section>/g) || []).length);
});
test("tela guardada que não existe mais cai no Montar", () => { const p = abrir(); p.roda('mpAbrirAba("xyz")'); assert.equal(p.roda("telaAtual"), "ini"); p.roda('mpAbrirAba("av")'); assert.equal(p.roda('$("gQual").value'), "av"); });
