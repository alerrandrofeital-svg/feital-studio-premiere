// 🔄 Verificar atualização: comparar versões e achar o instalador certo na release
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const n = require(path.join(__dirname, "..", "MeuPainel", "nucleo.js"));
test("atualizar: compara versões como números", () => {
  assert.ok(n.versaoMaior("1.4.10", "1.4.9")); assert.ok(n.versaoMaior("v1.5.0", "1.4.1")); assert.ok(n.versaoMaior("2", "1.9.9"));
  assert.ok(!n.versaoMaior("1.4.1", "1.4.1")); assert.ok(!n.versaoMaior("1.4.0", "1.4.1")); assert.ok(!n.versaoMaior("", "1.4.1"));
});
test("atualizar: pega o instalador do painel, não o pacote de IA", () => {
  const r = n.leRelease({ tag_name: "v1.4.1", body: "x", assets: [{ name: "Setup.Feital.Studio.IA.1.0.0.exe", size: 1 }, { name: "LEIA-ME.txt" }, { name: "Setup.Feital.Studio.1.4.1.exe", size: 9, browser_download_url: "https://exemplo/a.exe" }] });
  assert.equal(r.versao, "1.4.1"); assert.equal(r.exe.nome, "Setup.Feital.Studio.1.4.1.exe"); assert.equal(r.exe.tamanho, 9);
  assert.equal(n.leRelease({ tag_name: "v2", assets: [] }).exe, null);
});
test("atualizar: versao.json do painel bate com a do instalador", () => {
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "MeuPainel", "versao.json"), "utf8")).versao;
  const iss = fs.readFileSync(path.join(__dirname, "..", "instalador", "feital-studio.iss"), "utf8");
  assert.equal(v, /#define Versao "([^"]+)"/.exec(iss)[1]);
});
