// 🩺 Verificar os 3 apps: cada falha vira o aviso certo, com o conserto certo
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), os = require("os"), http = require("http");
const { abrir } = require("./tela-falsa.js"), n = require("../MeuPainel/nucleo.js");
const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), "verif-")), de = (l, nome) => l.find((i) => i.nome === nome);
const grande = (p, b) => { const f = fs.openSync(p, "w"); fs.ftruncateSync(f, b); fs.closeSync(f); };
const NOVA = { versao: "2.0.0", exe: { nome: "x.exe" } };
function painelBom(T) {
  fs.mkdirSync(path.join(T, "sfx")); fs.writeFileSync(path.join(T, "sfx", "a.wav"), "x"); fs.writeFileSync(path.join(T, "hf.mjs"), "x"); grande(path.join(T, "m.bin"), 60e6);
  return { ffmpeg: "ffmpeg", whisper: process.execPath, node: process.execPath, modelo: path.join(T, "m.bin"), hyperframes: path.join(T, "hf.mjs"), pastaSfx: path.join(T, "sfx"), python: "", indice: "" };
}
test("painel: tudo certo; a IA que falta é opcional, não erro", async () => {
  const T = pasta(), l = await n.verificaPainel({ cfg: painelBom(T), versao: "2.0.0", nova: NOVA, portatil: true });
  assert.deepEqual(l.filter((i) => i.estado !== "ok").map((i) => [i.nome, i.estado]), [["Busca de b-roll por IA", "opcional"]]); assert.equal(n.piorEstado(l), "ok"); fs.rmSync(T, { recursive: true });
});
test("painel: programa sumido, modelo cortado e sons vazios viram erro com conserto; versão velha pede atualizar", async () => {
  const T = pasta(), c = painelBom(T); grande(c.modelo, 1000); fs.rmSync(path.join(T, "sfx", "a.wav")); c.ffmpeg = path.join(T, "ffmpeg.exe"); fs.rmSync(c.hyperframes);
  const l = await n.verificaPainel({ cfg: c, versao: "1.9.0", nova: NOVA, portatil: true });
  for (const k of ["Vídeo e áudio (FFmpeg)", "Transcrição (whisper)", "Sons padrão", "Legendas animadas"]) { assert.equal(de(l, k).estado, "erro", k); assert.equal(de(l, k).acao, "reinstalar-painel"); }
  assert.equal(de(l, "Versão").acao, "atualizar-painel"); assert.equal(n.piorEstado(l), "erro");
  const dev = await n.verificaPainel({ cfg: c, versao: "1.9.0", nova: null });
  assert.equal(de(dev, "Sons padrão").acao, undefined, "rodando do código, reinstalar não é o conserto"); assert.equal(de(dev, "Versão").estado, "aviso"); assert.match(de(dev, "Versão").texto, /internet/); fs.rmSync(T, { recursive: true });
});
test("pop: arquivos faltando nem tenta ligar; contrato quebrado vira erro", async () => {
  const T = pasta(); let ligou = 0; const ligar = async () => { ligou++; return { versao: "1.1.0" }; };
  assert.match((await n.verificaPop({ dir: T, ligar, portatil: true }))[0].texto, /server\.mjs/); assert.equal(ligou, 0);
  fs.writeFileSync(path.join(T, "server.mjs"), "x"); for (const d of ["comum", "modelos", "public"]) fs.mkdirSync(path.join(T, d));
  assert.equal(n.piorEstado(await n.verificaPop({ dir: T, ligar })), "ok");
  const e = await n.verificaPop({ dir: T, ligar: async () => { throw new Error("não combina"); }, portatil: true }); assert.equal(e[1].estado, "erro"); assert.equal(e[1].acao, "reinstalar-painel"); fs.rmSync(T, { recursive: true });
});
test("voz: não instalado, quebrado, velho e fechado, aberto e atualizando", async () => {
  const T = pasta(), nada = await n.verificaVoz({ dir: path.join(T, "nao"), nova: NOVA }); assert.deepEqual([nada[0].estado, nada[0].acao], ["opcional", "instalar-voz"]);
  fs.writeFileSync(path.join(T, "versao.txt"), "\uFEFF1.0.6\n"); let l = await n.verificaVoz({ dir: T, nova: NOVA, porta: 1 }); assert.equal(l[0].acao, "instalar-voz"); assert.match(l[0].texto, /server\.mjs/);
  fs.mkdirSync(path.join(T, "public")); fs.mkdirSync(path.join(T, "node")); for (const f of ["server.mjs", "public/app.js", "abrir.vbs"]) fs.writeFileSync(path.join(T, f), "x");
  l = await n.verificaVoz({ dir: T, nova: NOVA, porta: 1 }); assert.equal(de(l, "Versão").acao, "atualizar-voz"); assert.equal(de(l, "Aberto agora").estado, "opcional"); assert.equal(de(l, "Texto para a legenda").estado, "aviso");
  fs.writeFileSync(path.join(T, "server.mjs"), "grava .roteiro.json"); let metodo = "";
  const s = http.createServer((q, r) => { metodo = q.method; r.end(JSON.stringify({ versao: "1.0.6", pronta: "2.0.0" })); }); await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); const porta = s.address().port;
  l = await n.verificaVoz({ dir: T, nova: { ...NOVA, versao: "1.0.6" }, porta }); assert.equal(de(l, "Versão").estado, "ok"); assert.match(de(l, "Aberto agora").texto, /reinicia sozinho/); assert.equal(de(l, "Texto para a legenda").estado, "ok");
  assert.equal((await n.atualizaVozAberto(porta)).pronta, "2.0.0"); assert.equal(metodo, "POST"); s.close(); fs.rmSync(T, { recursive: true });
});
test("release do Voz: acha o instalador dele", () => assert.equal(n.leRelease({ tag_name: "v1.0.6", assets: [{ name: "atualizacao.zip" }, { name: "Feital-Voz-Instalador.exe" }] }, n.EXE_VOZ).exe.nome, "Feital-Voz-Instalador.exe"));
test("tela: um botão por app, e o do Pop não repete o do painel", () => {
  const p = abrir(); assert.deepEqual(p.erros, []);
  const b = (itens) => p.roda("ver={itens:" + JSON.stringify(itens) + "};desenhaVer('x');$('ver_res').children.filter(e=>e.tagName==='BUTTON').map(e=>e.textContent).join('|')");
  const i = (app, estado, acao) => ({ app, nome: "n", texto: "t", estado, acao });
  assert.equal(b([i("painel", "aviso", "atualizar-painel"), i("painel", "erro", "reinstalar-painel"), i("pop", "erro", "reinstalar-painel"), i("voz", "aviso", "atualizar-voz")]), "🧰 Reinstalar o painel e o Pop|⬇️ Atualizar o Feital Voz");
  assert.equal(b([i("painel", "ok"), i("pop", "erro", "reinstalar-painel"), i("voz", "opcional", "instalar-voz")]), "🧰 Reinstalar o painel e o Pop|⬇️ Instalar o Feital Voz");
});
