// partes/sons.js — SFX: biblioteca, nível da voz, SFX pela fala e nos marcadores
// ---------- 🎚️ biblioteca e nível dos SFX ----------
const MRHORSE = path.join(require("os").homedir(), "AppData", "Local", "MisterHorse", "ProductManager", "Products").replace(/\\/g, "/");
(function () { let o = {}; try { o = JSON.parse(localStorage.getItem("meupainel_som") || "{}"); } catch (e) {}
  $("s_pastas").value = o.pastas != null ? o.pastas : (fs.existsSync(MRHORSE) ? MRHORSE.replace(/\//g, "\\") : "");
  if (o.bib != null) $("s_bib").checked = o.bib; if (o.nivel != null) $("s_nivel").checked = o.nivel; if (o.alvo) $("s_alvo").value = o.alvo; if (o.voz) $("n_alvo").value = o.voz; })();
const pastasBib = () => $("s_pastas").value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
const infoBib = () => { try { const l = nucleo.bibliotecaSfx(pastasBib()); $("s_info").textContent = l.length + " som(ns) na biblioteca"; } catch (e) {} };
for (const k of ["s_pastas", "s_bib", "s_nivel", "s_alvo", "n_alvo"]) $(k).addEventListener("change", () => { infoBib(); try { localStorage.setItem("meupainel_som", JSON.stringify({ pastas: $("s_pastas").value, bib: $("s_bib").checked, nivel: $("s_nivel").checked, alvo: $("s_alvo").value, voz: $("n_alvo").value })); } catch (e) {} });
infoBib();
// troca o som padrão por um da biblioteca (mesma categoria) e nivela; devolve o arquivo final
// 🔊 seu Banco de ÁUDIO vem primeiro (pop, ding, click, woosh, impacto, câmera, dinheiro); os sons gerados por código só se faltar
const memBanco = {};
function somBanco(cat) {
  let l = (fs.existsSync(BANCO_SFX) ? nucleo.kitSfx([BANCO_SFX])[cat] : null) || [];
  l = l.filter((a) => a[0] !== "↺");
  if (cat === "ding" && l.some((a) => /ding/i.test(path.basename(a)))) l = l.filter((a) => /ding/i.test(path.basename(a)));   // ding de verdade antes do beep
  if (!l.length) return null;
  const rec = memBanco[cat] || (memBanco[cat] = []), livres = l.filter((a) => !rec.includes(a)), pool = livres.length ? livres : l;
  const a = pool[Math.floor(Math.random() * pool.length)]; rec.push(a); while (rec.length > Math.max(0, l.length - 1)) rec.shift();
  return a;
}
async function prepSom(arq, c) {
  let a = arq;
  const cat = nucleo.categoriaDoSom(a), b = cat && path.dirname(a) === path.normalize(c.pastaSfx || "") ? somBanco(cat) : null;   // só troca os sons padrão
  if (b) a = b;
  else if ($("s_bib").checked) { if (cat) { const x = nucleo.sfxDaBiblioteca(cat, nucleo.bibliotecaSfx(pastasBib())); if (x) a = x; } }
  if ($("s_nivel").checked) { try { a = await nucleo.sfxNivelado(a, c, parseFloat($("s_alvo").value) || -16); } catch (e) {} }
  return a;
}
async function prepLista(lista, c) { for (const x of lista) x.arquivo = await prepSom(x.arquivo, c); return lista; }

// ---------- 🎚️ nivelar a voz (ganho fixo) ----------
const fazNivelarVoz = async () => {
  const c = cfg(), alvo = parseFloat($("n_alvo").value) || -14;
  const info = await jsxJson("mp_info()"), { clipes } = await jsxJson("mp_clipes()");
  const chaveAntes = arqTransc(info, clipes);
  const AUD = /\.(mp3|wav|m4a|aac|flac|ogg|aif|aiff|wma)$/i;
  const raiz = info.projeto ? path.join(path.dirname(info.projeto), "MeuPainel-audio-nivelado") : path.join(require("os").homedir(), "Documents", "MeuPainel-audio-nivelado");
  const midias = [...new Set(clipes.map((x) => x.midia).filter((m) => m && fs.existsSync(m)))];
  let trocou = false;
  for (const m of midias) {
    const { I } = await nucleo.medirLoudness(m, c);
    if (!isFinite(I)) { log("  " + path.basename(m) + ": não consegui medir o volume", "aviso"); continue; }
    const ganho = alvo - I;
    if (Math.abs(ganho) < 0.5) { log("  " + path.basename(m) + ": já está em " + I.toFixed(1) + " LUFS", "ok"); continue; }
    if (AUD.test(m)) {
      // áudio (MiniMax, ElevenLabs...): cópia com ganho fixo e troca a mídia no projeto; os cortes continuam iguais
      const novo = path.join(raiz, path.parse(m).name.replace(/-nivelado-\d+LUFS$/, "") + "-nivelado-" + Math.abs(alvo) + "LUFS.wav");
      await nucleo.nivelarPara(m, novo, alvo, c);
      // o roteiro do Feital Voz vai junto com a cópia nivelada (a legenda e o b-roll continuam lendo o texto dele)
      try { const rot = roteiroDoArquivo(m), dest = novo.replace(/\.wav$/i, ".roteiro.json"); if (rot && rot !== dest) { if (typeof rot === "string") fs.copyFileSync(rot, dest); else fs.writeFileSync(dest, JSON.stringify(rot)); } } catch (e) {}
      const r = await jsxJson("mp_trocarMidia(" + str(m) + ", " + str(novo) + ")");
      log("  " + path.basename(m) + ": " + I.toFixed(1) + " → " + alvo + " LUFS (" + (ganho > 0 ? "+" : "") + ganho.toFixed(1) + " dB, ganho fixo; " + r.trocados + " item(ns) do projeto trocados)", "ok");
      if (r.trocados) trocou = true;
    } else {
      // vídeo com áudio: ganho fixo no Nível dos clipes da A1 (o Premiere deixa no máximo +6 dB)
      const db = Math.max(-30, Math.min(6, ganho));
      const r = await jsxJson("mp_nivelClipes(0, " + db.toFixed(2) + ")");
      log("  " + path.basename(m) + ": " + I.toFixed(1) + " LUFS → Nível fixo " + (db > 0 ? "+" : "") + db.toFixed(1) + " dB em " + r.clipes + " clipe(s) da A1", "ok");
      if (ganho > 6.05) log("  Faltam +" + (ganho - 6).toFixed(1) + " dB (o Nível vai até +6). Selecione os clipes da A1 → G (Ganho de áudio) → Ajustar ganho em +" + (ganho - 6).toFixed(1) + " dB.", "aviso");
    }
  }
  // a transcrição guardada continua valendo pros clipes novos (mesmo áudio, só mais alto)
  if (trocou) try {
    const depois = arqTransc(await jsxJson("mp_info()"), (await jsxJson("mp_clipes()")).clipes);
    for (const ext of [".json", ".wav", ".secoes.json"]) { const de = chaveAntes.replace(/\.json$/, ext), para = depois.replace(/\.json$/, ext); if (de !== para && fs.existsSync(de) && !fs.existsSync(para)) fs.copyFileSync(de, para); }
  } catch (e) {}
};
$("bNivelarVoz").addEventListener("click", () => tarefa("Nivelar a voz", fazNivelarVoz));

// ---------- 1. SFX pela fala ----------
const fazSfxFala = async () => {
  const c = cfg(); conferir(c, true);
  const regras = nucleo.lerRegras(c.pastaSfx);
  log(`${regras.length} regras lidas do regras.txt`);
  const faltando = regras.filter((r) => !fs.existsSync(r.arquivo)); if (faltando.length) log("Arquivos das regras que não existem: " + faltando.map((r) => path.basename(r.arquivo)).join(", "), "aviso");
  const { info, palavras } = await falaDaSequencia(c); log(`Sequência: ${info.nome} (${palavras.length} palavras)`);
  const { final, descartados } = nucleo.casarRegras(palavras, regras.filter((r) => fs.existsSync(r.arquivo)), c.intervalo);
  log(`${final.length} SFX pra inserir (${descartados} descartados pelo intervalo mínimo)`);
  if (!final.length) { log("Nenhuma palavra da fala bateu com o regras.txt da pasta dos SFX. Abra o regras.txt e acrescente palavras desse roteiro.", "aviso"); return; }
  const sons = await prepLista(final.map((f) => ({ arquivo: f.arquivo, t: f.t })), c);
  const r = await jsxJson(`mp_inserir(${str(JSON.stringify(sons))}, ${c.trilha}, "SFX", true)`);
  log(`Pronto: ${r.inseridos} inseridos na A${c.trilha + 1}${r.movidos ? ` (${r.movidos} foram pra outra trilha porque a A${c.trilha + 1} estava ocupada ali)` : ""}${r.pulados ? `, ${r.pulados} pulado(s) sem lugar livre` : ""}`, "ok");
  for (const e of r.erros || []) log("  " + e, "aviso");
};
$("bFala").addEventListener("click", () => tarefa("SFX automático pela fala", fazSfxFala));

// ---------- 2. SFX nos marcadores ----------
$("bMarcadores").addEventListener("click", () => tarefa("SFX nos marcadores", async () => {
  const c = cfg(); conferir(c, false);
  const { marcadores } = await jsxJson("mp_marcadores()");
  if (!marcadores.length) { log("A sequência não tem marcadores (aperte M na linha do tempo).", "aviso"); return; }
  const lista = marcadores.map((m) => { const s = nucleo.somDoMarcador(m.nome, c.pastaSfx); log(`  ${m.t.toFixed(2)} s "${m.nome || "(sem nome)"}" → ${path.basename(s.arquivo)}${s.sorteado ? " (sorteado)" : ""}`); return { arquivo: s.arquivo, t: m.t }; });
  await prepLista(lista, c);
  const r = await jsxJson(`mp_inserir(${str(JSON.stringify(lista))}, ${c.trilha}, "SFX", true)`);
  log(`Pronto: ${r.inseridos} inseridos na A${c.trilha + 1}`, "ok");
  for (const e of r.erros || []) log("  " + e, "aviso");
}));

// ---------- 3. Importar legenda ----------
$("bLegenda").addEventListener("click", () => tarefa("Importar legenda .srt", async () => {
  const r = window.cep.fs.showOpenDialog(false, false, "Escolha a legenda", null, ["srt"]);
  const arq = r && r.data && r.data[0]; if (!arq) { log("Nenhum arquivo escolhido."); return; }
  await jsxJson(`mp_legenda(${str(arq)})`);
  log("Trilha de legenda criada a partir de " + path.basename(arq), "ok");
}));

// ---------- teste de conexão ----------
$("bTeste").addEventListener("click", () => tarefa("Testar conexão", async () => {
  const c = cfg();
  log("Node: " + (nucleo ? "ok" : "não"), nucleo ? "ok" : "erro");
  try { await nucleo.rodar(c.ffmpeg, ["-version"]); log("FFmpeg: ok", "ok"); } catch (e) { log("FFmpeg: " + e.message, "erro"); }
  log("whisper-cli: " + (fs.existsSync(c.whisper) ? "ok" : "não encontrado"), fs.existsSync(c.whisper) ? "ok" : "erro");
  log("modelo: " + (fs.existsSync(c.modelo) ? "ok" : "não encontrado"), fs.existsSync(c.modelo) ? "ok" : "erro");
  try { const i = await jsxJson("mp_info()"); log(`Premiere ${i.versao}: sequência "${i.nome}" (${i.video} trilhas de vídeo, ${i.audio} de áudio)`, "ok"); } catch (e) { log("Premiere: " + e.message, "aviso"); }
}));
