const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), os = require("os");
const n = require("../MeuPainel/nucleo.js");
test("acha o texto do Feital Voz: escolhidos (manifesto) e projeto fora da pasta padrão", () => {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "rotvoz-")), home = path.join(T, "home"), app = path.join(T, "appdata");
  // instalado: projetos numa pasta escolhida nas configurações
  const base = path.join(T, "Meus projetos"), dados = path.join(base, "_dados do app");
  fs.mkdirSync(path.join(app, "Feital Voz"), { recursive: true });
  fs.writeFileSync(path.join(app, "Feital Voz", "config.json"), JSON.stringify({ pasta: base }));
  // projeto 1: dentro da pasta escolhida, com um áudio normal e uma exportação antiga (só manifesto)
  const p1 = path.join(base, "C25_C29"), esc = path.join(p1, "audios", "escolhidos");
  fs.mkdirSync(esc, { recursive: true });
  fs.writeFileSync(path.join(p1, "audios", "03 - C27 - H1 - Voz - v1.roteiro.json"), JSON.stringify({ texto: "oi" }));
  fs.writeFileSync(path.join(esc, "manifesto.json"), JSON.stringify({ segmentos: [{ audio: "01 - C27 - H1.mp3", textoFalado: "tem quatorze dias", textoOriginal: "tem 14 dias" }] }));
  // projeto 2: a pasta dele ficou em outro disco (só os dados do app sabem onde)
  const p2 = path.join(T, "outro disco", "Bloco X");
  fs.mkdirSync(path.join(p2, "audios"), { recursive: true });
  fs.writeFileSync(path.join(p2, "audios", "Corpo - v2.roteiro.json"), JSON.stringify({ texto: "corpo" }));
  fs.mkdirSync(path.join(dados, "projetos", "bloco-x"), { recursive: true });
  fs.writeFileSync(path.join(dados, "projetos", "bloco-x", "projeto.json"), JSON.stringify({ nome: "Bloco X", pasta: p2 }));
  const idx = n.indiceRoteiros(n.pastasFeitalVoz({ home, appdata: app }));
  assert.ok(typeof idx[n.baseRoteiro("03 - C27 - H1 - Voz - v1.mp3.mp4")] === "string", "áudio normal (vídeo do avatar com o mesmo nome)");
  assert.deepEqual(idx[n.baseRoteiro("01 - C27 - H1.mp3")], { app: "Feital Voz", texto: "tem quatorze dias", original: "tem 14 dias" }, "escolhido antigo pelo manifesto");
  assert.ok(idx[n.baseRoteiro("Corpo - v2-nivelado-14LUFS.wav")], "projeto fora da pasta padrão, voz nivelada");
  fs.rmSync(T, { recursive: true, force: true });
});
test("texto avulso: lê o .txt do Feital Voz e acha o pedaço de cada áudio (hook + corpo juntos também)", () => {
  const txt = "Roteiro 1\n\n=============== PRONTO PRA VOZ ===============\n\n[C27 · H1]\nVocê tem quatorze dias pra testar.\n\n[C27 · Corpo]\nO chá de cravo desincha a próstata.\nE destrava a circulação.\n\n\n=============== ROTEIRO ORIGINAL ===============\n\nnão conta";
  const b = n.blocosDoTexto(txt);
  assert.deepEqual(b.map((x) => x.rotulo), ["C27 · H1", "C27 · Corpo"]);
  const fala = (s) => s.split(" ").map((x, i) => ({ palavra: x, bruto: x, t: i * 0.4, f: i * 0.4 + 0.35 }));
  assert.equal(n.melhorTrecho(fala("o cha de cravo desincha a prostata e distrava a circulacao"), b, n.alinhaRoteiro).rotulo, "C27 · Corpo");
  assert.equal(n.melhorTrecho(fala("voce tem quatorze dias pra testar o cha de cravo desincha a prostata e destrava a circulacao"), b, n.alinhaRoteiro).rotulo, "C27 · H1 + C27 · Corpo");
  const j = n.blocosDoTexto(JSON.stringify({ blocos: [{ rotulo: "H1", texto: "tem quatorze dias", original: "tem 14 dias" }] }));
  assert.deepEqual(j, [{ rotulo: "H1", texto: "tem quatorze dias", original: "tem 14 dias" }]);
});
