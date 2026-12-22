const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const n = require("../MeuPainel/nucleo.js");
// contrato mínimo que satisfaz tudo
const bom = () => { const modelos = {};
  for (const [id, req] of Object.entries(n.PRECISA_POP)) { const m = (modelos[id] = {});
    for (const [c, o] of Object.entries(req)) { if (c === "itens") { const [l, sub] = o; m[l] = { tipo: "lista", itens: Object.fromEntries(Object.entries(sub).map(([s, so]) => [s, so ? { tipo: "opcao", opcoes: so } : { tipo: "texto" }])) }; }
      else m[c] = o ? { tipo: "opcao", opcoes: o } : { tipo: "texto" }; } }
  return { app: "feital-pop", api: n.API_POP, versao: "1.1.0", modelos, icones: ["dinheiro", "prostata"], sons: [] }; };
test("contrato do Feital Pop: tudo certo, campo que sumiu, opção trocada, ícone que falta", () => {
  assert.deepEqual(n.conferirContratoPop(bom()).erros, []);
  const c = bom(); delete c.modelos["cta-seta"].destaque; c.modelos["lista-marcando"].itens.itens.marca.opcoes = ["certo"];
  const r = n.conferirContratoPop(c, { icones: ["dinheiro", "gengibre"] });
  assert.equal(r.ok, false);
  assert.ok(r.erros.some((e) => /cta-seta.*destaque/.test(e)) && r.erros.some((e) => /numero/.test(e)));
  assert.ok(r.avisos.some((a) => /gengibre/.test(a)));
  assert.equal(n.conferirContratoPop({ app: "outro" }).ok, false);
  // tema sem ícone no Pop não vira cartão
  const fala = "O remédio para a próstata custa dinheiro".split(" ").map((w, i) => ({ palavra: w.toLowerCase(), bruto: w, t: i * 0.4, f: i * 0.4 + 0.3 }));
  const s = n.sugerirPops(fala, { icones: ["dinheiro"] }).filter((x) => x.tipo === "icone");
  assert.ok(s.every((x) => x.dados.cartoes.every((k) => k.icone === "dinheiro")));
});
// o Feital Pop deste PC (se estiver aqui) cumpre o contrato: roda sozinho, sem servidor
const POP = path.join(__dirname, "..", "..", "feital-pop");
test("o Feital Pop desta pasta cumpre o que o painel precisa", { skip: !fs.existsSync(path.join(POP, "server.mjs")) }, async () => {
  const { pathToFileURL } = require("url");
  const { camposDe, ICONES } = await import(pathToFileURL(path.join(POP, "comum", "base.mjs")));
  const modelos = {};
  for (const id of fs.readdirSync(path.join(POP, "modelos"))) {
    const m = (await import(pathToFileURL(path.join(POP, "modelos", id, "modelo.mjs")))).default;
    const op = (x) => (x.opcoes ? { opcoes: x.opcoes.map((o) => (Array.isArray(o) ? o[0] : o)) } : {});
    modelos[id] = Object.fromEntries(camposDe(m).map((c) => [c.id, { tipo: c.tipo, ...op(c), ...(c.itens ? { itens: Object.fromEntries(c.itens.map((x) => [x.id, { tipo: x.tipo, ...op(x) }])) } : {}) }]));
  }
  const r = n.conferirContratoPop({ app: "feital-pop", api: n.API_POP, modelos, icones: Object.keys(ICONES) }, { icones: [...new Set(n.TEMAS_POP.map((t) => t[0]))] });
  assert.deepEqual(r.erros, []); assert.deepEqual(r.avisos, []);
});
