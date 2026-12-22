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
test("painel: tudo certo; o que falta da IA e do Qwen é aviso com botão, não erro", async () => {
  const T = pasta(), l = await n.verificaPainel({ cfg: painelBom(T), versao: "2.0.0", nova: NOVA, portatil: true, musicas: 40, qwen: { ligado: true, instalado: true, faltam: ["qwen3:8b"] }, transc: { placa: "RTX", gpu: false, turbo: true } });
  assert.deepEqual(l.filter((i) => i.estado !== "ok").map((i) => [i.estado, i.acao]), [["aviso", "instalar-ia"], ["aviso", "instalar-ia"], ["aviso", "instalar-transc"], ["aviso", "instalar-qwen"]]); assert.equal(n.piorEstado(l), "aviso"); assert.match(l.at(-1).texto, /40/); fs.rmSync(T, { recursive: true });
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
test("câmera no rosto: acha a IA do editor ou a do pacote; sem o MediaPipe não vale", () => {
  const T = pasta(), py = path.join(T, "py", "python.exe"), ind = path.join(T, "indice"), c = { estilos: path.join(T, "estilos"), python: py, indice: ind };
  fs.mkdirSync(path.dirname(py)); fs.mkdirSync(ind); fs.writeFileSync(py, "x"); fs.writeFileSync(path.join(ind, "rosto.py"), "x"); assert.equal(n.iaDoRosto(c), null, "pacote IA 1.0.0");
  fs.mkdirSync(path.join(T, "py", "Lib", "site-packages", "mediapipe"), { recursive: true }); assert.equal(n.iaDoRosto(c).py, py);
  const v = path.join(T, "estilos", ".venv", "Scripts"); fs.mkdirSync(v, { recursive: true }); fs.writeFileSync(path.join(v, "python.exe"), "x"); fs.writeFileSync(path.join(T, "estilos", "rosto.py"), "x"); assert.equal(n.iaDoRosto(c).py, path.join(v, "python.exe")); fs.rmSync(T, { recursive: true });
});
test("qwen: vê o que falta, baixa com progresso e reclama de erro ou queda no meio", async () => {
  let modo = "bom"; const pedidos = [];
  const s = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => {
    if (q.url === "/api/tags") return r.end(JSON.stringify({ models: [{ name: "qwen3:8b" }, { name: "outro:1b" }] }));
    pedidos.push(JSON.parse(b).model); r.write('{"status":"pulling","digest":"a","total":100,"completed":40}\n{"status":"pulling","digest":"b","to'); r.write('tal":100}\n');
    r.end(modo === "bom" ? '{"digest":"a","total":100,"completed":100}\n{"digest":"b","total":100,"completed":100}\n{"status":"success"}' : modo === "erro" ? '{"error":"sem espaço"}\n' : ""); }); });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); const url = "http://127.0.0.1:" + s.address().port, p = [];
  assert.deepEqual((await n.estadoQwen({ url })).faltam, ["qwen3-vl:8b"]);
  await n.baixaModelo("qwen3-vl:8b", (f, t) => p.push(f / t), { url }); assert.equal(p.at(-1), 1); assert.deepEqual(pedidos, ["qwen3-vl:8b"]);
  modo = "erro"; await assert.rejects(n.baixaModelo("x", null, { url }), /sem espaço/); modo = "cai"; await assert.rejects(n.baixaModelo("x", null, { url }), /parou no meio/);
  s.closeAllConnections(); await new Promise((ok) => s.close(ok)); const e = await n.estadoQwen({ url, exe: "" }); assert.deepEqual([e.ligado, e.instalado, e.faltam.length], [false, false, 2]);
});
test("release: o painel e o pacote de IA não se confundem", () => {
  const r = { tag_name: "v1.6.0", assets: [{ name: "Setup.Feital.Studio.IA.1.1.0.exe" }, { name: "Setup.Feital.Studio.1.6.0.exe" }] };
  assert.equal(n.leRelease(r).exe.nome, "Setup.Feital.Studio.1.6.0.exe"); assert.equal(n.leRelease(r, n.EXE_IA).exe.nome, "Setup.Feital.Studio.IA.1.1.0.exe");
});
test("tela: IA e Qwen ganham um botão cada, além do de atualizar", () => {
  const p = abrir(), i = (estado, acao) => ({ app: "painel", nome: "n", texto: "t", estado, acao });
  assert.equal(p.roda("ver={itens:" + JSON.stringify([i("aviso", "atualizar-painel"), i("aviso", "instalar-ia"), i("aviso", "instalar-ia"), i("aviso", "instalar-qwen")]) + "};desenhaVer('x');$('ver_res').children.filter(e=>e.tagName==='BUTTON').length"), 3);
});
test("transcrição: acha o turbo inteiro nos dois lugares; sem NVIDIA só pede o modo Precisa; arquivo trocado é recusado", async () => {
  const T = pasta(), raiz = path.join(T, "cuda"), small = path.join(T, "m", "ggml-small.bin"); fs.mkdirSync(raiz); fs.mkdirSync(path.dirname(small));
  assert.deepEqual(await n.estadoTransc({ modelo: small, raiz, placa: "" }), { placa: "", gpu: false, turbo: false });
  const t = path.join(raiz, n.MODELO_TURBO.nome); fs.writeFileSync(t, "cortado"); assert.equal(n.acheTurbo(small, raiz), ""); fs.truncateSync(t, n.MODELO_TURBO.tamanho); assert.equal(n.acheTurbo(small, raiz), t); fs.unlinkSync(t);
  const c = painelBom(T), v = async (transc) => de(await n.verificaPainel({ cfg: c, versao: "2.0.0", nova: NOVA, transc }), "Transcrição rápida e Precisa");
  assert.match((await v({ placa: "", gpu: false, turbo: true })).texto, /processador/); assert.equal((await v({ placa: "", gpu: false, turbo: true })).estado, "ok"); assert.doesNotMatch((await v({ placa: "", gpu: false, turbo: false })).texto, /placa/);
  const f = path.join(T, "x.zip"); fs.writeFileSync(f, "outro"); await assert.rejects(n.confereArquivo(f, { nome: "x", sha: "0" }), /não confere/); assert.equal(fs.existsSync(f), false); fs.rmSync(T, { recursive: true });
});
