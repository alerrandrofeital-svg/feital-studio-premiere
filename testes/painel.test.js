// rodar: node --test testes/     (não precisa do Premiere)
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { abrir, PAINEL } = require("./tela-falsa.js"), n = require(path.join(PAINEL, "nucleo.js"));
const fala = (txt, t0 = 0, passo = 0.4) => txt.split(" ").map((w, i) => ({ palavra: n.normalizar(w), bruto: w, t: +(t0 + i * passo).toFixed(3), f: +(t0 + i * passo + passo * 0.8).toFixed(3), v: 3 }));

test("o painel abre sem erro e todo botão usado existe no index.html", () => {
  const p = abrir(); assert.deepEqual(p.erros, []); assert.deepEqual(p.faltam, []);
  assert.ok(p.log.some((l) => /carregado/.test(l)));
});
test("cada arquivo de partes/ está no index.html", () => {
  const html = fs.readFileSync(path.join(PAINEL, "index.html"), "utf8");
  for (const f of fs.readdirSync(path.join(PAINEL, "partes"))) assert.ok(html.includes('src="partes/' + f + '"'), f + " não é carregado");
});
test("transcrição: [MÚSICA DE FUNDO] e risos saem, a fala fica", () => {
  const limpa = (s) => n.tiraNaoFala(fala(s)).map((x) => x.bruto).join(" ");
  assert.equal(limpa("Leva menos [MÚSICA DE FUNDO] de 15 minutos."), "Leva menos de 15 minutos.");
  assert.equal(limpa("♪ Olá (risos) gente"), "Olá gente");
});
test("blocos: criativos separados por espaço vazio não se misturam", () => {
  const b = n.blocosDeClipes([{ inicio: 0, fim: 10 }, { inicio: 10, fim: 20 }, { inicio: 60, fim: 80 }]);
  assert.equal(b.length, 2); assert.equal(b[1].ini, 60);
});
test("b-roll: nenhum trecho atravessa o vazio entre dois criativos", () => {
  const tr = n.trechosBroll([...fala("Seu joelho dói toda manhã quando você levanta."), ...fala("Esse chá simples muda tudo em poucos dias.", 60)], { min: 2, max: 4.5 });
  for (const t of tr) assert.ok(t.fim < 10 || t.ini >= 59.9, JSON.stringify(t));
});
test("avatar: fala de si e chamada entram, informação solta não", () => {
  const l = n.trechosAvatar(fala("Eu sou médico há trinta anos. O gengibre cresce debaixo da terra. Clique no botão abaixo agora."), { cobertura: 1 });
  const m = (re) => l.find((x) => re.test(x.texto));
  assert.ok(m(/médico/).marcado); assert.ok(m(/Clique/).marcado); assert.ok(!m(/gengibre/).marcado);
});
test("avatar: o % da IA é uma chance entre 0 e 1 pra cada frase", () => {
  const M = JSON.parse(fs.readFileSync(path.join(PAINEL, "avatar-modelo.json"), "utf8")), l = n.trechosAvatar(fala("Eu sou médico. Clique no botão."), {});
  const p = n.probAvatar(l, l.map(() => new Array(512).fill(0.01)), [{ ini: 0, fim: 10 }], M);
  assert.equal(p.length, l.length); for (const x of p) assert.ok(x > 0 && x < 1);
});
test("exportar: a variação emendada segue o nome do criativo de cima", () => {
  const p = abrir(), v = (a, k) => p.roda("variacaoDe(" + JSON.stringify(a) + "," + k + ")");
  assert.equal(v("C175_NOV_D_G4", 2), "C175_2_NOV_D_G4"); assert.equal(v("C107V2_DEZ_1_A_G4_H1", 2), "C107V2_DEZ_1_A_G4_H2");
});
test("legenda: .srt sai com tempo e texto", () => {
  const s = n.gerarSrt(n.prepararPalavras(fala("Seu joelho dói toda manhã"))); assert.match(s, /00:00:00,\d{3} --> /); assert.match(s, /joelho/i);
});
test("estilos de legenda são achados na pasta do painel", () => assert.ok(n.listarEstilos().length >= 4));
test("avatar: a IA marca as mais certas, respeita o limite e não deixa criativo sem nada", () => {
  const f = (ini, ia, bloco) => ({ ini, fim: ini + 2, ia, bloco, marcado: false });
  const l = [f(0, 0.9, 0), f(2, 0.3, 0), f(4, 0.8, 0), f(6, 0.6, 0), f(60, 0.2, 1), f(62, 0.4, 1)];
  assert.ok(n.marcarPelaIA(l, 0.5)); assert.deepEqual(l.map((x) => x.marcado), [true, false, true, false, false, true]);
  const ch = [f(0, 0.55, 0), f(2, 0.52, 0), { ...f(4, 0.43, 0), motivo: "chamada" }]; n.marcarPelaIA(ch, 0.4); assert.ok(ch[2].marcado, "chamada pra ação tem preferência");
  assert.equal(n.marcarPelaIA([{ ini: 0, fim: 1, bloco: 0 }]), false);
});
test("avatar reservado: V1 vazia conta como avatar; V1 com clipe não duplica", () => {
  const m = { duracao: 10, video: [{ tr: 1, ini: 4, fim: 10, midia: "b.mp4" }] };
  assert.equal(n.cenasDaTimeline(n.mapaComAvatar(m, [{ ini: 0, fim: 4 }]))[0].tipo, "avatar");
  const cheio = { duracao: 10, video: [{ tr: 0, ini: 0, fim: 10, midia: "a.mp4" }] }; assert.equal(n.mapaComAvatar(cheio, [{ ini: 0, fim: 4 }]), cheio);
});
test("Revisor: espaço do avatar não vira b-roll, mas a sobra fora dele continua tela preta", () => {
  const r = n.separaReserva([{ tipo: "buraco", tela: true, t: 80, dur: 15 }, { tipo: "selo", t: 1 }], [{ ini: 80, fim: 91.5 }]);
  assert.deepEqual(r.map((x) => [x.tipo, !!x.tela, x.t, x.dur]), [["buraco", false, 80, 11.5], ["buraco", true, 91.5, 3.5], ["selo", false, 1, undefined]]);
});
const fr = (ini, fim, texto, marcado, ia) => ({ ini, fim, texto, marcado, ia, bloco: 0, secao: "", pontos: 0, motivo: "" });
test("avatar: frases seguidas viram um trecho só, com os respiros, sem lasca nas pontas", () => {
  const s = n.segmentosAvatar([fr(0.18, 5, "a.", true), fr(5.9, 8, "b.", true), fr(9.2, 12, "c.", false), fr(12.4, 14.9, "d.", true)], { blocos: [{ ini: 0, fim: 15 }] });
  assert.deepEqual(s.map((x) => [x.ini, x.fim]), [[0, 8.6], [12.28, 15]]);
});
test("avatar: pausa no meio não quebra a frase", () => {
  const l = n.juntarPedacos([fr(0, 1, "Isso", true, 0.6), fr(1.9, 2.9, "não", false, 0.4), fr(3.6, 4.6, "é idade,", false, 0.2), fr(5, 7, "é um fungo.", false, 0.1)]);
  assert.deepEqual(l.map((x) => x.texto), ["Isso não é idade,", "é um fungo."]); assert.ok(Math.abs(l[0].ia - 0.4) < 1e-9);
});
test("avatar: borda que caiu em cima da fala vai pra dentro da pausa real", () => {
  const s = n.encaixarNoSilencio([{ ini: 5.37, fim: 10.83 }], [[5.1, 5.5], [10.24, 10.77]]); assert.deepEqual(s, [{ ini: 5.37, fim: 10.72 }]);
});
test("corte depois da pintura: o trecho do avatar acompanha a fala na sequência cortada", () => {
  const ped = [{ ini: 0, fim: 4, t0: 0, t: 0 }, { ini: 5, fim: 9, t0: 5, t: 4 }, { ini: 10, fim: 12, t0: 10, t: 8 }];
  assert.deepEqual(n.levarTrechos([{ ini: 3, fim: 8 }, { ini: 10.5, fim: 12 }], ped), [{ ini: 3, fim: 7 }, { ini: 8.5, fim: 10 }]);
});
test("Montar: existe a pausa do avatar e ela fica entre o corte e o b-roll", () => {
  const s = fs.readFileSync(path.join(PAINEL, "partes/montar.js"), "utf8"), i = (t) => { const k = s.indexOf(t); assert.ok(k > 0, t); return k; };
  assert.ok(i('etapa("Cortar pausas"') < i('etapa("Escolher os trechos do avatar"')); assert.ok(i('etapa("Escolher os trechos do avatar"') < i('etapa("Escolher b-rolls pela fala"'));
});
test("avatar: pintar e exportar tudo gera um .mp3 por trecho, guarda a transcrição e reserva o espaço", async (t) => {
  const os = require("os"), cp = require("child_process"), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "painel-")), wav = path.join(tmp, "voz.wav");
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  cp.execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=440:d=40", wav]);
  const p = abrir(), clipe = (ini, fim, rot) => ({ midia: wav, entrada: ini, saida: fim, inicio: ini, fim, nome: "voz", rot });
  let pintado = null, cl = [clipe(0, 10, 5), clipe(20, 30, 5)];   // dois criativos separados por um vazio
  const resp = (c) => {
    if (c.startsWith("mp_info")) return { nome: "S (cortada)", fps: 30, duracao: 30, projeto: path.join(tmp, "x.prproj") };
    if (c.startsWith("mp_clipes()")) return { clipes: cl, fonte: "A1" };
    if (c.startsWith("mp_pintarTrechos")) { pintado = c; cl = [clipe(0, 3, 6), clipe(3, 10, 5), clipe(20, 25, 5), clipe(25, 30, 6)]; return { trechos: 2, pedacos: 2, erros: [] }; }
    if (c.startsWith("mp_clipesDaCor")) return { fonte: "A1", todos: cl, clipes: cl.filter((x) => x.rot === 6) };
    return {};
  };
  p.ctx.__adobe_cep__.evalScript = (c, cb) => cb(JSON.stringify({ ok: true, ...resp(c) }));
  p.ctx.process = new Proxy(process, {}); p.ctx.saida = path.join(tmp, "out"); p.ctx.tmpT = path.join(tmp, "t");
  p.roda(`$("v_cor").value = "6"; $("v_primeiro").value = "C46"; $("v_pasta").value = saida; $("v_junto").checked = false; window.confirm = () => true;
    av = { info: { nome: "S (cortada)" }, lista: [{ ini: 0, fim: 2.9, texto: "a", bloco: 0, secao: "", marcado: true }, { ini: 3, fim: 9, texto: "b", bloco: 0, secao: "" }, { ini: 25.1, fim: 29.8, texto: "c", bloco: 1, secao: "", marcado: true }] };`);
  const antes = p.roda("arqTransc({ nome: 'S (cortada)' }, " + JSON.stringify(cl) + ")"); fs.writeFileSync(antes, '[{"v":3}]');
  // abrir a pasta no Explorer não interessa no teste
  const ex = cp.exec; cp.exec = () => {}; t.after(() => { cp.exec = ex; });
  await p.roda("fazAvatarTudo()");
  const depois = p.roda("arqTransc({ nome: 'S (cortada)' }, " + JSON.stringify(cl) + ")"); t.after(() => { for (const f of [antes, depois]) fs.rmSync(f, { force: true }); });
  assert.match(pintado, /, 6, 5\)$/); assert.ok(fs.existsSync(depois), "transcrição não foi reaproveitada");
  assert.deepEqual(fs.readdirSync(p.ctx.saida).filter((f) => /mp3$/.test(f)), ["C46_corpo_avatar_1.mp3", "C47_corpo_avatar_1.mp3"]);
  assert.equal(p.roda('avReserva("S (cortada)").length'), 2);
});
// fala real do C46: "Você não vai gastar cinco reais, mas precisa ser feito" / "vídeo de três minutos. Do contrário, não funciona."
const C46 = [[79.72, 80.04, "gastar"], [80.04, 80.28, "cinco"], [80.28, 80.76, "reais,"], [80.88, 81.08, "mas"], [81.6, 81.77, "precisa"], [81.82, 82.07, "ser"], [84.14, 84.36, "de"], [84.36, 84.47, "três"], [84.7, 85.48, "minutos."], [85.56, 85.7, "Do"], [85.82, 86.14, "contrário,"], [86.14, 86.52, "não"]]
  .map(([t, f, bruto]) => ({ t, f, bruto, palavra: n.normalizar(bruto), v: 3 }));
test("selo: dura só a fala dele e não come nenhuma palavra da legenda", () => {
  const r = n.revisarTimeline({ nome: "x", largura: 1080, altura: 1440, fps: 30, duracao: 90, video: [{ tr: 0, i: 0, ini: 0, fim: 90, midia: "a.mp4", nome: "a.mp4", fx: [], extra: false }], audio: [] }, C46, { tipos: { transicoes: false, ritmo: false, problemas: false, selos: true } });
  const selos = r.sug.filter((x) => x.tipo === "selo"); assert.equal(selos.length, 2);
  assert.ok(selos[0].t + selos[0].dur <= 80.88 && selos[0].dur > 0.7, "cinco reais: " + selos[0].dur); assert.ok(selos[1].t + selos[1].dur <= 85.56, "três minutos: " + selos[1].dur);
  const l = n.legendaSemSelos(C46, [[79, 90]], selos.map((s) => [s.t - 0.03, s.t + n.durSelo(s)]));
  assert.deepEqual(l.palavras.map((p) => p.bruto), ["gastar", "mas", "precisa", "ser", "de", "Do", "contrário,", "não"]);
  for (const p of l.palavras) assert.ok(l.limites.some(([a, b]) => p.t >= a - 0.05 && p.t < b), p.bruto + " ficou fora dos trechos da legenda");
});
test("selo: palavra rápida demais fica na legenda em vez de virar selo", () => {
  const w = [[0, 0.2, "tem"], [0.2, 0.4, "cem"], [0.42, 0.6, "coisas"]].map(([t, f, b]) => ({ t, f, bruto: b, palavra: b })); assert.equal(n.duracaoSelo(w, 1, 1), 0);
});
test("legenda e selo: o pedaço tem exatamente os quadros dele, nenhum do vizinho", async (t) => {
  const os = require("os"), cp = require("child_process"), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "painel-")), src = path.join(tmp, "s.mov"), out = path.join(tmp, "o.mov");
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const md = (f) => cp.execFileSync("ffmpeg", ["-v", "error", "-i", f, "-f", "framemd5", "-"]).toString().split("\n").filter((l) => l && l[0] !== "#").map((l) => l.split(",").pop().trim());
  for (const [taxa, fps] of [["30", 30], ["30000/1001", 30000 / 1001]]) {
    cp.execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=160x90:r=" + taxa + ":d=4", "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", src]);
    const todos = md(src);
    for (const [o, q] of [[0, 10], [1, 19], [20, 35], [41, 24], [100, 15]]) { await n.cortarQuadros(src, out, o / fps, q / fps, fps); assert.deepEqual(md(out), todos.slice(o, o + q), taxa + " " + o + "+" + q); }
  }
});
test("legenda: começo de frase na beirada da cena vai pra cena seguinte; fim de frase fica", () => {
  const w = (t, f, txt) => ({ t, f, txt }), cenas = [{ ini: 0, fim: 11.4, tipo: "avatar" }, { ini: 11.4, fim: 20, tipo: "broll" }];
  const r = n.palavrasNaCena([w(10.8, 11.1, "dia?"), w(11.3, 11.38, "A"), w(11.42, 11.6, "dor")], cenas); assert.deepEqual(r.map((p) => p.t), [10.8, 11.4, 11.42]);
  assert.equal(n.palavrasNaCena([w(11.25, 11.5, "dia."), w(11.6, 11.8, "A")], cenas)[0].t, 11.25);
});
