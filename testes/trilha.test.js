// aba Montar: a trilha mostra o estado certo de cada etapa, e os ajustes dela valem por cima do estilo
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { abrir, PAINEL } = require("./tela-falsa.js");
const html = fs.readFileSync(path.join(PAINEL, "index.html"), "utf8");
const abre = () => { const p = abrir(); p.ctx.Event = class { constructor(t) { this.type = t; } }; return p; };
test("trilha: toda etapa do motor tem o seu lugar na tela, na mesma ordem, e todo ajuste espelhado existe", () => {
  const n = require(path.join(PAINEL, "nucleo.js")), li = [...html.matchAll(/<li class="etapa" id="et_(\w+)"/g)].map((x) => x[1]);
  assert.deepEqual(li, n.ETAPAS.map((e) => e.k));
  for (const x of html.matchAll(/data-espelho="(\w+)"/g)) assert.ok(html.includes('id="' + x[1] + '"'), x[1]);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1]); assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], "id repetido");
});
test("trilha: pronto, rodando, esperando você, falhou, pulada e fora", () => {
  const p = abre(), e = (st, oc) => p.roda("ocupado=" + !!oc + ";nucleo.ETAPAS.map((e) => estadoT(" + JSON.stringify(st) + ", e.k)).join()");
  const ordem = ["corte", "avatar", "broll", "legenda", "acabamento"];
  assert.equal(e({ ordem, atual: "avatar", fase: "escolha", estado: { corte: "ok" } }), "feita,pausa,fora,espera,espera,espera");
  assert.equal(e({ ordem, atual: "broll", fase: "rodando", estado: { corte: "ok", avatar: "pulou" } }, true), "feita,pulou,fora,agora,espera,espera");
  assert.equal(e({ ordem, atual: "legenda", fase: "pausa", estado: { corte: "ok", avatar: "ok", broll: "ok", legenda: "falhou" } }), "feita,feita,fora,feita,falhou,espera");
  assert.equal(e({ ordem, atual: "acabamento", fase: "fim", estado: { corte: "ok", avatar: "ok", broll: "ok", legenda: "ok", acabamento: "ok" } }), "feita,feita,fora,feita,feita,feita");
  assert.equal(e(null), "espera,espera,espera,espera,espera,espera");
});
test("trilha: o ajuste que você fez vale por cima do estilo na hora de montar", () => {
  const p = abre(); p.roda('for (const k of Object.keys(ESTILOS_MONTAR.punch.campos)) if ($(k)) $(k).dispatchEvent = () => {}; mxAjuste = { k_limiar: "0.7" }; aplicaEstiloMontar("punch")');
  assert.equal(p.roda('$("k_limiar").value'), "0.7"); assert.equal(p.roda('$("k_folga").value'), "0.08");
});
test("a trilha segue a sequência aberta: montagem pronta de outra sequência sai da frente, montagem no meio não some", () => {
  const p = abrir(), ve = (st, seq) => { p.ctx.__s = st; p.ctx.__q = seq; return p.roda('montarPend = __s; seqT = __q; querT = null; desenhaTrilha(); JSON.stringify([outraT(montarPend), $("t_seq").textContent, $("bMontar").style.display, $("t_outra").style.display])'); };
  const st = (x) => ({ v: 1, id: "cinema", ordem: ["corte"], atual: "corte", estado: { corte: "ok" }, snap: {}, copias: [], res: {}, seqNome: "A", seqId: "1", projeto: "X.prproj", fase: "fim", ...x }), seq = (x) => ({ nome: "B", id: "2", duracao: 5, projeto: "x.prproj", ...x });
  assert.strictEqual(ve(st(), seq()), '["nova","B","",""]');
  assert.strictEqual(ve(st(), seq({ id: "1", nome: "A" })), '[null,"A","none","none"]');
  assert.strictEqual(ve(st(), seq({ id: "9", nome: "A" })), '[null,"A","none","none"]');   // mesmo projeto e nome, id novo: é a mesma
  assert.strictEqual(ve(st({ fase: "pausa" }), seq()), '["montagem","A","none",""]');
  assert.strictEqual(ve(st({ fase: "pausa" }), seq({ projeto: "Y.prproj" })), '["nova","B","",""]');
  assert.strictEqual(p.roda('querT = { seq: "2", ver: "montagem" }; desenhaTrilha(); $("t_seq").textContent'), "A");
});
test("sem trilha de áudio livre: a música cria a próxima; se falhar, tentar de novo não volta a etapa", async () => {
  const p = abrir();
  assert.equal(p.roda('podeRepetir({ erros: ["Trilha: sem lugar"] })'), true);
  assert.equal(p.roda('podeRepetir({ erros: ["Trilha: x", "Legenda animada: y"] })'), false);
  assert.equal(p.roda('podeRepetir({ erros: [] })'), false);
  const src = fs.readFileSync(path.join(PAINEL, "partes", "corte.js"), "utf8"); assert.ok(!/throw new Error\("Não tem trilha de áudio vazia/.test(src));
  const r = await p.roda(`(async () => { const ped = []; __adobe_cep__.evalScript = (c, f) => { ped.push(c); const m = /^(?:[^]*?)(mp_\\w+)\\(/.exec(c)[1];
      const R = { mp_info: { nome: "S", duracao: 10, projeto: "" }, mp_clipes: { clipes: [{ midia: "v.mp4", inicio: 0, fim: 10, entrada: 0, saida: 10 }] }, mp_trilhasAudio: { trilhas: [0, 1, 2, 3].map((i) => ({ i, vazia: false })) }, mp_garanteAudio: { trilhas: 5, criadas: 1 }, mp_inserir: { inseridos: 1 } }[m] || {}; f(JSON.stringify({ ok: true, ...R })); };
    const d = nucleo.trilhaComDucking; nucleo.trilhaComDucking = async () => ({}); const md = fs.mkdirSync; fs.mkdirSync = () => {}; pedir = async () => ({ resultados: [{ caminho: "m.mp3", duracao: 60 }] }); srv = 1;
    try { await fazTrilha({ trilha: 2 }); } finally { nucleo.trilhaComDucking = d; fs.mkdirSync = md; } return ped.filter((x) => /garanteAudio|mp_inserir\\(/.test(x)).map((x) => /garanteAudio\\(5\\)/.test(x) ? "cria A5" : /, 4, /.test(x) ? "poe na A5" : x).join("|"); })()`);
  assert.equal(r, "cria A5|poe na A5");
});
