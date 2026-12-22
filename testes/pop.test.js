// Acabamento com o Feital Pop: momentos escolhidos pela fala
const test = require("node:test"), assert = require("node:assert/strict"), n = require("../MeuPainel/nucleo.js");
const fala = (txt, t0 = 0, passo = 0.35) => txt.split(/\s+/).map((palavra, i) => ({ palavra, t: +(t0 + i * passo).toFixed(2), f: +(t0 + i * passo + 0.3).toFixed(2) }));

test("palavras do tema viram cartões com ícone, juntando as que caem perto", () => {
  const p = fala("Você já gastou dinheiro com remédios que não resolvem a dor da próstata?");
  const s = n.sugerirPops(p);
  assert.equal(s.length, 1);
  assert.equal(s[0].modelo, "cartoes");
  assert.deepEqual(s[0].dados.cartoes.map((c) => c.icone), ["dinheiro", "comprimido", "dor"]);
  assert.equal(s[0].dados.cartoes[0].texto, "DINHEIRO");
  assert.ok(Math.abs(s[0].dados.cartoes[0].entra - 0.25) < 0.01, "cartão entra na palavra");
  assert.equal(s[0].t, +(p[3].t - 0.25).toFixed(3));
});
test("respeita o espaço entre animações e o que já está ocupado", () => {
  const p = [...fala("o chá de gengibre", 0), ...fala("tome o chá de novo", 5), ...fala("a dor sumiu", 20)];
  const s = n.sugerirPops(p, { gap: 8 });
  assert.deepEqual(s.map((x) => x.rotulo), ["🃏 CHÁ + GENGIBRE", "🃏 DOR"]);
  assert.deepEqual(n.sugerirPops(p, { ocupado: [[19, 23]] }).map((x) => x.rotulo), ["🃏 CHÁ + GENGIBRE"]);
});
test("chamada pra ação no fim vira seta; no começo do vídeo não", () => {
  const corpo = fala("isso aqui funciona de verdade e muita gente já está usando " .repeat(4).trim(), 0, 0.4);
  const fim = corpo[corpo.length - 1].f;
  const s = n.sugerirPops([...corpo, ...fala("Então clique no botão abaixo e assista agora.", fim + 0.5)]);
  const cta = s.find((x) => x.tipo === "cta");
  assert.ok(cta, "achou o CTA");
  assert.equal(cta.modelo, "cta-seta");
  assert.ok(cta.t > fim);
  assert.equal(n.sugerirPops([...corpo, ...fala("Então clique no botão abaixo e assista agora.", fim + 0.5)], { ocupado: [[cta.t + 1, cta.t + 3]] }).filter((x) => x.tipo === "cta").length, 0, "não põe seta onde já tem animação");
  assert.equal(n.sugerirPops([...fala("clique no botão abaixo pra ver"), ...corpo.map((p) => ({ ...p, t: p.t + 5, f: p.f + 5 }))]).filter((x) => x.tipo === "cta").length, 0);
});
test("números por extenso viram número que conta", () => {
  const ws = (s) => s.split(" ");
  assert.equal(n.lerNumero(ws("trezentos e cinquenta reais"), 0).n, 350);
  assert.equal(n.lerNumero(ws("dois mil e quinhentos"), 0).n, 2500);
  assert.equal(n.lerNumero(ws("noventa e sete por cento"), 0).fim, 3);
  const s = n.sugerirPops([...fala("Custa de trezentos e cinquenta reais por noventa e sete hoje.", 0), ...fala("Noventa por cento dos homens sentem isso.", 20), ...fala("Em sete dias você sente a diferença.", 40), ...fala("Um dia eu descobri.", 60)]);
  assert.deepEqual(s.filter((x) => x.tipo === "numero").map((x) => x.rotulo), ["🔢 R$ 350 → R$ 97", "🔢 90%", "🔢 7 dias"]);
  const p = s.find((x) => x.rotulo === "🔢 R$ 350 → R$ 97");
  assert.equal(p.dados.de, 350); assert.equal(p.dados.ate, 97); assert.equal(p.modelo, "numero-conta");
});
test("enumeração de sintomas e de preparo vira lista que marca", () => {
  const s = n.sugerirPops([...fala("Você sente a vontade de urinar, o gotejamento, as noites mal dormidas e a ardência?", 0), ...fala("Ferva a água, coloque o gengibre, espere dez minutos.", 30), ...fala("Ontem, hoje, amanhã, sempre.", 60)]);
  const l = s.filter((x) => x.tipo === "lista");
  assert.equal(l.length, 2);
  assert.equal(l[0].dados.titulo, "SINTOMAS");
  assert.deepEqual(l[0].dados.itens.map((x) => x.texto), ["Você sente a vontade de urinar", "Gotejamento", "Noites mal dormidas e a ardência"]);
  assert.equal(l[1].dados.titulo, "MODO DE PREPARO");
  assert.deepEqual(l[1].dados.itens.map((x) => x.marca), ["numero", "numero", "numero"]);
  assert.ok(l[1].dados.itens[0].entra > 0 && l[1].dados.itens[1].entra > l[1].dados.itens[0].entra);
});
test("palavras comuns não viram ícone", () => {
  assert.equal(n.temaDe("cara"), null);
  assert.equal(n.temaDe("dois"), null);
  assert.equal(n.temaDe("Remédios,").icone, "comprimido");
  assert.equal(n.temaDe("próstata").icone, "prostata");
});
