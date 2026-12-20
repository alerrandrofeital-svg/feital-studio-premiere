// 🪄 Montar em etapas: roda o andamento inteiro com um Premiere de mentira (sequências de brinquedo) e clica nos botões
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const PAINEL = path.join(__dirname, "..", "MeuPainel"), nucleo = require(path.join(PAINEL, "nucleo.js"));
const CODIGO = fs.readFileSync(path.join(PAINEL, "partes/montar.js"), "utf8");
const CAIXAS = ["mx_corte", "mx_avatar", "mx_som", "mx_leg", "mx_broll", "mx_cam", "mx_rev", "mx_plano", "mx_p_corte", "mx_p_avatar", "mx_p_broll", "mx_p_leg", "rv_selos"];

// mundo = projeto de brinquedo; guarda = localStorage (os dois sobrevivem a "fechar o painel")
function abre(mundo, guarda = {}, opc = {}) {
  const els = {}, feito = [];
  class El {
    constructor(id) { Object.assign(this, { id, children: [], style: {}, value: "", checked: false, textContent: "", selectedOptions: [], ouve: {} }); }
    set innerHTML(v) { this.children = []; } get innerHTML() { return ""; }
    appendChild(x) { this.children.push(x); if (this.id === "mx_estilo" && !this.value) this.value = x.value; return x; } addEventListener(e, f) { this.ouve[e] = f; } dispatchEvent() {}
  }
  const $ = (id) => els[id] || (els[id] = new El(id));
  for (const k of CAIXAS) $(k).checked = !(opc.desliga || []).includes(k);
  const ativa = () => mundo.seqs.find((s) => s.id === mundo.ativa), nova = (s, nome) => { const n = { id: "s" + mundo.seqs.length, nome, tem: [...s.tem] }; mundo.seqs.push(n); return n; };
  const JSX = {
    mp_info: () => ({ nome: ativa().nome, id: ativa().id, projeto: "C:\\p\\x.prproj" }), mp_mapaTimeline: () => ({ nome: ativa().nome, duracao: 9, audio: [], video: opc.semVideo ? [] : [{ tr: 0, i: 0, ini: 0, fim: 9, nome: "a.mp4", midia: "a.mp4", fx: [] }] }),
    mp_abrirSeq: (id, nome) => { const s = mundo.seqs.find((x) => x.id === id) || mundo.seqs.find((x) => x.nome === nome); mundo.ativa = s.id; return { nome: s.nome, id: s.id }; },
    mp_pontoEtapa: (r) => { const s = nova(ativa(), ativa().nome + " (" + r + ")"); return { nome: s.nome, id: s.id }; },
    mp_voltarEtapa: (a, c, r) => { const A = mundo.seqs.find((x) => x.id === a), C = mundo.seqs.find((x) => x.id === c), n = A.nome; A.nome += " (" + r + ")"; C.nome = n; mundo.ativa = c; return { nome: n, id: c, descartada: A.nome, idDescartada: a }; },
  };
  const faz = (nome) => async () => { feito.push(nome); if (opc.falha === nome) throw new Error("quebrou"); ativa().tem.push(nome); };
  const ctx = { $, nucleo, console, Promise, path, setTimeout, Event: class {}, window: { confirm: () => true }, document: { createElement: () => new El(""), createTextNode: () => new El("") },
    localStorage: { getItem: (k) => guarda[k] || null, setItem: (k, v) => { guarda[k] = String(v); }, removeItem: (k) => delete guarda[k] },
    log() {}, str: JSON.stringify, cfg: () => ({}), fmt: String, norm: String, tarefa: async (n, f) => { ctx.ultima = f(); await ctx.ultima; },
    jsxJson: async (c) => JSX[c.slice(0, c.indexOf("("))](...JSON.parse("[" + c.slice(c.indexOf("(") + 1, -1) + "]")),
    fazAnalisarCorte: async () => {}, fazCortar: async () => { feito.push("corte"); const s = nova(ativa(), "V (cortada" + (mundo.seqs.some((x) => x.nome === "V (cortada)") ? " 2)" : ")")); s.tem.push("corte"); mundo.ativa = s.id; },
    fazNivelarVoz: async () => {}, fazEscolherAvatar: async (t) => { feito.push("escolhe avatar"); ctx.av = { tipo: t || (opc.semVideo ? "heygen" : "dream") }; }, av: null, botaoTempo: () => new El(""), fazAvatarTudo: async () => { await faz("avatar")(); ctx.res[ativa().nome] = [{ ini: 0, fim: 1 }]; }, fazPintarAvatar: faz("pinta"),
    fazSfxFala: faz("sfx"), fazTrilha: faz("trilha"), fazColocarBroll: faz("broll"), fazLegenda: faz("legenda"), fazCamera: faz("camera"),
    res: {}, avReserva: (n) => ctx.res[n] || [], guardaReserva: (n, l) => { ctx.res[n] = l; }, revFeitos: () => ({}), janelaSelo: (s) => [s.t, s.t + 1], falaDaSequencia: async () => ({ palavras: [] }),
    desenhaAuto() {}, desenhaEstilos() {}, carregaPerso() {}, conferirTexto: async () => {}, quadroScrub: () => new El(""), abrirGaleria() {}, marcaGrupo() {}, redesenhaTudo() {}, avisoGrupo: () => null, botaoLiga: () => new El(""), blocosBroll: () => [] };
  vm.createContext(ctx);
  vm.runInContext(`let revTransTipos, revSomNivel, revTransDur, revTransCada, auto = [], legBloqueios = null, ed = null, rev = null;
    const seloMat = () => {}, sugereBroll = async () => { buscas++; auto = [{ ini: 1, dur: 2, texto: "x", marcado: true, escolha: { caminho: "a.mp4" } }]; }; var buscas = 0;
    const analisaRevisor = async () => (rev = { sug: rv().map((x) => ({ ...x })) });
    const fazRevAplicar = async () => { for (const x of rev.sug) if (x.marcado) aplicou(x); };`, Object.assign(ctx, { rv: () => opc.sug || [], aplicou: (x) => { feito.push(x.tipo); ativa().tem.push(x.tipo); } }));
  $("r_whoosh").type = "checkbox"; $("r_whoosh").checked = true;
  vm.runInContext(CODIGO + "\nretomaMontagem();", ctx, { filename: "montar.js" });
  if (opc.selos) { $("mx_estilo").value = "cinema"; } if (opc.selos) vm.runInContext("previsaoPlano = async () => ({ dur: 9, cenas: [], ds: [], trans: [], selos: [{ t: 5, texto: 'x' }], g: [], marc: [], estAv: '', estBr: '' })", ctx);
  const botoes = () => [...$("mx_principal").children, ...$("mx_planoBox").children].flatMap((x) => [x, ...x.children]).filter((x, i, l) => l.indexOf(x) === i).filter((x) => x.ouve.click), clica = async (t) => { const b = botoes().find((x) => x.textContent.includes(t)); assert.ok(b, "sem o botão " + t + ": " + botoes().map((x) => x.textContent).join(" | ")); b.ouve.click(); await ctx.ultima; };
  return { ctx, feito, clica, refaz: async (k) => { vm.runInContext("refazClique(" + JSON.stringify(k) + ")", ctx); await ctx.ultima; }, $, roda: (c) => vm.runInContext(c, ctx), st: () => vm.runInContext("montarPend", ctx), tem: () => ativa().tem, ativa, textos: () => botoes().map((x) => x.textContent) };
}
const mundo = () => ({ seqs: [{ id: "s0", nome: "V", tem: [] }], ativa: "s0" });

test("etapas: para em cada uma, só segue no botão, e a ordem é corte → avatar → b-roll → legenda → acabamento", async () => {
  const p = abre(mundo()); await p.roda("fazMontar()"); assert.deepEqual(p.feito, ["corte"]); assert.equal(p.st().fase, "pausa");
  await p.clica("Aprovar e seguir: Avatar"); assert.equal(p.st().fase, "escolha"); assert.ok(!p.feito.includes("escolhe avatar"), "pergunta antes de analisar");
  await p.clica("HeyGen"); assert.equal(p.st().fase, "escolha");
  await p.clica("Pintar, exportar"); assert.equal(p.st().atual, "broll"); assert.equal(p.st().fase, "escolha"); assert.ok(!p.feito.includes("broll"));
  await p.clica("Colocar os b-rolls"); assert.equal(p.st().fase, "pausa");
  await p.clica("Aprovar e seguir: Legenda"); await p.clica("Aprovar e seguir: Acabamento");
  assert.equal(p.st().fase, "fim"); assert.deepEqual(p.feito, ["corte", "escolhe avatar", "avatar", "trilha", "broll", "legenda", "camera"]);
});
test("etapas: refazer recomeça de antes da etapa, sem duplicar nada, e não apaga a versão antiga", async () => {
  const m = mundo(), p = abre(m); await p.roda("fazMontar()"); await p.clica("Aprovar"); await p.clica("HeyGen"); await p.clica("Pintar, exportar"); await p.clica("Colocar os b-rolls"); await p.clica("Aprovar");
  const nome = p.ativa().nome; await p.clica("Refazer Legenda");
  assert.deepEqual(p.tem(), ["corte", "avatar", "trilha", "broll", "legenda"]); assert.equal(p.ativa().nome, nome); assert.ok(m.seqs.some((s) => /descartada da legenda/.test(s.nome) && s.tem.includes("legenda")));
  await p.refaz("broll"); assert.equal(p.st().fase, "escolha"); assert.equal(p.roda("buscas"), 1, "não devia buscar de novo"); assert.deepEqual(p.tem(), ["corte", "avatar", "trilha"]);
  await p.refaz("avatar"); assert.deepEqual(p.tem(), ["corte"]); assert.deepEqual(p.ctx.res[nome], []); await p.clica("HeyGen"); await p.clica("Pintar, exportar"); assert.deepEqual(p.tem(), ["corte", "avatar", "trilha"]); assert.equal(p.roda("buscas"), 2);
  await p.refaz("corte"); assert.equal(p.ativa().nome, "V (cortada 2)"); assert.deepEqual(p.tem(), ["corte"]); assert.deepEqual(m.seqs[0].tem, [], "a original não muda");
});
test("etapas: fechar o painel e abrir de novo continua de onde parou, na sequência certa", async () => {
  const m = mundo(), g = {}, a = abre(m, g); await a.roda("fazMontar()"); await a.clica("Aprovar"); await a.clica("HeyGen"); await a.clica("Pintar, exportar");
  m.ativa = "s0"; const b = abre(m, g); await b.clica("Continuar de onde parei"); assert.equal(b.st().fase, "escolha"); assert.equal(b.roda("buscas"), 0); assert.equal(b.$("r_whoosh").checked, false, "o ajuste do estilo se perdeu"); assert.equal(b.ativa().nome, "V (cortada)");
  // fechou no meio do render da legenda: recomeça do ponto guardado, sem legenda dobrada
  await b.clica("Colocar os b-rolls"); const s = JSON.parse(g.meupainel_montagem); await b.clica("Aprovar"); const meio = JSON.parse(g.meupainel_montagem); Object.assign(meio, { fase: "rodando", estado: s.estado }); g.meupainel_montagem = JSON.stringify(meio);
  const c = abre(m, g); await c.clica("Continuar de onde parei"); assert.equal(c.tem().filter((x) => x === "legenda").length, 1);
});
test("etapas: sem avatar na V1, a câmera fica pra depois e não conta como erro", async () => {
  const p = abre(mundo(), {}, { semVideo: true }); await p.roda("fazMontar()"); await p.clica("Seguir sem parar"); assert.equal(p.st().fase, "fim"); assert.ok(!p.feito.includes("camera")); assert.match(p.st().aviso, /pra depois/);
});
test("etapas: pular, seguir sem parar e parar quando algo falha", async () => {
  const p = abre(mundo()); await p.roda("fazMontar()"); await p.clica("Pular Avatar"); assert.equal(p.st().atual, "broll"); await p.clica("Seguir sem b-roll"); assert.ok(!p.feito.includes("broll")); assert.equal(p.st().atual, "legenda");
  const q = abre(mundo()); await q.roda("fazMontar()"); await q.clica("Seguir sem parar"); assert.equal(q.st().fase, "fim"); assert.ok(q.feito.includes("pinta") && q.feito.includes("broll"));
  const r = abre(mundo(), {}, { falha: "legenda" }); await r.roda("fazMontar()"); await r.clica("Seguir sem parar"); assert.equal(r.st().fase, "pausa"); assert.ok(r.textos().some((t) => /Seguir mesmo assim/.test(t))); assert.ok(!r.feito.includes("camera"));
});
test("etapas: o selo entra uma vez só, junto da legenda; sem legenda, entra no acabamento", async () => {
  const sug = [{ tipo: "selo", t: 5 }, { tipo: "selo", t: 8 }, { tipo: "transicao", t: 2 }];
  const p = abre(mundo(), {}, { selos: true, sug }); await p.roda("fazMontar()"); await p.clica("Seguir sem parar");
  assert.deepEqual(p.feito.slice(-4), ["legenda", "selo", "camera", "transicao"]);
  const q = abre(mundo(), {}, { selos: true, sug, desliga: ["mx_leg"] }); await q.roda("fazMontar()"); await q.clica("Seguir sem parar"); assert.deepEqual(q.feito.slice(-3), ["camera", "selo", "transicao"]);
});
test("etapas: música é uma etapa: dá pra desligar, e pausar no fim da etapa que está rodando", async () => {
  const p = abre(mundo(), {}, { desliga: ["mx_som"] }); await p.roda("fazMontar()"); await p.clica("Seguir sem parar"); assert.equal(p.st().fase, "fim"); assert.ok(!p.feito.includes("trilha"));
  const q = abre(mundo()); await q.roda("fazMontar()"); q.roda("fazTrilha = async () => { montarPend.pausar = true; }"); await q.clica("Seguir sem parar");
  assert.equal(q.st().fase, "pausa"); assert.equal(q.st().atual, "som"); await q.clica("Aprovar e seguir: B-roll"); assert.equal(q.st().fase, "escolha");
});
test("etapas: a pergunta mostra Dream Face e HeyGen juntos, e nos dois dá pra pintar com ou sem exportar", async () => {
  const p = abre(mundo()); await p.roda("fazMontar()"); await p.clica("Aprovar"); assert.equal(p.$("mx_principal").children.length, 0, "nenhuma opção fica escondida lá em cima"); assert.deepEqual(p.textos().slice(0, 2), ["Dream Face", "HeyGen"]);
  await p.clica("Dream Face"); assert.match(p.textos()[0], /Pintar e seguir/); assert.ok(p.textos().some((t) => /exportar/.test(t))); await p.clica("Pintar e seguir"); assert.ok(p.feito.includes("pinta") && !p.feito.includes("avatar")); assert.equal(p.st().atual, "broll");
  await p.refaz("avatar"); assert.deepEqual(p.textos().slice(0, 2), ["Dream Face", "HeyGen"], "refazer pergunta de novo");
  const q = abre(mundo(), {}, { semVideo: true }); await q.roda("fazMontar()"); await q.clica("Aprovar"); await q.clica("HeyGen"); await q.clica("Só pintar"); assert.ok(q.feito.includes("pinta") && !q.feito.includes("avatar"));
});
