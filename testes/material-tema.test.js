const test = require("node:test"), assert = require("node:assert"), n = require("../MeuPainel/nucleo.js");
// teste controlado do chá de cravo (2026-12-22): o joelho entrou em "eliminar toxinas" num roteiro de próstata
const frases = ["Qualquer homem acima dos 40, com a próstata inflamada e problema na cama,", "que ajuda o corpo a eliminar essas toxinas acumuladas.", "Desincha a próstata em poucos dias", "Ele contou que sentia menos vontade de urinar toda hora à noite.", "voltou a ficar em pé com força total."];
test("parte do corpo fora do tema do roteiro não entra", () => {
  const tema = n.temaCorpo(frases);
  assert.deepEqual([...tema], ["prostata"]);
  assert.equal(n.foraDoTema("Toxinas_deteriorando_joelho_articulação.mp4", frases[1], tema), true);
  assert.equal(n.foraDoTema("\"prostata crescendo\": os rins em três momentos", frases[2], tema), false);   // nome certo vale mais que a descrição errada
  assert.equal(n.foraDoTema("glóbulos vermelhos fluindo", frases[1], tema), false);                       // sem parte do corpo: livre
  assert.equal(n.foraDoTema("knee pain elderly", "e a dor no joelho também sumiu", tema), false);         // a frase cita: pode
  assert.equal(n.partesDe("voltou a ficar em pé").size, 0);                                                // "pé" não é parte do corpo aqui
  assert.equal(n.temaCorpo(["sem nada de corpo"]).size, 0);
});
test("CTA no fim não passa do fim da fala (sem tela preta)", () => {
  const ws = "e é por isso que eu peço clique no botão abaixo agora".split(" ").map((w, i) => ({ palavra: w, bruto: w, t: 40 + i * 0.4, f: 40 + i * 0.4 + 0.35 }));
  const cta = n.sugerirPops(ws).find((x) => x.tipo === "cta");
  assert.ok(cta, "achou o CTA");
  const fim = ws[ws.length - 1].f;
  assert.ok(cta.t + cta.dur <= fim + 0.51, "termina até 0,5 s depois da fala");
  assert.equal(cta.dados.duracao, cta.dur);
});
