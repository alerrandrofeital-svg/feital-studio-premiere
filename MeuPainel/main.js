// MeuPainel — interface (roda no CEP com Node ligado: --enable-nodejs + --mixed-context)
(function () {
  const $ = (id) => document.getElementById(id);
  const logEl = $("log");
  const log = (msg, tipo = "") => { const d = document.createElement("div"); d.className = tipo; d.textContent = msg; logEl.appendChild(d); logEl.scrollTop = logEl.scrollHeight; return d; };

  // ---------- Node + caminho da extensão ----------
  let fs, path, nucleo, DIR = "";
  try {
    fs = require("fs"); path = require("path");
    let dir = decodeURI(window.__adobe_cep__.getSystemPath("extension")).replace(/^file:\/{2,3}/, "");
    if (/^\/[A-Za-z]:/.test(dir)) dir = dir.slice(1);
    DIR = dir; nucleo = require(path.join(dir, "nucleo.js"));
  } catch (e) { log("Node não está disponível no painel: " + e.message, "erro"); }

  const jsx = (codigo) => new Promise((ok) => window.__adobe_cep__.evalScript(codigo, ok));
  const jsxJson = async (codigo) => {
    const r = await jsx(codigo);
    let j; try { j = JSON.parse(r); } catch (e) { throw new Error("Resposta estranha do Premiere: " + r); }
    if (!j.ok) throw new Error(j.erro);
    return j;
  };
  const str = (s) => JSON.stringify(String(s));

  // ---------- configurações ----------
  const PADRAO = {
    ffmpeg: "ffmpeg",
    whisper: "C:\\Users\\conde\\whisper.cpp\\whisper-cli.exe",
    modelo: "C:\\Users\\conde\\whisper.cpp\\models\\ggml-small.bin",
    idioma: "pt", intervalo: "0.8", trilha: "2", pastaSfx: "C:/Users/conde/Documents/Editor de Video/projetos/ferramentas/premiere/sfx-padrao",
    correcoes: "C:/Users/conde/Documents/Editor de Video/projetos/ferramentas/premiere/correcoes.txt",
    hyperframes: "C:/Users/conde/.claude/skills/hyperframes/scripts/plugin-cli.mjs",
    node: "C:/Program Files/nodejs/node.exe",
    python: "C:/Users/conde/Documents/Editor de Video/projetos/ferramentas/indice-assets/.venv/Scripts/python.exe",
    indice: "C:/Users/conde/Documents/Editor de Video/projetos/ferramentas/indice-assets",
    ideias: "C:/Users/conde/Documents/Editor de Video/projetos/ferramentas/premiere/ideias-broll.txt",
    estilos: "C:/Users/conde/Documents/Editor de Video/projetos/ferramentas/estilos",
  };
  // Versão instalada pelo Setup (outro PC): os programas e os dados vêm dentro da pasta do painel.
  const BIN = DIR ? path.join(DIR, "bin") : "";
  const PORTATIL = !!(BIN && fs.existsSync(path.join(BIN, "ffmpeg.exe")));
  if (PORTATIL) {
    const D = (...p) => path.join(DIR, ...p);
    Object.assign(PADRAO, {
      ffmpeg: D("bin", "ffmpeg.exe"), whisper: D("bin", "whisper", "whisper-cli.exe"), modelo: D("bin", "whisper", "ggml-small.bin"),
      pastaSfx: D("dados", "sfx-padrao"), correcoes: D("dados", "correcoes.txt"), ideias: D("dados", "ideias-broll.txt"),
      hyperframes: D("bin", "hf", "node_modules", "hyperframes", "bin", "hyperframes.mjs"), node: D("bin", "node.exe"),
      python: "", indice: "",
    });
    // ffmpeg/ffprobe chamados pelo nome (e pelo HyperFrames) acham a cópia do painel
    process.env.PATH = BIN + path.delimiter + path.join(BIN, "whisper") + path.delimiter + (process.env.PATH || "");
    process.env.HYPERFRAMES_FFMPEG_PATH = PADRAO.ffmpeg;
    process.env.HYPERFRAMES_FFPROBE_PATH = path.join(BIN, "ffprobe.exe");
    process.env.HYPERFRAMES_NO_TELEMETRY = "1"; // não manda dados de uso do HyperFrames
    // Busca por IA (pacote opcional "Feital Studio IA"): Python em bin/py, scripts em bin/indice.
    // Índice, miniaturas, aprendizado e modelos ficam na pasta do usuário, longe da pasta do painel (sobrevivem a reinstalar).
    const DADOS_IA = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "indice");
    process.env.INDICE_DADOS = path.join(DADOS_IA, "dados");
    process.env.INDICE_CONFIG = path.join(DADOS_IA, "config.json");
    process.env.HF_HOME = path.join(DADOS_IA, "modelos");
    process.env.HF_HUB_DISABLE_TELEMETRY = "1";
    if (fs.existsSync(D("bin", "py", "python.exe"))) Object.assign(PADRAO, { python: D("bin", "py", "python.exe"), indice: D("bin", "indice") });
  }
  const IA_AUSENTE = "A busca por IA precisa do pacote opcional \"Feital Studio IA\". Instale o Setup Feital Studio IA e reabra o painel.";
  // onde fica a lista de pastas que o índice varre (instalação: pasta do usuário; no PC do editor: config.json do índice)
  const arqConfigIndice = (c) => process.env.INDICE_CONFIG || path.join(c.indice, "config.json");
  const CAMPOS = Object.keys(PADRAO);
  const cfg = () => { const c = {}; for (const k of CAMPOS) c[k] = $("c_" + k).value.trim(); c.intervalo = parseFloat(c.intervalo) || 0.8; c.trilha = parseInt(c.trilha, 10) || 0; return c; };
  function carregar() { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel") || "{}"); } catch (e) {} for (const k of CAMPOS) $("c_" + k).value = s[k] != null && s[k] !== "" ? s[k] : PADRAO[k]; }
  function salvar() { const s = {}; for (const k of CAMPOS) s[k] = $("c_" + k).value; try { localStorage.setItem("meupainel", JSON.stringify(s)); } catch (e) {} }
  carregar();
  for (const k of CAMPOS) $("c_" + k).addEventListener("change", salvar);
  // 📁 pastas que o índice varre (config.json do índice). Áudio só aparece na instalação (no PC do editor ele varre os discos à parte).
  function lerCfgIndice() { const c = cfg(); try { return JSON.parse(fs.readFileSync(arqConfigIndice(c), "utf8")); } catch (e) { return {}; } }
  function gravarCfgIndice(ci) { const arq = arqConfigIndice(cfg()); fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq, JSON.stringify(ci, null, 2), "utf8"); }
  function desenhaPastas() {
    const c = cfg(), ci = lerCfgIndice(), msg = $("pastasMsg");
    const semIA = !c.python || !c.indice;
    $("addPastaVid").disabled = $("addPastaAud").disabled = semIA;
    msg.textContent = semIA ? IA_AUSENTE : "";
    $("blocoPastasAud").style.display = PORTATIL || Array.isArray(ci.pastasAudio) ? "" : "none";
    if (document.activeElement !== $("pastasIgnorar")) $("pastasIgnorar").value = (ci.ignorar || ["referencias", "refs"]).join("\n");
    for (const [id, chave] of [["pastasVid", "pastas"], ["pastasAud", "pastasAudio"]]) {
      const box = $(id); box.innerHTML = ""; const lista = ci[chave] || [];
      if (!lista.length) { const v = document.createElement("div"); v.className = "vazio"; v.textContent = "Nenhuma pasta ainda."; box.appendChild(v); }
      lista.forEach((p, i) => {
        const d = document.createElement("div"); d.className = "pasta" + (fs.existsSync(p) ? "" : " falta"); d.title = fs.existsSync(p) ? p : "Pasta não encontrada: " + p;
        const s = document.createElement("span"); s.textContent = p; d.appendChild(s);
        const x = document.createElement("button"); x.className = "mini"; x.textContent = "✕"; x.title = "Tirar esta pasta da busca (os arquivos não são apagados)";
        x.addEventListener("click", () => { const n = lerCfgIndice(); n[chave] = (n[chave] || []).filter((_, k) => k !== i); gravarCfgIndice(n); desenhaPastas(); });
        d.appendChild(x); box.appendChild(d);
      });
    }
  }
  $("pastasIgnorar").addEventListener("change", () => { const n = lerCfgIndice(); n.ignorar = $("pastasIgnorar").value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean); gravarCfgIndice(n); log("Busca de b-roll vai ignorar: " + (n.ignorar.join(", ") || "nada") + ".", "ok"); });
  for (const [btn, chave, titulo] of [["addPastaVid", "pastas", "Pasta de vídeos e imagens"], ["addPastaAud", "pastasAudio", "Pasta de músicas e efeitos"]]) {
    $(btn).addEventListener("click", () => {
      const r = window.cep && window.cep.fs.showOpenDialog(false, true, titulo, null); const p = r && r.data && r.data[0];
      if (!p) return;
      const n = lerCfgIndice(); n[chave] = n[chave] || [];
      if (n[chave].some((x) => path.resolve(x).toLowerCase() === path.resolve(p).toLowerCase())) return;
      n[chave].push(path.resolve(p)); if (chave === "pastas" && n.processos == null) Object.assign(n, { processos: 4, lote: 400 });
      gravarCfgIndice(n); desenhaPastas(); log("Pasta adicionada: " + p + ". Clique em 🔄 atualizar índice na aba Vídeos.", "ok");
    });
  }
  setTimeout(() => { try { desenhaPastas(); } catch (e) {} }, 0);

  $("escolherPasta").addEventListener("click", () => {
    const r = window.cep && window.cep.fs.showOpenDialog(false, true, "Pasta dos SFX", $("c_pastaSfx").value || null);
    if (r && r.data && r.data[0]) { $("c_pastaSfx").value = r.data[0]; salvar(); }
  });

  function conferir(c, precisaWhisper) {
    if (!c.pastaSfx || !fs.existsSync(c.pastaSfx)) throw new Error("Escolha a pasta dos SFX em Configurações.");
    if (precisaWhisper) {
      if (!fs.existsSync(c.whisper)) throw new Error("Não achei o whisper-cli em: " + c.whisper);
      if (!fs.existsSync(c.modelo)) throw new Error("Não achei o modelo em: " + c.modelo);
    }
  }
  let ocupado = false;
  async function tarefa(nome, fn) {
    if (ocupado) { log("Espere a tarefa atual terminar.", "aviso"); return; }
    ocupado = true; document.body.classList.add("ocupado"); log("— " + nome + " —", "titulo");
    try { await fn(); } catch (e) { log("Erro: " + e.message, "erro"); }
    ocupado = false; document.body.classList.remove("ocupado");
  }

  // ---------- 🎚️ biblioteca e nível dos SFX ----------
  const MRHORSE = "C:/Users/conde/AppData/Local/MisterHorse/ProductManager/Products";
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

  // ---------- ✨ legenda animada ----------
  const LEG_CAMPOS = ["l_estilo", "l_estiloAv", "l_cena", "l_dest", "l_auto", "l_destaques", "l_trilha", "l_bloop", "l_cor_on", "l_cor", "l_cor_tri", "l_leve"];
  let estilos = [];
  try { estilos = nucleo.listarEstilos(); } catch (e) { log("Não consegui ler os estilos: " + e.message, "erro"); }
  for (const e of estilos) { const o = document.createElement("option"); o.value = e.id; o.textContent = e.nome; $("l_estiloAv").appendChild(o); }
  $("l_estiloAv").value = estilos.find((e) => e.id === "minimal") ? "minimal" : (estilos[0] || {}).id;
  (function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_leg") || "{}"); } catch (e) {}
    for (const k of LEG_CAMPOS) if (s[k] != null) { if ($(k).type === "checkbox") $(k).checked = s[k]; else $(k).value = s[k]; } })();
  if (!estilos.find((e) => e.id === $("l_estilo").value) && estilos[0]) $("l_estilo").value = estilos[0].id;
  const salvaLeg = () => { const s = {}; for (const k of LEG_CAMPOS) s[k] = $(k).type === "checkbox" ? $(k).checked : $(k).value; try { localStorage.setItem("meupainel_leg", JSON.stringify(s)); } catch (e) {} };
  for (const k of LEG_CAMPOS) $(k).addEventListener("change", salvaLeg);

  // ---- cartões de estilo + prévia ao passar o mouse ----
  const DIR_EXT = DIR;
  const dirPrevias = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "previas");
  fs.mkdirSync(dirPrevias, { recursive: true });
  const PREVIA_PALAVRAS = (() => { const ws = ["Sua", "impressora", "3D", "imprimiu", "um", "sapinho", "de", "presente!"]; return ws.map((w, i) => ({ txt: w, t: 0.35 + i * 0.42, f: 0.35 + i * 0.42 + 0.38, chave: /impressora|3D|sapinho/.test(w), censura: false })); })();
  const gerando = new Set();
  async function garantePrevia(id) {
    const arq = path.join(dirPrevias, id + ".mp4");
    const fonte = path.join(DIR_EXT, "legendas", "estilos", id + ".css");
    const atual = fs.existsSync(arq) && fs.statSync(arq).mtimeMs > fs.statSync(fonte).mtimeMs;
    if (atual || gerando.has(id)) return atual ? arq : null;
    gerando.add(id);
    try { await nucleo.renderizarLegenda({ palavras: PREVIA_PALAVRAS, estilo: id, largura: 270, altura: 480, fps: 30, dur: 4.2, pasta: dirPrevias, cfg: cfg(), previa: true }); }
    catch (e) { log(`Prévia do estilo "${id}" falhou: ${e.message}`, "aviso"); }
    gerando.delete(id);
    return fs.existsSync(arq) ? arq : null;
  }
  // ---- prévia ao vivo (o próprio motor da legenda num iframe) + personalização ----
  const PREVIA_AO_VIVO = (() => { const ws = [["Eu", 0], ["tenho", 0], ["certeza", 1], ["que", 0], ["você", 0], ["vai", 0], ["amar", 1], ["esse", 0], ["resultado!", 1]];
    return ws.map(([w, k], i) => ({ txt: w, t: 0.3 + i * 0.36, f: 0.3 + i * 0.36 + 0.32, chave: !!k, censura: false })); })();
  const FONTES = ["Inter", "Poppins", "Montserrat", "Nunito", "Archivo Black", "Anton", "Bebas Neue", "Oswald", "Bricolage Grotesque"];
  const FONTES_D = ["Playfair Display", "DM Serif Display", "Instrument Serif", "Cormorant Garamond", "Anton", "Archivo Black", "Bebas Neue"];
  const PALETA = ["#8C51FF", "#516FFF", "#F07A3A", "#FF6A21", "#FFD23F", "#C6FF3D", "#2FD5C4", "#FF4D8D", "#FFFFFF"];
  let persos = {}; try { persos = JSON.parse(localStorage.getItem("meupainel_legperso") || "{}"); } catch (e) {}
  const padraoDe = (id) => ((estilos.find((e) => e.id === id) || {}).padrao || {});
  const persoDe = (id) => ({ ...padraoDe(id), ...(persos[id] || {}) });
  const telas = {};   // id do estilo -> iframe
  function avisaTela(id, msg) { const f = telas[id]; if (f && f.contentWindow) try { f.contentWindow.postMessage(msg, "*"); } catch (e) {} }
  function desenhaEstilos() {
    $("estilos").innerHTML = "";
    for (const k in telas) delete telas[k];
    for (const e of estilos) {
      const sel = e.id === $("l_estilo").value;
      const d = document.createElement("div"); d.className = "estilo" + (sel ? " sel" : ""); d.title = e.descricao || "";
      const tela = document.createElement("div"); tela.className = "tela";
      const f = document.createElement("iframe"); f.setAttribute("sandbox", "allow-scripts"); f.srcdoc = nucleo.htmlPrevia(e.id, persoDe(e.id), PREVIA_AO_VIVO);
      f.addEventListener("load", () => { if (e.id === $("l_estilo").value) avisaTela(e.id, { toca: true }); });
      tela.appendChild(f); telas[e.id] = f;
      const nm = document.createElement("div"); nm.className = "nm"; nm.textContent = e.nome;
      d.appendChild(tela); d.appendChild(nm);
      d.addEventListener("mouseenter", () => avisaTela(e.id, { toca: true }));
      d.addEventListener("mouseleave", () => { if (e.id !== $("l_estilo").value) avisaTela(e.id, { toca: false }); });
      d.dataset.id = e.id;
      d.addEventListener("click", () => {
        const antigo = $("l_estilo").value; if (antigo === e.id) return;
        $("l_estilo").value = e.id; salvaLeg();
        for (const el of $("estilos").children) el.classList.toggle("sel", el.dataset.id === e.id);
        avisaTela(antigo, { toca: false }); avisaTela(e.id, { toca: true });
        $("l_desc").textContent = e.descricao || ""; carregaPerso();
      });
      $("estilos").appendChild(d);
    }
    const e = estilos.find((x) => x.id === $("l_estilo").value); $("l_desc").textContent = e ? e.descricao : "";
  }
  // controles de personalização do estilo escolhido
  for (const [sel, lista] of [["lp_fonte", FONTES], ["lp_fonteDestaque", FONTES_D]]) for (const f of lista) { const o = document.createElement("option"); o.value = f; o.textContent = f; $(sel).appendChild(o); }
  function amostras(caixa, campo) {
    $(caixa).innerHTML = "";
    for (const c of PALETA) { const a = document.createElement("div"); a.className = "amostra"; a.style.background = c; a.title = c; a.addEventListener("click", () => { $(campo).value = c; mudouPerso(); }); $(caixa).appendChild(a); }
  }
  amostras("p_cores", "lp_cor"); amostras("p_coresT", "lp_corTexto");
  const CAMPOS_P = ["cor", "corTexto", "escala", "sombra", "contorno", "corContorno", "fonte", "fonteDestaque"];
  function carregaPerso() {
    const id = $("l_estilo").value, p = persoDe(id), pad = padraoDe(id);
    for (const k of CAMPOS_P) { const el = $("lp_" + k); if (!el) continue; const v = p[k] != null ? p[k] : (k === "escala" ? 1 : k === "sombra" ? 0.5 : k === "contorno" ? 0 : k === "corContorno" ? "#000000" : k === "corTexto" ? "#ffffff" : ""); el.value = v; }
    if (pad.fonte && !FONTES.includes(pad.fonte)) { const o = document.createElement("option"); o.value = o.textContent = pad.fonte; $("lp_fonte").appendChild(o); $("lp_fonte").value = p.fonte; }
    $("lp_fdLinha").style.display = pad.fonteDestaque ? "flex" : "none";
    mostraValores();
  }
  function mostraValores() { $("lp_escalaV").textContent = Math.round($("lp_escala").value * 100) + "%"; $("lp_sombraV").textContent = Math.round($("lp_sombra").value * 100) + "%"; }
  function mudouPerso() {
    const id = $("l_estilo").value, pad = padraoDe(id), p = {};
    for (const k of CAMPOS_P) { const el = $("lp_" + k); if (!el || (k === "fonteDestaque" && !pad.fonteDestaque)) continue; p[k] = el.type === "range" ? parseFloat(el.value) : el.value; }
    persos[id] = p; try { localStorage.setItem("meupainel_legperso", JSON.stringify(persos)); } catch (e) {}
    mostraValores();
    avisaTela(id, { css: nucleo.cssPerso(p, pad), toca: true });
    // fonte nova precisa carregar: recria a prévia desse estilo
    if (telas[id] && (telas[id]._fonte !== p.fonte || telas[id]._fd !== p.fonteDestaque)) { telas[id]._fonte = p.fonte; telas[id]._fd = p.fonteDestaque; telas[id].srcdoc = nucleo.htmlPrevia(id, p, PREVIA_AO_VIVO); }
  }
  for (const k of CAMPOS_P) { const el = $("lp_" + k); if (el) { el.addEventListener("input", mudouPerso); el.addEventListener("change", mudouPerso); } }
  $("lp_padrao").addEventListener("click", () => { const id = $("l_estilo").value; delete persos[id]; try { localStorage.setItem("meupainel_legperso", JSON.stringify(persos)); } catch (e) {} carregaPerso(); avisaTela(id, { css: nucleo.cssPerso({}, padraoDe(id)), toca: true }); if (telas[id]) { telas[id]._fonte = telas[id]._fd = undefined; telas[id].srcdoc = nucleo.htmlPrevia(id, persoDe(id), PREVIA_AO_VIVO); } });
  desenhaEstilos(); carregaPerso();

  const carimbo = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  const paraTxt = (pal) => "# tempo-inicio\ttempo-fim\ttexto  (edite só a 3ª coluna; apague uma linha pra tirar a palavra)\n" + pal.map((p) => `${p.t.toFixed(3)}\t${p.f.toFixed(3)}\t${p.txt}`).join("\n") + "\n";
  function salvaArquivos(pasta, pal) {
    fs.writeFileSync(path.join(pasta, "palavras.json"), JSON.stringify(pal));
    fs.writeFileSync(path.join(pasta, "palavras.txt"), paraTxt(pal));
    fs.writeFileSync(path.join(pasta, "legenda.srt"), nucleo.gerarSrt(pal));
  }

  // ---- editor de texto dentro do painel ----
  let ed = null; // { pasta, palavras }
  function desenhaEditor() {
    const box = $("editor"); box.innerHTML = "";
    if (!ed) { box.innerHTML = '<span class="fraco">Gere uma legenda ou abra a última.</span>'; return; }
    let frase = null;
    ed.palavras.forEach((p, i) => {
      if (!frase) { frase = document.createElement("div"); frase.className = "frase"; box.appendChild(frase); }
      const chip = document.createElement("span"); chip.className = "chip" + (p.chave ? " chave" : "") + (p.censura ? " censura" : "");
      const inp = document.createElement("input"); inp.value = p.txt; inp.size = Math.max(2, p.txt.length + 1); inp.title = p.t.toFixed(2) + " s";
      inp.addEventListener("input", () => { p.txt = inp.value.trim(); inp.size = Math.max(2, inp.value.length + 1); });
      inp.addEventListener("focus", () => { jsx(`mp_irPara(${p.t})`); });
      const est = document.createElement("button"); est.className = "est"; est.textContent = "★"; est.title = "destaque";
      est.addEventListener("click", () => { p.chave = !p.chave; chip.classList.toggle("chave", p.chave); });
      chip.appendChild(inp); chip.appendChild(est); frase.appendChild(chip);
      if (/[.?!…]$/.test(p.txt)) frase = null;
    });
  }
  function abreEditor(pasta, palavras, transc) { ed = { pasta, transc: transc || (ultima() || {}).transc, palavras: palavras.map((p) => ({ ...p })) }; desenhaEditor(); $("caixaTexto").open = true; }
  function salvaEditor() {
    if (!ed) throw new Error("Nada aberto no editor.");
    const pal = ed.palavras.filter((p) => p.txt);
    salvaArquivos(ed.pasta, pal); ed.palavras = pal;
    // a correção vale pra tudo: atualiza a transcrição guardada (usada pelo b-roll e pelos SFX)
    if (ed.transc && fs.existsSync(ed.transc)) {
      const bruta = [];
      for (const p of pal) for (const w of p.txt.split(" ").filter(Boolean)) { const n = nucleo.normalizar(w); if (n) bruta.push({ palavra: n.replace(/ /g, ""), bruto: w, t: p.t, f: p.f, chave: !!p.chave, v: 2 }); }   // v: 2 = não transcrever de novo por cima da correção
      fs.writeFileSync(ed.transc, JSON.stringify(bruta));
    }
    return pal;
  }
  function ultima() { let u = null; try { u = JSON.parse(localStorage.getItem("meupainel_ultima") || "null"); } catch (e) {} return u && fs.existsSync(path.join(u.pasta, "palavras.json")) ? u : null; }
  $("bEdCarregar").addEventListener("click", () => tarefa("Abrir texto da última legenda", async () => {
    const u = ultima(); if (!u) throw new Error("Ainda não tem legenda gerada.");
    abreEditor(u.pasta, JSON.parse(fs.readFileSync(path.join(u.pasta, "palavras.json"), "utf8")));
    log("Texto aberto: " + path.basename(u.pasta), "ok");
  }));
  // 📝 conferência leve: só a transcrição, sem render; o ✨ Gerar legenda (e o 🪄 Montar) usa o texto corrigido
  async function conferirTexto() {
    const c = cfg(), { info, palavras: brutas, arq } = await falaDaSequencia(c);
    if (!brutas.length) throw new Error("Não achei fala na sequência.");
    const destaques = $("l_destaques").value.split(",").map((s) => s.trim()).filter(Boolean);
    const palavras = nucleo.prepararPalavras(brutas, { correcoes: nucleo.lerLista(c.correcoes), destaques });
    const raiz = info.projeto ? path.join(path.dirname(info.projeto), "MeuPainel-legendas") : path.join(require("os").homedir(), "Documents", "MeuPainel-legendas");
    const pasta = path.join(raiz, `${info.nome.replace(/[\\/:*?"<>|]/g, "_")}-texto-${carimbo()}`); fs.mkdirSync(pasta, { recursive: true });
    abreEditor(pasta, palavras, arq); ed.previa = true;
    if (window.mpAbrirAba) window.mpAbrirAba("leg");
    log("📝 Texto de \"" + info.nome + "\" aberto (" + palavras.length + " palavras). Corrija o que o whisper errou; o ✨ Gerar legenda salva e usa este texto.", "ok");
  }
  $("bEdConferir").addEventListener("click", () => tarefa("Conferir o texto", conferirTexto));
  $("bEdSalvar").addEventListener("click", () => tarefa("Salvar texto", async () => { const pal = salvaEditor(); log(`${pal.length} palavras salvas`, "ok"); }));

  // clipes de uma cor numa trilha. Junta a cor do arquivo (que o script lê) com a cor dada direto na timeline (lida do projeto salvo).
  async function clipesDaCor(cor, tipo, idx) {
    const rc = await jsxJson("mp_clipesDaCor(" + cor + ", " + str(tipo) + ", " + idx + ")");
    try {
      const p = await jsxJson("mp_salvarParaLer()");
      if (!p.projeto) { log("  O projeto ainda não foi salvo: só consigo ler a cor dos arquivos. Salve o projeto (Ctrl+S) e tente de novo.", "aviso"); return rc; }
      await new Promise((ok) => setTimeout(ok, 400));
      const tl = nucleo.coresDaTimeline(p.projeto, p.seqId, p.seqNome, tipo, idx);
      if (!tl) return rc;
      let achou = 0;
      for (const x of rc.todos) {
        const y = tl.find((z) => Math.abs(z.inicio - x.inicio) < 0.02 && Math.abs(z.fim - x.fim) < 0.02);
        if (y && y.rot >= 0) { x.rot = y.rot; achou++; }
      }
      if (achou) { rc.clipes = rc.todos.filter((x) => x.rot === cor); rc.daTimeline = true; }
    } catch (e) { log("  Não consegui ler as cores da timeline no projeto (" + e.message + "); usei a cor dos arquivos.", "aviso"); }
    return rc;
  }

  async function renderEColoca(job, info, c) {
    const L = job.leg;
    if ($("l_cor_on").checked && !job.limites) { L.cor = parseInt($("l_cor").value, 10); L.corTri = $("l_cor_tri").value; }
    const tv = job.trilhaFixa ? { trilha: job.trilhaFixa } : await jsxJson(`mp_checaTrilha(${parseInt(L.trilha, 10)})`);
    if (!job.trilhaFixa) log(`Trilha de destino: V${tv.trilha}${tv.criada ? " (criei uma trilha nova)" : " (vazia)"}`);
    if (L.cor != null) {
      // legenda só onde o rótulo da fala é a cor escolhida
      const rc = await clipesDaCor(L.cor, L.corTri[0], parseInt(L.corTri.slice(1), 10) || 0);
      const iv = rc.clipes.map((x) => [x.inicio, x.fim]).sort((a, b) => a[0] - b[0]), jun = [];
      for (const [a, b] of iv) { const u = jun[jun.length - 1]; if (u && a - u[1] <= 0.06) u[1] = Math.max(u[1], b); else jun.push([a, b]); }
      const antes = job.palavras.length;
      job = { ...job, palavras: job.palavras.filter((p) => jun.some(([a, b]) => p.t >= a - 0.05 && p.t < b)), limites: jun };
      log("Só nos trechos " + (CORES_ROT[L.cor] || "da cor") + " da " + rc.fonte + ": " + job.palavras.length + " de " + antes + " palavras (" + jun.length + " trecho(s)).");
      if (!job.palavras.length) {
        const cores = {}; for (const x of rc.todos) cores[x.rot] = (cores[x.rot] || 0) + 1;
        log("  Cores que o painel enxerga na " + rc.fonte + ": " + Object.keys(cores).map((k) => (CORES_ROT[k] || "sem cor") + " " + cores[k]).join(", "), "aviso");
        throw new Error("Nenhuma palavra cai nos trechos dessa cor. Confira a cor e a trilha. Se ainda assim não achar, selecione os clipes e clique em 🎨 Pintar a seleção.");
      }
    }
    const t0 = Date.now();
    let linhaRender = null;
    const ehEdit = L.estilo === "editorial";   // editorial é pouco nítido: sempre com o vídeo escurecido atrás
    const pecas = await nucleo.renderizarLegenda({ palavras: job.palavras, estilo: L.estilo, perso: Object.assign({}, persoDe(L.estilo), job.perso || {}), leve: $("l_leve").value || "faixa", limites: job.limites || null, escurecer: ehEdit, ajusteEstilo: job.ajusteEstilo || null, rotulo: job.rotulo || null, largura: info.largura, altura: info.altura, fps: info.fps, dur: info.duracao, pasta: job.pasta, cfg: c, log,
      progresso: (txt, nova) => { if (nova || !linhaRender) { linhaRender = log(txt); if (nova) linhaRender = null; } else { linhaRender.textContent = txt; logEl.scrollTop = logEl.scrollHeight; } } });
    log(`  render pronto em ${Math.round((Date.now() - t0) / 1000)} s: ${pecas.length} pedaço(s)`, "ok");
    const r = await jsxJson(`mp_colocarVideos(${str(JSON.stringify(pecas))}, ${tv.trilha - 1}${job.trilhaFixa ? ', "Legendas", true' : ''})`);
    log(`Legenda colocada na V${r.trilha} (${r.colocados} pedaço(s))`, "ok");
    for (const e of r.erros || []) log("  " + e, "aviso");
    job.trilhaUsada = r.trilha || tv.trilha;
    if (L.bloop) {
      const bloop = path.join(c.pastaSfx, "bloop-divertido.wav");
      const lista = job.palavras.filter((p) => p.censura).map((p) => ({ arquivo: bloop, t: p.t }));
      if (lista.length && fs.existsSync(bloop)) { const rb = await jsxJson(`mp_inserir(${str(JSON.stringify(lista))}, ${c.trilha}, "SFX", true)`); log(`${rb.inseridos} bloop(s) nos palavrões (A${c.trilha + 1})`, "ok"); }
      else if (lista.length) log("Não achei bloop-divertido.wav na pasta dos SFX.", "aviso");
    }
  }

  // acerta os tempos da legenda: encaixa no começo real da voz e acompanha o áudio do jeito que o Premiere toca
  async function sincronizarLegenda(palavras, info, transc, c) {
    const { clipes, semMidia } = await jsxJson("mp_clipes()");
    let voz = transc.replace(/\.json$/, ".wav");                       // áudio da sequência cortada pelo painel
    if (!fs.existsSync(voz)) voz = transc.replace(/\.json$/, "-mix.wav");   // fala exportada do Premiere (sequência aninhada)
    if (!fs.existsSync(voz)) {
      if (semMidia) throw new Error("sem áudio de referência");
      voz = transc.replace(/\.json$/, "-voz.wav");                       // monta a fala no tempo da timeline
      const ped = clipes.map((cl, i) => ({ clipe: i, ini: cl.entrada, fim: cl.saida, t: cl.inicio })).filter((p) => clipes[p.clipe].midia && fs.existsSync(clipes[p.clipe].midia) && p.fim > p.ini).sort((a, b) => a.t - b.t);
      await nucleo.audioDosPedacos(ped, clipes, voz, c);
    }
    // o áudio do jeito que o Premiere toca (pra pegar qualquer deslocamento dentro do Premiere)
    let mix = null;
    if (!/-mix\.wav$/.test(voz)) {
      const ano = 2000 + (parseInt(String(info.versao), 10) || 25);
      const preset = ["Adobe Premiere Pro " + ano, "Adobe Media Encoder " + ano].map((d) => path.join("C:/Program Files/Adobe", d, "MediaIO/systempresets/3F3F3F3F_57415645/Waveform Audio 48kHz 16-bit.epr")).find((p) => fs.existsSync(p));
      if (preset) {
        log("Conferindo a sincronia: exportando o áudio da sequência pelo Premiere…");
        mix = path.join(require("os").tmpdir(), "feital-sinc-" + Date.now() + ".wav");
        try { await jsxJson("mp_exportarAudioSeq(" + str(mix.replace(/\//g, "\\")) + ", " + str(preset.replace(/\//g, "\\")) + ")"); } catch (e) { log("  não consegui exportar o áudio do Premiere (" + e.message + "); acerto só pela voz.", "aviso"); mix = null; }
      }
    }
    const blocos = nucleo.blocosDeClipes(clipes);
    const r = nucleo.sincronizarPalavras(palavras, { vozWav: voz, mixWav: mix, blocos, cfg: c });
    for (const x of r.relatorio) log("  criativo " + x.bloco + ": " + (x.total >= 0 ? "+" : "") + Math.round(x.total * 1000) + " ms (voz " + (x.ajuste >= 0 ? "+" : "") + Math.round(x.ajuste * 1000) + " ms" + (mix ? ", Premiere " + (x.lag >= 0 ? "+" : "") + Math.round(x.lag * 1000) + " ms, confiança " + x.conf.toFixed(2) : "") + ")");
    try { if (mix) fs.unlinkSync(mix); } catch (e) {}
    return r.palavras;
  }

  const deslocaFino = (pal) => { const d = (parseFloat($("l_fino").value) || 0) / 1000; return d ? pal.map((p) => ({ ...p, t: +(p.t + d).toFixed(3), f: +(p.f + d).toFixed(3) })) : pal; };
  const fazLegenda = async () => {
    const c = cfg(); conferir(c, true);
    if (!fs.existsSync(c.hyperframes)) throw new Error("Não achei o HyperFrames em: " + c.hyperframes);
    let { info, palavras: brutas, arq: transc } = await falaDaSequencia(c);
    if (ed && ed.previa && ed.transc === transc) {   // texto conferido antes: salva a correção e usa ela
      salvaEditor(); ed.previa = false;
      try { brutas = JSON.parse(fs.readFileSync(transc, "utf8")); log("📝 Usando o texto que você conferiu."); } catch (e) {}
    }
    log(`Sequência "${info.nome}": ${info.largura}×${info.altura}, ${info.fps.toFixed(2)} fps, ${info.duracao.toFixed(1)} s`);
    const destaques = $("l_destaques").value.split(",").map((s) => s.trim()).filter(Boolean);
    let palavras = nucleo.prepararPalavras(brutas, { correcoes: nucleo.lerLista(c.correcoes), destaques });
    log(`${palavras.length} palavras (${palavras.filter((p) => p.censura).length} censuradas)`);
    if (!palavras.length) throw new Error("O whisper não achou fala.");
    if ($("l_sinc").checked) { try { palavras = await sincronizarLegenda(palavras, info, transc, c); } catch (e) { log("Não consegui acertar a sincronia (" + e.message + "); sigo com os tempos da transcrição.", "aviso"); } }
    const raiz = info.projeto ? path.join(path.dirname(info.projeto), "MeuPainel-legendas") : path.join(require("os").homedir(), "Documents", "MeuPainel-legendas");
    const pasta = path.join(raiz, `${info.nome.replace(/[\\/:*?"<>|]/g, "_")}-${carimbo()}`); fs.mkdirSync(pasta, { recursive: true });
    const leg = { estilo: $("l_estilo").value, trilha: $("l_trilha").value, bloop: $("l_bloop").checked };
    salvaArquivos(pasta, palavras);
    try { localStorage.setItem("meupainel_ultima", JSON.stringify({ pasta, leg, transc })); } catch (e) {}
    abreEditor(pasta, palavras, transc);
    log("Arquivos em: " + pasta);
    await renderPorCena({ pasta, palavras: deslocaFino(palavras), leg }, info, c);
  };
  // legenda que muda com a cena: estilo simples onde o avatar (V1) aparece, o estilo escolhido onde tem b-roll
  // 🚫 onde entra selo, a legenda sai: o selo já mostra a palavra (nada de texto em cima de texto)
  let legBloqueios = null;   // selos que o Montar vai pôr depois (ainda não estão na timeline)
  const janelaSelo = (s) => [s.t - 0.15, s.t + Math.min(2.6, Math.max(1.3, s.dur || 1.6)) + 0.1];
  const ehSeloClipe = (v) => /^selo-/i.test(v.nome || "") || /meupainel[\\\/]selos/i.test(v.midia || "");
  function bloqueiosTexto(mapa) {
    const b = (legBloqueios || []).slice();
    for (const v of (mapa && mapa.video) || []) if (ehSeloClipe(v)) b.push([v.ini, v.fim]);
    return b.sort((x, y) => x[0] - y[0]);
  }
  async function renderPorCena(job, info, c) {
    let mapa = null;
    try { mapa = await jsxJson("mp_mapaTimeline()"); } catch (e) { log("Não consegui ler a timeline (" + e.message + ").", "aviso"); }
    const bloq = bloqueiosTexto(mapa);
    const corta = (j) => {
      if (!bloq.length) return j;
      const lim = nucleo.subtrair(j.limites || [[0, info.duracao || 1e5]], bloq);
      return { ...j, limites: lim, palavras: j.palavras.filter((p) => lim.some(([a, b]) => p.t >= a - 0.02 && p.t < b)) };
    };
    if (bloq.length) log("🚫 " + bloq.length + " selo(s): a legenda some enquanto o selo está na tela.");
    if ($("l_cor_on").checked) return renderEColoca(job, info, c);
    if (!$("l_cena").checked) return renderEColoca(corta(job), info, c);
    let cenas = [];
    try { cenas = nucleo.cenasDaTimeline(mapa || await jsxJson("mp_mapaTimeline()")); } catch (e) { log("Não consegui ler as cenas (" + e.message + "); legenda num estilo só.", "aviso"); }
    const av = cenas.filter((x) => x.tipo === "avatar"), br = cenas.filter((x) => x.tipo === "broll");
    const estAv = $("l_estiloAv").value, estBr = job.leg.estilo;
    if (!av.length || !br.length || estAv === estBr) {
      const so = !br.length && av.length ? estAv : estBr;
      log(!cenas.length ? "Legenda num estilo só." : !br.length ? "Só avatar na tela: legenda simples (" + so + ")." : !av.length ? "Só b-roll na tela: legenda " + so + "." : "Legenda num estilo só.");
      return renderEColoca(corta({ ...job, palavras: $("l_auto").checked ? nucleo.marcarDestaques(job.palavras) : job.palavras, leg: { ...job.leg, estilo: so } }), info, c);
    }
    // cada palavra fica com a cena em que ela começa a ser dita
    const dentro = (p, lst) => lst.some((x) => p.t >= x.ini - 0.02 && p.t < x.fim);
    let todas = job.palavras;
    if ($("l_auto").checked) todas = nucleo.marcarDestaques(todas);
    // trechos de destaque (editorial grande, centralizado, fundo escurecido) dentro do b-roll
    const ds = ($("l_dest").checked && estBr !== "editorial" ? nucleo.trechosDestaque(todas, cenas, { cada: 7 }) : []).filter((d) => !bloq.some(([a, b]) => d.ini < b && d.fim > a));   // destaque não divide a tela com selo
    const pAv = todas.filter((p) => dentro(p, av)), pDs = todas.filter((p) => !dentro(p, av) && dentro(p, ds)), pBr = todas.filter((p) => !dentro(p, av) && !dentro(p, ds));
    const dur = (l) => l.reduce((s, x) => s + x.fim - x.ini, 0).toFixed(1);
    log("Cenas: " + av.length + " de avatar (" + dur(av) + " s, legenda " + estAv + ") e " + br.length + " de b-roll (" + dur(br) + " s, legenda " + estBr + ")" + (ds.length ? "; " + ds.length + " destaque(s) em editorial: " + ds.map((x) => "\"" + x.txt + "\"").join(", ") : "") + ".");
    const limBr = nucleo.subtrair(br.map((x) => [x.ini, x.fim]), ds.map((x) => [x.ini, x.fim])).filter(([a, b]) => b - a > 0.05);
    let trilha = null;
    const vai = async (j0) => { const j = corta(j0); if (!j.palavras.length) return; const x = { ...j, trilhaFixa: trilha }; await renderEColoca(x, info, c); trilha = trilha || x.trilhaUsada; };
    await vai({ ...job, leg: { ...job.leg, estilo: estBr }, palavras: pBr, limites: limBr });
    await vai({ ...job, leg: { ...job.leg, estilo: estAv, bloop: false }, palavras: pAv, limites: av.map((x) => [x.ini, x.fim]) });
    if (pDs.length) await vai({ ...job, leg: { ...job.leg, estilo: "editorial", bloop: false }, palavras: pDs, limites: ds.map((x) => [x.ini, x.fim]), ajusteEstilo: { posY: 0.5 }, perso: { escala: 1.12 }, rotulo: "destaque" });
  }
  $("bLegAnim").addEventListener("click", () => tarefa("Legenda animada", fazLegenda));
  // 🔄 ressincronizar: joga fora a transcrição guardada, transcreve de novo (DTW), mede o Premiere e refaz a legenda
  $("bLegResinc").addEventListener("click", () => tarefa("Ressincronizar legenda", async () => {
    const c = cfg(), info = await jsxJson("mp_info()"), { clipes } = await jsxJson("mp_clipes()");
    const arq = arqTransc(info, clipes);
    try { const pal = JSON.parse(fs.readFileSync(arq, "utf8")); if (pal.length) fs.writeFileSync(arq, JSON.stringify(pal.map((p) => ({ ...p, v: 1 })))); } catch (e) {}
    log("Apague a legenda antiga da trilha antes (ou escolha outra trilha vazia).");
    await fazLegenda();
  }));

  $("bLegRefaz").addEventListener("click", () => tarefa("Refazer legenda", async () => {
    const c = cfg();
    if (!ed) { const u = ultima(); if (!u) throw new Error("Ainda não tem legenda gerada pra refazer."); abreEditor(u.pasta, JSON.parse(fs.readFileSync(path.join(u.pasta, "palavras.json"), "utf8"))); }
    const palavras = salvaEditor();
    const leg = { estilo: $("l_estilo").value, trilha: $("l_trilha").value, bloop: false };
    log(`${palavras.length} palavras (estilo: ${leg.estilo})`);
    const info = await jsxJson("mp_info()");
    await renderPorCena({ pasta: ed.pasta, palavras: deslocaFino(palavras), leg }, info, c);
  }));

  // ---------- 🎬 b-roll pelo índice de assets ----------
  const cpr = require("child_process");
  const B_CAMPOS = ["b_trilha", "b_tipo", "b_max", "b_dur"];
  (function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_broll") || "{}"); } catch (e) {}
    $("b_max").value = s.b_max != null ? s.b_max : "4"; if (s.b_trilha != null) $("b_trilha").value = s.b_trilha; if (s.b_tipo != null) $("b_tipo").value = s.b_tipo; if (s.b_dur != null) $("b_dur").value = s.b_dur; })();
  for (const k of B_CAMPOS) $(k).addEventListener("change", () => { const s = {}; for (const x of B_CAMPOS) s[x] = $(x).value; try { localStorage.setItem("meupainel_broll", JSON.stringify(s)); } catch (e) {} });

  // servidor de busca (Python) que fica carregado enquanto o painel estiver aberto
  let srv = null, srvPronto = null, srvBuf = "", srvSeq = 0;
  const srvFila = new Map();
  function servidor() {
    if (srv) return srvPronto;
    const c = cfg();
    if (!c.python) return Promise.reject(new Error(IA_AUSENTE));
    if (!fs.existsSync(c.python)) return Promise.reject(new Error("Não achei o Python do índice em: " + c.python));
    srv = cpr.spawn(c.python, ["-u", path.join(c.indice, "servidor.py")], { cwd: c.indice, windowsHide: true, env: Object.assign({}, process.env, { PYTHONIOENCODING: "utf-8" }) });
    srvPronto = new Promise((ok, falha) => srvFila.set(0, { ok, falha }));
    srv.stdout.on("data", (d) => {
      srvBuf += d.toString("utf8"); let i;
      while ((i = srvBuf.indexOf("\n")) >= 0) {
        const linha = srvBuf.slice(0, i); srvBuf = srvBuf.slice(i + 1);
        let j; try { j = JSON.parse(linha); } catch (e) { continue; }
        const f = srvFila.get(j.id); if (!f) continue; srvFila.delete(j.id);
        j.ok ? f.ok(j) : f.falha(new Error(j.erro || "erro na busca"));
      }
    });
    let srvErr = "";
    srv.stderr.on("data", (d) => { srvErr = (srvErr + d.toString("utf8")).slice(-2000); });
    srv.on("exit", () => {
      srv = null; const ult = srvErr.trim().split(/\r?\n/).filter((l) => l.trim()).pop() || "";
      for (const f of srvFila.values()) f.falha(new Error("o servidor de busca fechou" + (ult ? ": " + ult.slice(0, 300) : ""))); srvFila.clear();
    });
    return srvPronto;
  }
  async function pedir(cmd) { await servidor(); const id = ++srvSeq; return new Promise((ok, falha) => { srvFila.set(id, { ok, falha }); srv.stdin.write(JSON.stringify(Object.assign({ id }, cmd)) + "\n"); }); }
  window.addEventListener("beforeunload", () => { try { srv && srv.kill(); } catch (e) {} });
  setTimeout(() => { try { const c = cfg(); if (fs.existsSync(c.python) && fs.existsSync(path.join(c.indice, "servidor.py"))) servidor().catch(() => {}); } catch (e) {} }, 4000);

  const urlArq = (p) => "file:///" + encodeURI(String(p).replace(/\\/g, "/"));
  // ---------- ✨ aprendizado: o que você escolhe ensina a busca ----------
  let usadosSeq = new Set(), seqAtual = "", ultimaBusca = "";
  const norm = (p) => String(p || "").split(/[\\/]/).pop().toLowerCase();   // pelo nome do arquivo: acha mesmo se ele mudou de pasta
  async function atualizaUsadosSeq() { try { const r = await jsxJson("mp_midiasNaSequencia()"); usadosSeq = new Set(r.midias.map(norm)); seqAtual = r.nome; } catch (e) {} }
  async function registraUso(caminhos) {
    try { const info = await jsxJson("mp_info()"); const projeto = info.projeto ? path.parse(info.projeto).name : "";
      await pedir({ cmd: "uso", itens: caminhos.map((c) => ({ caminho: c, projeto, seq: info.nome })) }); for (const c of caminhos) usadosSeq.add(norm(c)); } catch (e) {}
  }
  async function aprende(itens, msg) {
    if (!itens.length) return;
    try { await pedir({ cmd: "aprender", itens }); if (msg) log(msg, "ok"); } catch (e) { log("Não consegui guardar o aprendizado: " + e.message, "aviso"); }
  }
  const quando = (t) => { if (!t) return ""; const d = Math.round((Date.now() / 1000 - t) / 86400); return d <= 0 ? "hoje" : d === 1 ? "ontem" : "há " + d + " dias"; };
  // selos na miniatura: ✨ já escolhido pra algo parecido · já usado neste bloco
  function selos(q, r, compacto) {
    if (r.escolhidoPara) { const a = document.createElement("span"); a.className = "selo ap"; a.textContent = compacto ? "✨" : "✨ " + r.escolhidoPara; q.appendChild(a); }
    if (usadosSeq.has(norm(r.caminho))) { const u = document.createElement("span"); u.className = "selo us"; u.textContent = compacto ? "usado" : "já usado nesta sequência"; q.appendChild(u); }
    else if (typeof jaNoBloco === "function" && jaNoBloco(r.caminho)) { const u = document.createElement("span"); u.className = "selo us"; const sq = doBloco.get(norm(r.caminho)) || []; u.textContent = compacto ? "variação" : "já está em " + sq.join(", "); u.title = "Já usado em: " + sq.join(", "); q.appendChild(u); }
    const dicas = [];
    if (r.escolhidoPara) dicas.push("✨ Você já escolheu este pra \"" + r.escolhidoPara + "\"");
    if (r.usos) dicas.push("Usado em " + r.usos + " projeto(s)" + (r.ultimoUso ? ", o último foi " + (r.ultimoUso.projeto || "?") + " (" + quando(r.ultimoUso.quando) + ")" : ""));
    if (r.etiquetas && r.etiquetas.length) dicas.push("🏷 " + r.etiquetas.join(", "));
    if (dicas.length) q.title = dicas.join("\n") + "\n" + r.caminho;
  }
  // 🏷 etiquetas do vídeo (as suas + as que o painel aprendeu)
  let etqAlvo = null;
  function botaoEtq(q, r) {
    const b = document.createElement("button"); b.className = "btnEtq" + ((r.etiquetas || []).length ? " tem" : ""); b.textContent = "🏷"; b.title = "Etiquetas deste vídeo";
    b.addEventListener("click", (e) => { e.stopPropagation(); abreEtq(r, b); });
    b.addEventListener("mouseenter", (e) => e.stopPropagation());
    q.appendChild(b);
  }
  function abreEtq(r, ancora) {
    etqAlvo = { r, ancora }; desenhaEtq();
    const box = $("etq"), b = ancora.getBoundingClientRect();
    box.style.display = "block";
    const w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, b.right - w)) + "px";
    box.style.top = (b.bottom + h + 6 < window.innerHeight ? b.bottom + 4 : Math.max(6, b.top - h - 4)) + "px";
    setTimeout(() => { const i = box.querySelector("input"); if (i) i.focus(); }, 0);
  }
  function fechaEtq() { $("etq").style.display = "none"; etqAlvo = null; }
  async function mudaEtq(cmd) {
    const r = etqAlvo.r, res = await pedir(Object.assign({ cmd: "etiquetar", caminho: r.caminho }, cmd));
    r.etiquetas = res.etiquetas; r.aprendidas = res.aprendidas; desenhaEtq();
    if (etqAlvo.ancora) etqAlvo.ancora.classList.toggle("tem", r.etiquetas.length > 0);
  }
  function desenhaEtq() {
    const box = $("etq"), r = etqAlvo.r; box.innerHTML = "";
    const tit = document.createElement("div"); tit.className = "tit"; tit.textContent = "🏷 " + r.caminho.split(/[\\/]/).pop(); box.appendChild(tit);
    const grupo = (txt, lista, auto) => {
      const g = document.createElement("div"); g.className = "grupo"; g.textContent = txt; box.appendChild(g);
      const ch = document.createElement("div"); ch.className = "chips"; box.appendChild(ch);
      if (!lista.length) { const v = document.createElement("span"); v.className = "fraco"; v.textContent = auto ? "nada ainda" : "nenhuma"; ch.appendChild(v); }
      for (const t of lista) {
        const c = document.createElement("span"); c.className = "chipE" + (auto ? " auto" : ""); c.textContent = (auto ? "✨ " : "") + t + " ";
        const x = document.createElement("b"); x.textContent = "×"; x.title = "Tirar"; x.addEventListener("click", () => tarefa("Etiquetas", () => mudaEtq(auto ? { remAuto: [t] } : { rem: [t] })));
        c.appendChild(x); ch.appendChild(c);
      }
    };
    const manuais = (r.etiquetas || []).filter((t) => t !== "favorito" && t !== "não mostrar");
    grupo("Suas etiquetas (a busca por elas traz este vídeo no topo)", manuais, false);
    grupo("Aprendidas com as suas escolhas", r.aprendidas || [], true);
    const i = document.createElement("input"); i.placeholder = "nova etiqueta + Enter (ex.: cravo, cozinha)";
    i.addEventListener("keydown", (e) => { if (e.key === "Escape") fechaEtq(); if (e.key !== "Enter" || !i.value.trim()) return; const v = i.value.split(",").map((t) => t.trim()).filter(Boolean); tarefa("Etiquetas", () => mudaEtq({ add: v })); });
    box.appendChild(i);
    const l = document.createElement("div"); l.className = "linha"; l.style.marginTop = "6px";
    for (const [tag, txt] of [["favorito", "⭐ favorito"], ["não mostrar", "🚫 não mostrar"]]) {
      const on = (r.etiquetas || []).includes(tag), b = document.createElement("button"); b.textContent = txt; if (on) b.classList.add("on");
      b.title = tag === "favorito" ? "Sobe um pouco em toda busca" : "Some das buscas (dá pra desfazer aqui)";
      b.addEventListener("click", () => tarefa("Etiquetas", () => mudaEtq(on ? { rem: [tag] } : { add: [tag] })));
      l.appendChild(b);
    }
    box.appendChild(l);
  }
  document.addEventListener("mousedown", (e) => { if (etqAlvo && !$("etq").contains(e.target) && !e.target.classList.contains("btnEtq")) fechaEtq(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && etqAlvo) fechaEtq(); });

  // Miniatura com prévia: passar o mouse da esquerda pra direita percorre o vídeo (scrub).
  // Enquanto o vídeo não carrega, mostra a miniatura mais próxima.
  let scrubAtivo = null;
  function quadroScrub(r) {
    const q = document.createElement("div"); q.className = "quadro";
    const mins = r.miniaturas || [], meio = mins.length ? urlArq(mins[Math.floor(mins.length / 2)]) : "";
    const img = document.createElement("img"); img.src = meio; q.appendChild(img);
    const barra = document.createElement("div"); barra.className = "barra"; q.appendChild(barra);
    let v = null, pronto = false, alvo = 0, buscando = false;
    const solta = () => { if (v) { try { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); } catch (e) {} } v = null; pronto = false; img.style.visibility = ""; img.src = meio; };
    const vai = () => { if (!v || !pronto || buscando) return; const d = v.duration || r.duracao || 0; if (!d) return; buscando = true; try { v.currentTime = Math.min(d - 0.05, alvo * d); } catch (e) { buscando = false; } };
    q.addEventListener("mouseenter", () => {
      if (scrubAtivo && scrubAtivo !== solta) scrubAtivo(); scrubAtivo = solta;
      if (r.tipo === "imagem" || !r.caminho) return;
      v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.playsInline = true;
      v.style.visibility = "hidden"; q.insertBefore(v, barra);
      v.addEventListener("loadeddata", () => { pronto = true; vai(); });
      v.addEventListener("seeked", () => { buscando = false; if (v) { v.style.visibility = ""; img.style.visibility = "hidden"; } vai(); });
      v.addEventListener("error", () => { solta(); });
      v.src = urlArq(r.caminho);
    });
    q.addEventListener("mousemove", (e) => {
      const b = q.getBoundingClientRect(); alvo = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width));
      barra.style.left = (alvo * 100).toFixed(1) + "%";
      if (!pronto && mins.length > 1) img.src = urlArq(mins[Math.min(mins.length - 1, Math.floor(alvo * mins.length))]);
      vai();
    });
    q.addEventListener("mouseleave", () => { solta(); if (scrubAtivo === solta) scrubAtivo = null; });
    return q;
  }
  // tamanho das miniaturas (guarda a escolha)
  function tamanhoMini(idRange, idBox, padrao) {
    let v = padrao; try { v = parseInt(localStorage.getItem("meupainel_" + idRange), 10) || padrao; } catch (e) {}
    const aplica = () => { $(idBox).style.setProperty("--tam", v + "px"); };
    $(idRange).value = v; aplica();
    $(idRange).addEventListener("input", () => { v = parseInt($(idRange).value, 10) || padrao; aplica(); try { localStorage.setItem("meupainel_" + idRange, String(v)); } catch (e) {} });
  }
  function desenhaResultados(lista) {
    const box = $("b_res"); box.innerHTML = "";
    if (!lista.length) { box.innerHTML = '<span class="fraco">Nada encontrado.</span>'; return; }
    for (const r of lista) {
      const d = document.createElement("div"); d.className = "res"; d.title = r.caminho;
      const nome = document.createElement("div"); nome.className = "nome"; nome.textContent = r.rel.split(/[\\/]/).pop();
      const qd = quadroScrub(r); selos(qd, r); botaoEtq(qd, r); d.appendChild(qd); d.appendChild(nome);
      if (r.tipo === "video") { const du = document.createElement("span"); du.className = "dur"; du.textContent = Math.round(r.duracao) + "s"; d.appendChild(du); }
      if (r.versoes > 1) { const vv = document.createElement("span"); vv.className = "dur"; vv.style.left = "3px"; vv.style.right = "auto"; vv.textContent = "×" + r.versoes; vv.title = r.versoes + " versões deste clipe no seu banco (mostrando a de maior resolução)"; d.appendChild(vv); }
      d.addEventListener("click", () => tarefa("Colocar b-roll", async () => {
        const tri = parseInt($("b_trilha").value, 10), max = parseFloat($("b_max").value) || 0;
        const res = await jsxJson(`mp_inserirBroll(${str(r.caminho)}, ${tri}, ${max})`);
        d.classList.add("ok");
        aprende([{ caminho: r.caminho, q: ultimaBusca, w: 1 }]); registraUso([r.caminho]);
        log(`B-roll na V${res.trilha} em ${res.t.toFixed(2)} s: ${r.rel.split(/[\\/]/).pop()}${res.subclipe ? " (só vídeo" + (max ? `, até ${max} s` : "") + ")" : ""}`, "ok");
      }));
      box.appendChild(d);
    }
  }

  async function confereNovos() {
    try { const r = await pedir({ cmd: "contar" }); $("b_aviso").textContent = r.novos > 0 ? `${r.novos} arquivo(s) novo(s) nas pastas ainda não estão no índice. Clique em "Atualizar índice".` : ""; } catch (e) {}
  }
  const buscar = () => tarefa("Buscar b-roll", async () => {
    const q = $("b_busca").value.trim(); if (!q) { log("Digite o que você procura.", "aviso"); return; }
    const ini = Date.now(); if (!srv) log("Carregando a IA de busca (só na primeira vez, uns segundos)…"); else if (srvFila.has(0)) log("A IA de busca ainda está terminando de carregar…");
    const r = await pedir({ cmd: "buscar", q, n: 24, tipo: $("b_tipo").value || null, maxdur: parseFloat($("b_dur").value) || 0, semTexto: $("r_semtexto").checked, soHomensIdosos: $("mx_homens").checked, semProduto: $("r_semproduto").checked });
    ultimaBusca = q; await atualizaUsadosSeq();
    desenhaResultados(r.resultados);
    const ap = r.resultados.filter((x) => x.escolhidoPara).length; if (ap) log("  ✨ " + ap + " vídeo(s) no topo porque você já escolheu pra algo parecido"); log(`"${q}": ${r.resultados.length} resultados em ${((Date.now() - ini) / 1000).toFixed(1)} s`);
    confereNovos();
  });
  $("bBuscar").addEventListener("click", buscar);
  $("b_busca").addEventListener("keydown", (e) => { if (e.key === "Enter") buscar(); });

  $("bIndice").addEventListener("click", () => tarefa("Atualizar índice de assets", async () => {
    const c = cfg();
    if (!c.python) throw new Error(IA_AUSENTE);
    if (!fs.existsSync(c.python)) throw new Error("Não achei o Python do índice em: " + c.python);
    let ci = {}; try { ci = JSON.parse(fs.readFileSync(arqConfigIndice(c), "utf8")); } catch (e) {}
    if (!(ci.pastas || []).length) throw new Error("Nenhuma pasta de vídeos escolhida. Vá em ⚙️ Ajustes > Pastas do b-roll e adicione as suas pastas de assets.");
    if (process.env.HF_HOME && !fs.existsSync(process.env.HF_HOME)) log("Primeira vez: o painel vai baixar a IA de busca (uns 3 GB). Depois disso funciona sem internet.", "aviso");
    const roteiro = [["indexar.py"], ["indexar_siglip.py"], ["varrer_projetos.py"]];
    if (Array.isArray(ci.pastasAudio)) roteiro.push(["indexar_audio.py", "--varrer"]);   // só quando a pessoa escolheu pastas de áudio (no PC do editor o áudio é indexado à parte)
    for (const [script, ...args] of roteiro) {
    if (!fs.existsSync(path.join(c.indice, script))) continue;
    if (script === "indexar_audio.py") log("  Áudio: músicas e efeitos das pastas escolhidas…");
    if (script === "indexar_siglip.py") log("  IA de imagem nova (SigLIP 2): vetores dos arquivos novos…");
    if (script === "varrer_projetos.py") log("  Histórico: lendo os projetos do Premiere novos ou alterados…");
    await new Promise((ok, falha) => {
      const p = cpr.spawn(c.python, ["-u", path.join(c.indice, script), ...args], { cwd: c.indice, windowsHide: true, env: Object.assign({}, process.env, { PYTHONIOENCODING: "utf-8", TQDM_DISABLE: "1", HF_HUB_DISABLE_PROGRESS_BARS: "1", TRANSFORMERS_VERBOSITY: "error" }) });
      let b = "", err = "";
      p.stdout.on("data", (d) => { b += d.toString("utf8"); let i; while ((i = b.indexOf("\n")) >= 0) { const l = b.slice(0, i).trim(); b = b.slice(i + 1); if (l) log("  " + l); } });
      p.stderr.on("data", (d) => { err = (err + d.toString("utf8")).slice(-2000); });
      p.on("exit", (code) => { const ult = err.trim().split(/\r?\n/).filter((l) => l.trim()).pop() || ""; code === 0 ? ok() : falha(new Error(script + " terminou com erro (código " + code + ")" + (ult ? ": " + ult.slice(0, 300) : ""))); });
    });
    }
    try { srv && srv.kill(); } catch (e) {}   // o servidor recarrega com os vetores novos (a IA de imagem só liga se eles existirem)
    log("Índice atualizado.", "ok"); $("b_aviso").textContent = "";
  }));

  // ---------- 🤖 b-roll automático pela fala ----------
  const R_CAMPOS = ["r_trilha", "r_freq", "r_tam", "r_evitar"];
  const R_EVITAR = "memes, ssstwitter, criativo, eleegoo, feital studio, channel";
  (function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_auto") || "{}"); } catch (e) {}
    for (const k of R_CAMPOS) if (s[k] != null) $(k).value = s[k]; if (!$("r_evitar").value) $("r_evitar").value = R_EVITAR; if (s.r_freq == null) $("r_freq").value = "2"; })();
  for (const k of R_CAMPOS) $(k).addEventListener("change", () => { const s = {}; for (const x of R_CAMPOS) s[x] = $(x).value; try { localStorage.setItem("meupainel_auto", JSON.stringify(s)); } catch (e) {} });
  (function () { try { const v = localStorage.getItem("meupainel_semtexto"); if (v != null) $("r_semtexto").checked = v === "1"; } catch (e) {} })();
  $("r_semtexto").addEventListener("change", () => { try { localStorage.setItem("meupainel_semtexto", $("r_semtexto").checked ? "1" : "0"); } catch (e) {} });
  (function () { try { const v = localStorage.getItem("meupainel_semproduto"); if (v != null) $("r_semproduto").checked = v === "1"; } catch (e) {} })();
  $("r_semproduto").addEventListener("change", () => { try { localStorage.setItem("meupainel_semproduto", $("r_semproduto").checked ? "1" : "0"); } catch (e) {} });
  (function () { try { const v = localStorage.getItem("meupainel_variar"); if (v != null) $("r_variar").checked = v === "1"; } catch (e) {} })();
  $("r_variar").addEventListener("change", () => { try { localStorage.setItem("meupainel_variar", $("r_variar").checked ? "1" : "0"); } catch (e) {} });
  // b-rolls das outras sequências do projeto (variações do bloco): nome do arquivo → sequências onde está
  let doBloco = new Map();
  async function atualizaBloco() {
    doBloco = new Map(); if (!$("r_variar").checked) return 0;
    try { const r = await jsxJson("mp_midiasDoBloco()"); for (const [c, seqs] of Object.entries(r.midias || {})) doBloco.set(norm(c), seqs); return r.nseq || 0; } catch (e) { return 0; }
  }
  const jaNoBloco = (c) => doBloco.has(norm(c));
  const TAMANHOS = { curto: { min: 2, max: 3.5 }, medio: { min: 2, max: 4.5 }, longo: { min: 3, max: 6 } };
  const dirTransc = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "transcricoes");
  let auto = []; // [{ini, fim, dur, texto, q, ops:[res], escolha, marcado}]

  // transcreve a V1/A1; se os clipes não mudaram desde a última vez, reaproveita
  function arqTransc(info, clipes) {
    const chave = require("crypto").createHash("md5").update(JSON.stringify([info.nome, clipes.map((x) => [x.midia, x.entrada, x.saida, x.inicio])])).digest("hex").slice(0, 12);
    fs.mkdirSync(dirTransc, { recursive: true });
    return path.join(dirTransc, chave + ".json");
  }
  async function falaDaSequencia(c) {
    const info = await jsxJson("mp_info()");
    const { clipes, fonte, semMidia } = await jsxJson("mp_clipes()");
    const arq = arqTransc(info, clipes);
    if (fs.existsSync(arq)) {
      let pal = []; try { pal = JSON.parse(fs.readFileSync(arq, "utf8")); } catch (e) {}
      if (pal.length && (pal[0].v === 3 || (pal[0].v === 2 && "chave" in pal[0]))) {   // v3 = silêncios longos transcritos à parte; v2 com "chave" = texto que você conferiu
       const antes = pal.length; pal = nucleo.tiraNaoFala(pal); if (pal.length < antes) { fs.writeFileSync(arq, JSON.stringify(pal)); log("Tirei " + (antes - pal.length) + " palavra(s) que não eram fala ([MÚSICA DE FUNDO] e parecidas)."); } log("Reaproveitando a transcrição de \"" + info.nome + "\" (os clipes da " + fonte + " não mudaram)"); return { info, arq, palavras: pal }; }
      const wavCortado = arq.replace(/\.json$/, ".wav");
      if (pal.length && fs.existsSync(wavCortado) && fs.existsSync(c.whisper)) {
        log("Refazendo a transcrição com o tempo por palavra mais preciso (DTW)…");
        const novas = await nucleo.transcreverClipe({ midia: wavCortado, entrada: 0, saida: 1e5, inicio: 0, fim: 1e5, nome: "áudio cortado" }, c, log);
        if (novas.length) { fs.writeFileSync(arq, JSON.stringify(novas)); return { info, arq, palavras: novas }; }
      }
      try { fs.unlinkSync(arq); } catch (e) {}   // transcrição vazia ou do jeito antigo: transcreve de novo
    }
    if (!fs.existsSync(c.whisper)) throw new Error("Não achei o whisper-cli em: " + c.whisper);
    log(clipes.length + " clipe(s) na " + fonte);
    let palavras = [];
    if (semMidia) {
      // nenhum clipe com arquivo direto (sequência aninhada, gráfico, mídia offline): exporta o áudio da sequência e transcreve
      const tipos = clipes.map((x) => (x.aninhada ? "sequência aninhada" : !x.midia ? "sem arquivo" : "arquivo não existe: " + x.midia));
      log("A " + fonte + " não tem arquivo de áudio direto (" + [...new Set(tipos)].join("; ") + "). Exportando o áudio da sequência pra transcrever…", "aviso");
      const ano = 2000 + (parseInt(String(info.versao), 10) || 25);
      const presets = ["Adobe Premiere Pro " + ano, "Adobe Media Encoder " + ano].map((d) => path.join("C:/Program Files/Adobe", d, "MediaIO/systempresets/3F3F3F3F_57415645/Waveform Audio 48kHz 16-bit.epr"));
      const preset = presets.find((p) => fs.existsSync(p));
      if (!preset) throw new Error("Não achei a predefinição de áudio WAV do Premiere " + ano + ".");
      const wav = arq.replace(/\.json$/, "-mix.wav");
      await jsxJson("mp_exportarAudioSeq(" + str(wav.replace(/\//g, "\\")) + ", " + str(preset.replace(/\//g, "\\")) + ")");
      palavras = await nucleo.transcreverClipe({ midia: wav, entrada: 0, saida: info.duracao, inicio: 0, fim: info.duracao, nome: "áudio da sequência" }, c, log);
    } else {
      for (const [i, cl] of clipes.entries()) {
        if (!cl.midia || !fs.existsSync(cl.midia)) { log("  clipe " + (i + 1) + ": " + (cl.aninhada ? "sequência aninhada" : cl.midia ? "arquivo não existe (" + cl.midia + ")" : "sem arquivo") + ", pulei", "aviso"); continue; }
        log("Clipe " + (i + 1) + "/" + clipes.length + ": " + cl.nome);
        palavras = palavras.concat(await nucleo.transcreverClipe(cl, c, log));
      }
    }
    palavras = palavras.filter((p, k) => !(k > 0 && palavras[k - 1].bruto === p.bruto && palavras[k - 1].t === p.t));
    if (palavras.length) fs.writeFileSync(arq, JSON.stringify(palavras));   // nunca guarda transcrição vazia
    else log("Não achei fala nenhuma pra transcrever.", "aviso");
    return { info, arq, palavras };
  }

  const evitarRe = () => { const t = $("r_evitar").value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean); return (p) => t.some((x) => p.toLowerCase().includes(x)); };
  async function opcoesPara(tr, usados, n = 40) {
    const ev = evitarRe();
    const r = await pedir({ cmd: "buscar", q: tr.q, n, tipo: "video", maxdur: 60, semTexto: $("r_semtexto").checked, soHomensIdosos: $("mx_homens").checked, semProduto: $("r_semproduto").checked });
    const ok = r.resultados.filter((x) => !ev(x.caminho) && (x.duracao || 0) >= tr.dur + 0.2);
    tr.n = n; tr.fim = r.resultados.length < n;   // fim = o índice não tem mais nada pra essa busca
    // pasta preferida (do dicionário de ideias) sobe na lista, sem esconder o resto
    const pf = (tr.pasta || "").toLowerCase(), daPasta = (x) => pf && x.caminho.toLowerCase().includes(pf);
    const ord = pf ? [...ok.filter(daPasta), ...ok.filter((x) => !daPasta(x))] : ok;
    const livre = (x) => !usados.has(x.caminho) && !jaNoBloco(x.caminho);   // o que já está nas variações do bloco vai pro fim da lista
    return [...ord.filter(livre), ...ord.filter((x) => !livre(x))];
  }
  const iniDo = (op, dur) => Math.max(0, Math.min(1.0, ((op.duracao || dur) - dur) / 3));

  // 🔗 cenas emendadas: tr.liga = esta cena continua o vídeo da cena de cima (um clipe só cobrindo as duas, sem corte)
  const fimTr = (x) => x.ini + x.dur;   // (tr.fim é usado pela busca como "acabaram os resultados")
  const cabecaDe = (i) => { while (i > 0 && auto[i].liga) i--; return i; };
  const membrosDe = (h) => { const m = [auto[h]]; for (let k = h + 1; k < auto.length && auto[k].liga; k++) m.push(auto[k]); return m; };
  const grupoDe = (tr) => membrosDe(cabecaDe(auto.indexOf(tr)));
  function escolheNoGrupo(tr, op) { for (const x of grupoDe(tr)) { x.escolha = op; x.marcado = true; } }
  function marcaGrupo(tr, on) { for (const x of grupoDe(tr)) x.marcado = on; }
  function ligar(i, on) {
    const tr = auto[i]; if (!tr || i <= 0) return;
    if (on) {
      const cab = auto[cabecaDe(i - 1)];
      const op = cab.marcado && cab.escolha ? cab.escolha : tr.escolha || cab.escolha;   // vale o vídeo de cima; se a de cima estava desligada, vale o de baixo
      tr.liga = true; if (op) escolheNoGrupo(tr, op); else marcaGrupo(tr, true);
    } else {
      tr.liga = false;
      const pad = tr.ops.find((o) => o.caminho === tr.padrao) || tr.ops[0] || null;
      for (const x of membrosDe(i)) x.escolha = pad;
    }
  }
  // blocos que viram clipe na timeline: cada grupo emendado vira UM b-roll, do começo da 1ª cena ao fim da última
  function blocosBroll() {
    const out = [];
    auto.forEach((tr, h) => {
      if ((h > 0 && tr.liga) || !tr.marcado || !tr.escolha) return;
      const g = membrosDe(h), quer = +(fimTr(g[g.length - 1]) - tr.ini).toFixed(3), tem = tr.escolha.duracao || quer;
      out.push({ tr, g, ini: tr.ini, dur: Math.min(quer, tem), quer, curto: tem < quer - 0.05 });
    });
    return out;
  }
  function botaoLiga(i, redesenha) {
    const tr = auto[i], b = document.createElement("button");
    b.className = "liga" + (tr.liga ? " on" : ""); b.textContent = "🔗";
    b.title = tr.liga ? "Desemendar: esta cena volta a ter um vídeo próprio" : "Emendar com a cena de cima: o mesmo vídeo continua rodando (um corte a menos)";
    b.addEventListener("click", (e) => { e.stopPropagation(); ligar(i, !tr.liga); redesenha(); });
    return b;
  }
  function avisoGrupo(i) {
    if (auto[i].liga) return { txt: "🔗 continua o vídeo da cena de cima · clique numa miniatura pra trocar o vídeo do grupo todo", curto: false };
    const g = membrosDe(i); if (g.length < 2) return null;
    const quer = fimTr(g[g.length - 1]) - auto[i].ini, tem = auto[i].escolha ? auto[i].escolha.duracao || quer : quer;
    if (tem < quer - 0.05) return { txt: "⚠ este vídeo tem " + tem.toFixed(1) + " s e as " + g.length + " cenas emendadas pedem " + quer.toFixed(1) + " s: o fim fica sem b-roll. Escolha um vídeo mais longo.", curto: true };
    return { txt: "🔗 um vídeo só cobre " + g.length + " cenas (" + quer.toFixed(1) + " s)", curto: false };
  }

  function desenhaAuto() {
    const box = $("r_lista"); box.innerHTML = "";
    $("r_acoes").style.display = auto.length ? "flex" : "none";
    auto.forEach((tr, i) => {
      const emGrupo = tr.liga || (auto[i + 1] && auto[i + 1].liga);
      const d = document.createElement("div"); d.className = "trecho" + (tr.marcado ? "" : " off") + (tr.liga ? " ligada" : "") + (emGrupo ? " grupo" : "");
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = tr.marcado;
      cb.addEventListener("change", () => { if (emGrupo) { marcaGrupo(tr, cb.checked); redesenhaTudo(); } else { tr.marcado = cb.checked; d.classList.toggle("off", !cb.checked); } });
      const corpo = document.createElement("div"); corpo.className = "corpo";
      const fala = document.createElement("div"); fala.className = "fala"; fala.title = "Clique pra levar a agulha até aqui";
      const b = document.createElement("b"); b.textContent = `${tr.ini.toFixed(1)}s · ${tr.dur.toFixed(1)}s`; fala.appendChild(b); fala.appendChild(document.createTextNode(tr.texto));
      fala.addEventListener("click", () => jsx(`mp_irPara(${tr.ini})`));
      const q = document.createElement("input"); q.className = "q" + (tr.ideia ? " ideia" : ""); q.value = tr.q; q.title = "Busca usada. Edite e aperte Enter pra buscar de novo.";
      q.addEventListener("keydown", (e) => { if (e.key !== "Enter") return; tarefa("Buscar de novo", async () => {
        tr.q = q.value.trim(); const usados = new Set(auto.filter((x, k) => k !== i && x.escolha).map((x) => x.escolha.caminho));
        tr.ops = await opcoesPara(tr, usados); tr.ver = 6; tr.escolha = tr.ops[0] || null; tr.padrao = tr.escolha ? tr.escolha.caminho : null; if (emGrupo && tr.escolha) escolheNoGrupo(tr, tr.escolha); desenhaAuto(); log(`Trecho ${tr.ini.toFixed(1)}s: ${tr.ops.length} opções pra "${tr.q}"`);
      }); });
      const ops = document.createElement("div"); ops.className = "ops";
      if (!tr.ops.length) { const v = document.createElement("div"); v.className = "vazio"; v.textContent = "Nada bom achado. Mude a busca acima."; ops.appendChild(v); }
      const ver = tr.ops.slice(0, tr.ver || 6);
      const ehEsc = (op) => tr.escolha && (tr.escolha === op || tr.escolha.caminho === op.caminho);   // na cena emendada o vídeo vem da cena de cima
      if (tr.escolha && !ver.some(ehEsc)) ver.unshift(tr.escolha);
      for (const op of ver) {
        const o = document.createElement("div"); o.className = "op" + (ehEsc(op) ? " sel" : ""); o.title = op.caminho;
        o.addEventListener("click", () => { escolheNoGrupo(tr, op); redesenhaTudo(); });
        const du = document.createElement("span"); du.textContent = Math.round(op.duracao || 0) + "s";
        const qo = quadroScrub(op); selos(qo, op, true); o.appendChild(qo); o.appendChild(du); ops.appendChild(o);
      }
      if (tr.ops.length > (tr.ver || 6) || (!tr.fim && tr.ops.length)) {
        const mais = document.createElement("div"); mais.className = "op mais"; mais.textContent = "➕ mais"; mais.title = "Mostrar outros vídeos pra esta busca";
        mais.title = "Abrir a galeria com todas as opções deste trecho";
        mais.addEventListener("click", () => abrirGaleria(tr));
        ops.appendChild(mais);
      }
      corpo.appendChild(fala); corpo.appendChild(q);
      const av = avisoGrupo(i); if (av) { const a = document.createElement("div"); a.className = "avisoGrupo" + (av.curto ? " curto" : ""); a.textContent = av.txt; corpo.appendChild(a); }
      corpo.appendChild(ops);
      d.appendChild(cb); d.appendChild(corpo);
      if (i > 0) d.appendChild(botaoLiga(i, redesenhaTudo));
      box.appendChild(d);
    });
  }

  // ---------- galeria de b-roll (abre no "➕ mais") ----------
  let galTr = null, galVideo = null;
  const pastaDe = (p) => { const partes = String(p).split(/[\\/]/); return partes.slice(-2, -1)[0] || ""; };
  function paraVideo() { if (galVideo) { try { galVideo.pause(); galVideo.removeAttribute("src"); galVideo.load(); galVideo.remove(); } catch (e) {} galVideo = null; } }
  function redesenhaTudo() { desenhaAuto(); if (montarPend && $("mx_planoBox").style.display !== "none") tarefa("Atualizar plano", desenhaPlano); }
  function fecharGaleria() { paraVideo(); $("galeria").style.display = "none"; galTr = null; desenhaAuto(); if (montarPend && $("mx_planoBox").style.display !== "none") tarefa("Atualizar plano", desenhaPlano); }
  function desenhaGaleria() {
    const tr = galTr; if (!tr) return;
    const grade = $("g_grade"); paraVideo(); grade.innerHTML = "";
    const grp = grupoDe(tr), usados = new Set(auto.filter((x) => !grp.includes(x) && x.escolha && x.marcado).map((x) => x.escolha.caminho));
    $("g_fala").innerHTML = ""; const b = document.createElement("b"); b.textContent = tr.ini.toFixed(1) + "s · " + tr.dur.toFixed(1) + "s"; $("g_fala").appendChild(b); $("g_fala").appendChild(document.createTextNode(tr.texto));
    $("g_info").textContent = tr.ops.length + " opção(ões) · passe o mouse pra ver o vídeo · clique pra escolher" + (tr.fim ? " · não tem mais nada pra essa busca" : "");
    $("g_mais").style.display = tr.fim || (tr.n || 40) >= 200 ? "none" : "block";
    for (const op of tr.ops) {
      const d = document.createElement("div"); d.className = "gop" + (tr.escolha === op ? " sel" : ""); d.title = op.caminho;
      const q = quadroScrub(op);
      const du = document.createElement("span"); du.className = "dur"; du.textContent = Math.round(op.duracao || 0) + "s"; q.appendChild(du);
      if (usados.has(op.caminho)) usadosSeq.add(norm(op.caminho));
      selos(q, op); botaoEtq(q, op);
      const nm = document.createElement("div"); nm.className = "nome"; nm.textContent = pastaDe(op.caminho) + " / " + op.caminho.split(/[\\/]/).pop();
      d.appendChild(q); d.appendChild(nm);
      d.addEventListener("click", () => { escolheNoGrupo(tr, op); log(`Trecho ${tr.ini.toFixed(1)}s: escolhido ${op.caminho.split(/[\\/]/).pop()}`, "ok"); fecharGaleria(); });
      grade.appendChild(d);
    }
  }
  async function galeriaBuscar(n) {
    const tr = galTr; if (!tr) return;
    const rolagem = $("g_grade").scrollTop;
    const grp = grupoDe(tr), usados = new Set(auto.filter((x) => !grp.includes(x) && x.escolha && x.marcado).map((x) => x.escolha.caminho));
    tr.ops = await opcoesPara(tr, usados, n);
    if (!tr.escolha || !tr.ops.includes(tr.escolha)) { const e = tr.escolha && tr.ops.find((o) => o.caminho === tr.escolha.caminho); if (e) tr.escolha = e; }
    desenhaGaleria();
    $("g_grade").scrollTop = rolagem;
  }
  function abrirGaleria(tr) {
    atualizaUsadosSeq().then(() => { if (galTr === tr) desenhaGaleria(); });
    galTr = tr; $("g_q").value = tr.q; $("galeria").style.display = "flex"; desenhaGaleria();
    if ((tr.n || 40) < 60 && !tr.fim) tarefa("Galeria de b-roll", () => galeriaBuscar(60));
  }
  $("g_fechar").addEventListener("click", fecharGaleria);
  tamanhoMini("g_tam", "g_grade", 190);
  tamanhoMini("b_tam", "b_res", 160);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && galTr) fecharGaleria(); });
  const galNovaBusca = () => { if (!galTr) return; galTr.q = $("g_q").value.trim(); galTr.n = 0; galTr.fim = false; tarefa("Buscar na galeria", () => galeriaBuscar(60)); };
  $("g_buscar").addEventListener("click", galNovaBusca);
  $("g_q").addEventListener("keydown", (e) => { if (e.key === "Enter") galNovaBusca(); });
  $("g_mais").addEventListener("click", () => { if (galTr) tarefa("Mais opções", () => galeriaBuscar(Math.min(200, (galTr.n || 60) * 2))); });

  (function () { try { const o = JSON.parse(localStorage.getItem("meupainel_rcor") || "{}"); if (o.on != null) $("r_cor_on").checked = o.on; if (o.modo) $("r_cor_modo").value = o.modo; if (o.cor != null) $("r_cor").value = o.cor; if (o.tri) $("r_cor_tri").value = o.tri; } catch (e) {} })();
  const pintaRcor = () => { const o = $("r_cor").selectedOptions[0]; $("r_cor").style.color = o ? o.style.color : ""; };
  for (const k of ["r_cor_on", "r_cor_modo", "r_cor", "r_cor_tri"]) $(k).addEventListener("change", () => { pintaRcor(); try { localStorage.setItem("meupainel_rcor", JSON.stringify({ on: $("r_cor_on").checked, modo: $("r_cor_modo").value, cor: $("r_cor").value, tri: $("r_cor_tri").value })); } catch (e) {} });
  pintaRcor();

  const fazSugerirBroll = async () => {
    const c = cfg();
    const { info, palavras } = await falaDaSequencia(c);
    if (!palavras.length) throw new Error("Não achei fala na V1/A1.");
    let trechos = nucleo.trechosBroll(palavras, TAMANHOS[$("r_tam").value] || TAMANHOS.medio);
    // cada trecho vai até o começo do próximo (sem buraquinho entre um b-roll e outro); o último vai até o fim
    trechos.forEach((t, k) => {
      const prox = trechos[k + 1];
      t.fim = prox ? (prox.ini - t.fim < 1.2 ? prox.ini : t.fim + 0.3) : Math.max(t.fim, Math.min(info.duracao || t.fim, t.fim + 1.5));
      t.dur = +(t.fim - t.ini).toFixed(3);
    });
    // só onde o rótulo da fala for (ou não for) a cor escolhida
    if ($("r_cor_on").checked) {
      const corN = parseInt($("r_cor").value, 10), fora = $("r_cor_modo").value === "fora", tv = $("r_cor_tri").value;
      const rc = await clipesDaCor(-99, tv[0], parseInt(tv.slice(1), 10) || 0);
      const perm = rc.todos.filter((c) => (fora ? c.rot !== corN : c.rot === corN)).map((c) => [c.inicio, c.fim]);
      const antes = trechos.length;
      trechos = nucleo.limitarTrechos(trechos, perm, 1.0);
      const nomeCor = (typeof CORES_ROT !== "undefined" && CORES_ROT[corN]) || ("cor " + corN);
      log((fora ? "Fora do " : "Só no ") + nomeCor + " (" + rc.fonte + "): " + trechos.length + " de " + antes + " trechos ficaram" + (trechos.some((t) => t.cortado) ? " (alguns encurtados pra caber)" : "") + ".");
      if (!trechos.length) throw new Error("Nenhum trecho ficou dentro da cor escolhida. Confira a cor e a trilha (o 🔍 da aba Exportar mostra as cores usadas).");
    }
    log(`${palavras.length} palavras → ${trechos.length} trechos. Buscando b-rolls…`);
    if (!srv) log("Carregando a IA de busca (só na primeira vez, uns segundos)…");
    const freq = parseInt($("r_freq").value, 10) || 1, usados = new Set();
    const ideias = nucleo.lerIdeias(c.ideias); if (ideias.length) log(`${ideias.length} ideia(s) no dicionário de b-roll`);
    let ant = ""; auto = []; await atualizaUsadosSeq();
    const nBloco = await atualizaBloco(); if (doBloco.size) log(`🔁 ${doBloco.size} b-roll(s) já usados em ${nBloco} outra(s) sequência(s) do projeto ficam de fora`);
    // 🧠 o Qwen local lê o roteiro inteiro e escreve uma cena filmável pra cada trecho (sem Ollama: busca pelas palavras, como antes)
    let vis = [];
    try {
      const t0 = Date.now(); log("🧠 Qwen lendo o roteiro e escrevendo a cena de cada trecho…");
      vis = await nucleo.buscasVisuais(trechos, { publico: $("mx_homens") && $("mx_homens").checked ? "homem idoso" : "" }, (k, n) => log("  " + k + "/" + n + " trechos", "fraco"));
      log("🧠 " + vis.filter(Boolean).length + " de " + trechos.length + " buscas escritas pela IA (" + Math.round((Date.now() - t0) / 1000) + " s). Dá pra editar qualquer uma na lista.", "ok");
    } catch (e) { log("🧠 IA do roteiro indisponível (" + String(e.message || e).slice(0, 100) + "): buscando pelas palavras da fala. Abra o Ollama pra usar.", "aviso"); }
    for (const [i, t] of trechos.entries()) {
      const base = nucleo.consultaDe(t.texto), ideia = vis[i] ? null : nucleo.ideiaPara(t.texto, ideias, i);
      const q = vis[i] || (ideia ? ideia.q : (base.split(" ").length < 3 ? (ant + " " + base).trim() : base)); ant = base;   // IA do roteiro > dicionário de ideias > frase > contexto da anterior
      const tr = { ...t, q, ideia: !!ideia, ia: !!vis[i], pasta: ideia ? ideia.pasta : "", marcado: i % freq === 0 && t.ini >= 1.5, ops: [], escolha: null, ver: 6 };   // o começo mostra o rosto de quem fala
      tr.ops = await opcoesPara(tr, usados); tr.escolha = tr.ops.find((o) => !usados.has(o.caminho) && !jaNoBloco(o.caminho)) || tr.ops.find((o) => !usados.has(o.caminho)) || tr.ops[0] || null;
      tr.padrao = tr.escolha ? tr.escolha.caminho : null;
      if (tr.escolha && tr.marcado) usados.add(tr.escolha.caminho);
      auto.push(tr);
    }
    // 🔤 b-roll com texto escrito na imagem (letreiro, legenda, título) sai: troca pela próxima opção limpa (OCR do Windows)
    try {
      const comTexto = new Set(); let trocados = 0;
      for (let rodada = 0; rodada < 6; rodada++) {
        const alvo = auto.filter((t) => t.marcado && t.escolha && !t.escolha.semTextoOk);
        if (!alvo.length) break;
        if (rodada === 0) log("Lendo se os b-rolls escolhidos têm texto escrito na imagem…");
        const r = await nucleo.textoNoVideo(alvo.map((t) => t.escolha.caminho), cfg());
        for (const t of alvo) {
          const x = r[t.escolha.caminho];
          if (!x || (!x.tem && !(x.verde > 0.3))) { t.escolha.semTextoOk = true; continue; }
          comTexto.add(t.escolha.caminho); usados.delete(t.escolha.caminho);
          const nova = t.ops.find((o) => !usados.has(o.caminho) && !comTexto.has(o.caminho) && !jaNoBloco(o.caminho) && o.caminho !== t.escolha.caminho);
          if (nova) { t.escolha = nova; t.padrao = nova.caminho; usados.add(nova.caminho); trocados++; }
          else { t.marcado = false; t.escolha = null; }
        }
      }
      // o que não deu pra conferir (acabaram as rodadas) não entra
      for (const t of auto) if (t.marcado && t.escolha && !t.escolha.semTextoOk) { t.marcado = false; t.escolha = null; }
      if (comTexto.size) log("🔤 " + comTexto.size + " b-roll(s) com texto na imagem ou fundo verde ficaram de fora" + (trocados ? " (" + trocados + " troca(s) por outro limpo)" : "") + ".");
    } catch (e) { log("Não consegui ler o texto dos b-rolls (" + e.message + "); segui sem essa checagem.", "aviso"); }
    desenhaAuto(); $("caixaAuto").open = true;
    log(`Pronto: ${auto.filter((x) => x.marcado).length} trechos marcados em "${info.nome}". Revise e clique em "Colocar os marcados".`, "ok");
  };
  $("bAuto").addEventListener("click", () => tarefa("B-roll automático pela fala", fazSugerirBroll));

  $("bAutoNada").addEventListener("click", () => { auto.forEach((t) => (t.marcado = false)); desenhaAuto(); });
  const fazColocarBroll = async () => {
    const infoQ = await jsxJson("mp_info()"), cQ = cfg();
    const blocos = blocosBroll();
    const lista = blocos.map(({ tr: t, dur }) => ({ arquivo: t.escolha.caminho, t: t.ini, dur, ini: iniDo(t.escolha, dur), escala: nucleo.escalaCobre(nucleo.dimensoesVideo(t.escolha.caminho, cQ), infoQ.largura, infoQ.altura) }));
    if (!lista.length) throw new Error("Nenhum trecho marcado com b-roll escolhido.");
    const emendas = blocos.filter((b) => b.g.length > 1);
    if (emendas.length) log("🔗 " + emendas.length + " grupo(s) de cenas emendadas: " + emendas.map((b) => fmt(b.ini) + " (" + b.g.length + " cenas, " + b.dur.toFixed(1) + " s)").join(" · ") + ".");
    for (const b of blocos.filter((x) => x.curto)) log("  ⚠ " + fmt(b.ini) + ": o vídeo tem " + b.dur.toFixed(1) + " s e as cenas emendadas pediam " + b.quer.toFixed(1) + " s; o fim fica sem b-roll.", "aviso");
    // sem avatar piscando: b-roll que começa/termina a menos de 0,5 s de um corte da V1 estica até o corte
    try {
      const mp = await jsxJson("mp_mapaTimeline()"), cortes = (mp.video || []).filter((v) => v.tr === 0 && !v.extra).flatMap((v) => [v.ini, v.fim]);
      const g = nucleo.grudaNosCortes(lista, cortes); lista.length = 0; lista.push(...g);
      const n = g.filter((x) => x.grudou).length; if (n) log(n + " b-roll(s) esticado(s) até o corte do avatar (sem pedacinho piscando).");
    } catch (e) {}
    const tri = parseInt($("r_trilha").value, 10);
    log(`Colocando ${lista.length} b-roll(s) na V${tri + 1}…`);
    const r = await jsxJson(`mp_colocarBrolls(${str(JSON.stringify(lista))}, ${tri})`);
    log(`Pronto: ${r.colocados} b-roll(s) na V${r.trilha}${r.pulados ? `, ${r.pulados} pulado(s) porque já tinha clipe ali` : ""} (bin "B-roll automático")`, "ok");
    if (r.audioTirado) log(`Tirei o áudio que veio junto com os b-rolls (${r.audioTirado}) e recoloquei ${r.restaurados} áudio(s) que ele tinha apagado.`, "aviso");
    for (const e of r.erros || []) log("  " + e, "aviso");
    {
      const feitos = blocosBroll().map((b) => b.tr), itens = [];
      let trocas = 0;
      for (const t of feitos) {
        const trocou = t.padrao && t.escolha.caminho !== t.padrao;
        // só aprende o que VOCÊ trocou: gravar a sugestão automática fazia ela voltar sempre (vídeos "coringa")
        if (trocou) {
          itens.push({ caminho: t.escolha.caminho, q: t.q, w: 1 });
          trocas++;
          const i = t.ops.findIndex((o) => o.caminho === t.escolha.caminho);
          for (const o of t.ops.slice(0, Math.min(Math.max(i, 0), 3))) if (o.caminho !== t.escolha.caminho) itens.push({ caminho: o.caminho, q: t.q, w: -0.25 });
        }
      }
      if (itens.length) await aprende(itens, "✨ Aprendi com " + trocas + " troca(s) suas. As próximas buscas parecidas já vêm com elas no topo.");
      registraUso(feitos.map((t) => t.escolha.caminho));
    }
    // whoosh na entrada de cada b-roll (na trilha dos SFX)
    const c = cfg(), whoosh = path.join(c.pastaSfx || "", "whoosh-entra.wav");
    if ($("r_whoosh").checked && (r.tempos || []).length) {
      if (!fs.existsSync(whoosh)) log("Não achei whoosh-entra.wav na pasta dos SFX; pulei os whooshes.", "aviso");
      else { const ws = await prepLista(r.tempos.map((t) => ({ arquivo: whoosh, t: Math.max(0, t - 0.12) })), c); const rw = await jsxJson(`mp_inserir(${str(JSON.stringify(ws))}, ${c.trilha}, "SFX", true)`); log(`${rw.inseridos} whoosh(es) na A${c.trilha + 1}`, "ok"); }
    }
  };
  $("bAutoColocar").addEventListener("click", () => tarefa("Colocar b-rolls automáticos", fazColocarBroll));

  // ---------- 🎵 música e efeitos sonoros ----------
  (function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_audio") || "{}"); } catch (e) {}
    if (s.a_tipo != null) $("a_tipo").value = s.a_tipo; if (s.a_trilha != null) $("a_trilha").value = s.a_trilha; })();
  for (const k of ["a_tipo", "a_trilha"]) $(k).addEventListener("change", () => { try { localStorage.setItem("meupainel_audio", JSON.stringify({ a_tipo: $("a_tipo").value, a_trilha: $("a_trilha").value })); } catch (e) {} });
  const ouvir = $("ouvir"); let tocandoEl = null;
  const fmtDur = (s) => (s >= 60 ? Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0") : s.toFixed(1) + "s");
  function desenhaAudio(lista) {
    const box = $("a_res"); box.innerHTML = "";
    if (!lista.length) { box.innerHTML = '<span class="fraco">Nada encontrado.</span>'; return; }
    for (const r of lista) {
      const linha = document.createElement("div"); linha.className = "faixa"; linha.title = r.caminho;
      const play = document.createElement("button"); play.textContent = "▶";
      const txt = document.createElement("div"); txt.className = "txt";
      const nome = document.createElement("div"); nome.className = "nome"; nome.textContent = r.caminho.split(/[\\/]/).pop();
      const tags = document.createElement("div"); tags.className = "tags";
      tags.textContent = [fmtDur(r.duracao || 0), r.bpm ? r.bpm + " BPM" : "", (r.generos || []).join(", "), (r.climas || []).join(", "), (r.instrumentos || []).join(", ")].filter(Boolean).join(" · ");
      const add = document.createElement("button"); add.textContent = "➕"; add.title = "Colocar na agulha";
      txt.appendChild(nome); txt.appendChild(tags); linha.appendChild(play); linha.appendChild(txt); linha.appendChild(add);
      play.addEventListener("click", () => {
        if (tocandoEl === linha && !ouvir.paused) { ouvir.pause(); play.textContent = "▶"; linha.classList.remove("tocando"); return; }
        if (tocandoEl) { tocandoEl.classList.remove("tocando"); tocandoEl.querySelector("button").textContent = "▶"; }
        ouvir.src = urlArq(r.caminho); tocandoEl = linha; linha.classList.add("tocando"); play.textContent = "⏸";
        ouvir.onloadedmetadata = () => { if ((r.duracao || 0) > 20) ouvir.currentTime = r.duracao * 0.3; };
        ouvir.onended = () => { play.textContent = "▶"; linha.classList.remove("tocando"); };
        ouvir.play().catch((e) => log("Não consegui tocar: " + e.message, "aviso"));
      });
      add.addEventListener("click", () => tarefa("Colocar áudio", async () => {
        const tri = parseInt($("a_trilha").value, 10);
        const res = await jsxJson(`mp_inserirAudio(${str(r.caminho)}, ${tri}, ${str(r.tipo === "efeito" ? "SFX" : "Música e SFX")})`);
        linha.classList.add("ok"); log(`Áudio na A${res.trilha} em ${res.t.toFixed(2)} s: ${r.caminho.split(/[\\/]/).pop()}`, "ok");
      }));
      box.appendChild(linha);
    }
  }
  const buscarAudio = () => tarefa("Buscar música/SFX", async () => {
    const q = $("a_busca").value.trim(); if (!q) { log("Digite o que você procura.", "aviso"); return; }
    const ini = Date.now(); if (!srv) log("Carregando a IA de busca (só na primeira vez)…");
    const r = await pedir({ cmd: "buscar_audio", q, n: 30, tipo: $("a_tipo").value || null });
    $("a_info").textContent = r.traducao && r.traducao.toLowerCase() !== q.toLowerCase() ? `entendi como: "${r.traducao}"` : "";
    desenhaAudio(r.resultados); log(`"${q}": ${r.resultados.length} áudios em ${((Date.now() - ini) / 1000).toFixed(1)} s`);
  });
  $("bBuscarAudio").addEventListener("click", buscarAudio);
  $("a_busca").addEventListener("keydown", (e) => { if (e.key === "Enter") buscarAudio(); });

  $("bEsquecer").addEventListener("click", () => tarefa("Esquecer transcrições", async () => {
    let n = 0; if (fs.existsSync(dirTransc)) for (const f of fs.readdirSync(dirTransc)) if (/\.(json|wav)$/.test(f)) { fs.unlinkSync(path.join(dirTransc, f)); if (f.endsWith(".json")) n++; }
    log(`${n} transcrição(ões) guardada(s) apagada(s). A próxima ação transcreve de novo.`, "ok");
  }));

  // ---------- ✂️ corte de silêncio e de takes repetidos ----------
  const K_CAMPOS = ["k_limiar", "k_folga", "k_takes", "k_marcas"];
  (function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_corte") || "{}"); } catch (e) {}
    for (const k of K_CAMPOS) if (s[k] != null) { if ($(k).type === "checkbox") $(k).checked = s[k]; else $(k).value = s[k]; } })();
  for (const k of K_CAMPOS) $(k).addEventListener("change", () => { const s = {}; for (const x of K_CAMPOS) s[x] = $(x).type === "checkbox" ? $(x).checked : $(x).value; try { localStorage.setItem("meupainel_corte", JSON.stringify(s)); } catch (e) {} });
  let corte = null; // { palavras, clipes, desligados, plano }
  const fmt = (x) => (x >= 60 ? Math.floor(x / 60) + ":" + String(Math.round(x % 60)).padStart(2, "0") : x.toFixed(1) + " s");
  function opcoesCorte() { return { limiar: parseFloat($("k_limiar").value) || 0.45, folga: parseFloat($("k_folga").value) || 0.12, takes: $("k_takes").checked, desligados: corte ? corte.desligados : [], silencios: corte ? corte.silencios : [], blocos: corte ? corte.blocos : null, marcas: corte && $("k_marcas").checked ? corte.marcas : [] }; }
  function desenhaCorte() {
    const box = $("k_res"); box.innerHTML = "";
    if (!corte) return;
    const p = corte.plano = nucleo.planoDeCorte(corte.palavras, corte.clipes, opcoesCorte());
    const resumo = document.createElement("div"); resumo.className = "resumo";
    resumo.textContent = fmt(p.durAntes) + " → " + fmt(p.durDepois) + " (tira " + fmt(p.durAntes - p.durDepois) + ") · " + p.manter.length + " pedaços · " + p.tiradas.length + " take(s) repetido(s)";
    box.appendChild(resumo);
    const todos = corte.blocos.length;
    if ($("k_takes").checked && !corte.comTakes) { const t = document.createElement("small"); t.className = "desc"; t.textContent = "Pra achar takes repetidos, clique em Analisar de novo com a caixinha marcada."; box.appendChild(t); }
    const candidatos = $("k_takes").checked ? nucleo.planoDeCorte(corte.palavras, corte.clipes, Object.assign({}, opcoesCorte(), { desligados: [] })).tiradas : [];
    if (candidatos.length) { const t = document.createElement("small"); t.className = "desc"; t.textContent = "Takes que vão sair (de " + todos + " frases). Desmarque o que deve ficar; clique no texto pra ir até ele na linha do tempo."; box.appendChild(t); }
    for (const tk of candidatos) {
      const d = document.createElement("label"); d.className = "check take";
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !corte.desligados.includes(tk.id);
      cb.addEventListener("change", () => { corte.desligados = cb.checked ? corte.desligados.filter((x) => x !== tk.id) : corte.desligados.concat([tk.id]); desenhaCorte(); });
      const sp = document.createElement("span"); sp.textContent = tk.t.toFixed(1) + "s  " + tk.texto; sp.addEventListener("click", (e) => { e.preventDefault(); jsx("mp_irPara(" + tk.t + ")"); });
      d.appendChild(cb); d.appendChild(sp); box.appendChild(d);
    }
    $("bCortar").style.display = "block";
  }
  for (const k of K_CAMPOS) $(k).addEventListener("change", desenhaCorte);
  const fazAnalisarCorte = async () => {
    const c = cfg();
    const { info, palavras } = await falaDaSequencia(c);
    const { clipes, fonte, semMidia } = await jsxJson("mp_clipes()");
    if (semMidia) throw new Error("O corte precisa da fala como arquivo na A1 ou na V1 (não funciona com sequência aninhada). Abra a sequência de dentro e corte lá.");
    if (!palavras.length) throw new Error("Não achei fala na V1/A1.");
    // o silêncio é medido no áudio (o whisper estica as palavras por cima das pausas)
    // e cada pedaço de fala entre pausas é transcrito separado, pra achar takes repetidos
    let silencios = [], blocos = [];
    for (const [i, cl] of clipes.entries()) {
      if (!cl.midia || !fs.existsSync(cl.midia)) continue;
      const sil = await nucleo.detectarSilencios(cl, c);
      silencios = silencios.concat(sil);
      if ($("k_takes").checked) { log(`Clipe ${i + 1}/${clipes.length}: ${sil.length} pausa(s) medidas; transcrevendo os pedaços de fala pra achar takes…`); blocos = blocos.concat(await nucleo.transcreverBlocos(cl, sil, c)); }
      else log(`Clipe ${i + 1}/${clipes.length}: ${sil.length} pausa(s) medidas`);
    }
    const marcas = nucleo.marcasDeSecao(palavras);
    if (marcas.length) log(marcas.length + " marcação(ões) falada(s): " + marcas.map((m) => m.secao + " em " + fmt(m.t)).join(", ") + ($("k_marcas").checked ? " (saem no corte)" : ""));
    corte = { info, palavras, clipes, fonte, silencios, blocos, marcas, comTakes: $("k_takes").checked, desligados: [] }; desenhaCorte();
    log("Análise pronta: " + $("k_res").firstChild.textContent, "ok");
  };
  $("bCorteAnalisar").addEventListener("click", () => tarefa("Analisar silêncios e takes", fazAnalisarCorte));
  const fazCortar = async () => {
    if (!corte || !corte.plano) throw new Error("Clique em Analisar primeiro.");
    const p = corte.plano, marcasCorte = corte.marcas || [];
    const fps = (await jsxJson("mp_info()")).fps || 30, q = (x) => Math.round(x * fps) / fps;
    p.manter = p.manter.map((m) => ({ ...m, ini: q(m.ini), fim: q(m.fim) })).filter((m) => m.fim > m.ini);
    // vários criativos na mesma sequência: cada um é cortado por dentro e continua separado dos outros
    p.manter = nucleo.posicionarPedacos(p.manter, corte.clipes, { fps });
    const nBlocos = nucleo.blocosDeClipes(corte.clipes).length;
    if (nBlocos > 1) log(nBlocos + " criativos separados por espaço vazio: cada um é cortado no seu lugar.");
    const r = await jsxJson("mp_sequenciaCortada(" + str(JSON.stringify(p.manter.map((m) => ({ clipe: m.clipe, ini: m.ini, fim: m.fim, t: m.t })))) + ", " + str(corte.fonte || "") + ")");
    log("Sequência \"" + r.nome + "\" criada: " + r.pedacos + " pedaços, " + fmt(r.duracao) + ". A original ficou intacta.", "ok");
    for (const e of r.erros || []) log("  " + e, "aviso");
    // monta o áudio já cortado (direto das mídias, pelos tempos do plano) e transcreve ele:
    // os tempos saem certos pra sequência nova e servem de guia pra trilha
    try {
      const c = cfg();
      const info = await jsxJson("mp_info()"); const { clipes } = await jsxJson("mp_clipes()");
      const arq = arqTransc(info, clipes), wav = arq.replace(/\.json$/, ".wav");
      const durTotal = await nucleo.audioDosPedacos(p.manter, corte.clipes, wav, c);
      log("Transcrevendo o áudio cortado (" + fmt(durTotal) + ")…");
      const novas = await nucleo.transcreverClipe({ midia: wav, entrada: 0, saida: durTotal, inicio: 0, fim: durTotal }, c, log);
      fs.writeFileSync(arq, JSON.stringify(novas));
      log("Sequência nova transcrita (" + novas.length + " palavras).", "ok");
      if (marcasCorte.length) {
        const secoes = marcasCorte.map((mk) => { const pc = p.manter.find((m) => m.t0 >= mk.f - 0.05); return pc ? { secao: mk.secao, t: pc.t } : null; }).filter(Boolean);
        fs.writeFileSync(arq.replace(/\.json$/, ".secoes.json"), JSON.stringify(secoes));
      }
    } catch (e) { log("Não consegui transcrever o áudio cortado (a próxima ação transcreve a sequência): " + e.message, "aviso"); }
    corte = null; $("k_res").innerHTML = ""; $("bCortar").style.display = "none";
  };
  $("bCortar").addEventListener("click", () => tarefa("Criar sequência cortada", fazCortar));

  // ---------- ⚡ primeiro corte ----------
  const P_CAMPOS = ["p_corte", "p_nivel", "p_sfx", "p_trilha", "p_musica", "p_vol", "p_atr", "p_leg", "p_broll", "p_revisar"];
  (function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_primeiro") || "{}"); } catch (e) {}
    for (const k of P_CAMPOS) if (s[k] != null) { if ($(k).type === "checkbox") $(k).checked = s[k]; else $(k).value = s[k]; } })();
  for (const k of P_CAMPOS) $(k).addEventListener("change", () => { const s = {}; for (const x of P_CAMPOS) s[x] = $(x).type === "checkbox" ? $(x).checked : $(x).value; try { localStorage.setItem("meupainel_primeiro", JSON.stringify(s)); } catch (e) {} });

  // trilha: busca no índice de áudio, faz o ducking com a voz da sequência e coloca em 0 s
  async function fazTrilha(c) {
    const info = await jsxJson("mp_info()");
    let { clipes } = await jsxJson("mp_clipes()");
    const vozCortada = arqTransc(info, clipes).replace(/\.json$/, ".wav");
    if (fs.existsSync(vozCortada)) clipes = [{ midia: vozCortada, entrada: 0, saida: info.duracao, inicio: 0, fim: info.duracao }];
    const q = $("p_musica").value.trim() || "trilha calma inspiradora";
    if (!srv) log("Carregando a IA de busca (só na primeira vez)…");
    const r = await pedir({ cmd: "buscar_audio", q, n: 15, tipo: "musica" });
    const lista = r.resultados.filter((x) => (x.duracao || 0) >= 20);
    const m = lista.find((x) => x.duracao >= info.duracao) || lista[0];
    if (!m) throw new Error("Não achei música pra \"" + q + "\".");
    log("Trilha: " + m.caminho.split(/[\\/]/).pop() + " (" + Math.round(m.duracao) + " s)");
    const raiz = info.projeto ? path.join(path.dirname(info.projeto), "MeuPainel-trilhas") : path.join(require("os").homedir(), "Documents", "MeuPainel-trilhas");
    fs.mkdirSync(raiz, { recursive: true });
    // a música vai numa trilha vazia, que não seja a A1 (voz) nem a trilha dos SFX
    const pedida = parseInt($("p_atr").value, 10);
    const { trilhas } = await jsxJson("mp_trilhasAudio()");
    const livre = (i) => i !== 0 && i !== c.trilha && trilhas[i] && trilhas[i].vazia;
    const tri = livre(pedida) ? pedida : (trilhas.find((x) => livre(x.i)) || {}).i;
    if (tri == null) throw new Error("Não tem trilha de áudio vazia pra música (sem contar a A1 e a dos SFX, A" + (c.trilha + 1) + "). Crie uma trilha de áudio e rode de novo.");
    if (tri !== pedida) log("A A" + (pedida + 1) + " " + (pedida === c.trilha ? "é a trilha dos SFX" : "não está vazia") + "; a música vai na A" + (tri + 1) + ".", "aviso");
    // um criativo por bloco de clipes da V1/A1 (separados por espaço vazio): cada um ganha a sua música
    const seqClipes = (await jsxJson("mp_clipes()")).clipes;
    const blocos = nucleo.blocosDeClipes(seqClipes);
    let abaixo = parseFloat($("p_vol").value); if (!(abaixo >= 6)) abaixo = 16;   // (valor antigo 0,22 etc. → média)
    if (blocos.length > 1) log(blocos.length + " criativos na sequência: uma música pra cada.");
    for (const [k, b] of blocos.entries()) {
      const dur = b.fim - b.ini;
      const voz = fs.existsSync(vozCortada) ? [{ midia: vozCortada, entrada: b.ini, saida: b.fim, inicio: 0, fim: dur }]
        : b.clipes.map((i) => ({ ...seqClipes[i], inicio: seqClipes[i].inicio - b.ini, fim: seqClipes[i].fim - b.ini }));
      const saida = path.join(raiz, info.nome.replace(/[\\/:*?"<>|]/g, "_") + (blocos.length > 1 ? "-criativo" + (k + 1) : "") + "-trilha-" + carimbo() + ".wav");
      log("Criativo " + (k + 1) + "/" + blocos.length + ": ajustando o volume da música pela voz…");
      const duck = await nucleo.trilhaComDucking({ clipes: voz, musica: m.caminho, dur, saida, cfg: c, abaixo, inicioMusica: m.duracao > dur + 20 ? Math.min(8, m.duracao * 0.05) : 0 });
      const ri = await jsxJson("mp_inserir(" + str(JSON.stringify([{ arquivo: saida, t: b.ini }])) + ", " + tri + ", \"Música\")");
      for (const e of ri.erros || []) log("  " + e, "aviso");
      log("  música na A" + (tri + 1) + " em " + fmt(b.ini) + ": volume constante, " + abaixo + " dB abaixo da voz (sem pontos de volume).", "ok");
    }
  }

  const fazPrimeiroCorte = async () => {
    const c = cfg(), t0 = Date.now();
    const etapa = async (nome, fn) => {
      log("▶ " + nome, "titulo");
      try { await fn(); return true; } catch (e) { log("  " + nome + " falhou: " + e.message, "erro"); return false; }
    };
    if ($("p_corte").checked) {
      const ok = await etapa("Cortar pausas", async () => { await fazAnalisarCorte(); await fazCortar(); });
      if (!ok) { log("Parei aqui: sem o corte, as outras etapas ficariam fora do lugar.", "aviso"); return; }
    }
    if ($("p_nivel").checked) await etapa("Nivelar a voz", fazNivelarVoz);
    if ($("p_sfx").checked) await etapa("SFX pela fala", fazSfxFala);
    if ($("p_trilha").checked) await etapa("Trilha", () => fazTrilha(c));
    if ($("p_leg").checked) await etapa("Legenda animada", fazLegenda);
    if ($("p_broll").checked) {
      await etapa("B-roll pela fala", async () => {
        await fazSugerirBroll();
        if ($("p_revisar").checked) { if (window.mpAbrirAba) window.mpAbrirAba("vid"); log("Revise os b-rolls na aba Vídeos e clique em \"Colocar os marcados\".", "aviso"); }
        else await fazColocarBroll();
      });
    }
    log("Primeiro corte pronto em " + Math.round((Date.now() - t0) / 1000) + " s.", "ok");
  };
  $("bPrimeiro").addEventListener("click", () => tarefa("Primeiro corte", fazPrimeiroCorte));

  // ---------- 🪄 montar edição: um botão, um estilo (perfis tirados das referências) ----------
  // Cada estilo só ajusta as opções que já existem nas abas e roda as etapas na ordem.
  const ESTILOS_MONTAR = {
    punch: { nome: "Punch rápido", desc: "Cortes bem curtos, câmera alternando aberto/fechado no rosto a cada corte, legenda de uma palavra, b-roll raro e literal, quase sem efeito sonoro, corte seco.",
      campos: { k_limiar: "0.3", k_folga: "0.08", p_sfx: false, r_whoosh: false, p_vol: "20", l_estilo: "impacto", l_estiloAv: "minimal", l_cena: true, l_dest: true, l_auto: true, r_freq: "3", r_tam: "curto", cm_modo: "punch", cm_forca: "medio", rv_ritmo: "3.5", rv_trans: true, rv_ritmoOn: true, rv_selos: false, rv_prob: true }, trans: ["flash"], somNivel: "cheio", dur: 0.2, cada: 3.5 },
    cinema: { nome: "Podcast cinema", desc: "Ritmo mais calmo, câmera seguindo o rosto e aproximando devagar, legenda minimalista no avatar e editorial (serifada itálica) no b-roll, b-roll emocional de vez em quando, flash/light leak nas trocas e som só quando o texto aparece.",
      campos: { k_limiar: "0.45", k_folga: "0.12", p_sfx: false, r_whoosh: false, p_vol: "20", l_estilo: "editorial", l_estiloAv: "minimal", l_cena: true, l_dest: true, l_auto: true, r_freq: "2", r_tam: "longo", cm_modo: "segue", cm_forca: "medio", rv_ritmo: "4.5", rv_trans: true, rv_ritmoOn: true, rv_selos: true, rv_prob: true }, trans: ["flash"], somNivel: "leve", dur: 0.42, cada: 6 },
    tipografico: { nome: "Tipográfico ilustrado", desc: "O mais rápido: b-roll em quase toda frase, legenda de impacto, selos nas palavras fortes, glitch e light leak nas trocas, câmera só acompanhando o rosto. (Os cartões de palavra com ícone ainda vão chegar.)",
      campos: { k_limiar: "0.3", k_folga: "0.08", p_sfx: true, r_whoosh: false, p_vol: "16", l_estilo: "impacto", l_estiloAv: "minimal", l_cena: true, l_dest: true, l_auto: true, r_freq: "1", r_tam: "curto", cm_modo: "centro", cm_forca: "medio", rv_ritmo: "3.5", rv_trans: true, rv_ritmoOn: true, rv_selos: true, rv_prob: true }, trans: ["flash"], somNivel: "cheio", dur: 0.25, cada: 3 },
  };
  (function () {
    const sel = $("mx_estilo"); sel.innerHTML = "";
    for (const [id, e] of Object.entries(ESTILOS_MONTAR)) { const o = document.createElement("option"); o.value = id; o.textContent = e.nome; sel.appendChild(o); }
    let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_montar") || "{}"); } catch (e) {}
    if (s.estilo && ESTILOS_MONTAR[s.estilo]) sel.value = s.estilo;
    for (const k of ["mx_corte", "mx_leg", "mx_broll", "mx_cam", "mx_rev", "mx_plano", "mx_homens"]) if (s[k] != null) $(k).checked = s[k];
    const desc = () => { $("mx_desc").textContent = ESTILOS_MONTAR[sel.value].desc; };
    const salva = () => { const o = { estilo: sel.value }; for (const k of ["mx_corte", "mx_leg", "mx_broll", "mx_cam", "mx_rev", "mx_plano", "mx_homens"]) o[k] = $(k).checked; try { localStorage.setItem("meupainel_montar", JSON.stringify(o)); } catch (e) {} desc(); };
    for (const k of ["mx_estilo", "mx_corte", "mx_leg", "mx_broll", "mx_cam", "mx_rev", "mx_plano", "mx_homens"]) $(k).addEventListener("change", salva);
    desc();
  })();
  function aplicaEstiloMontar(id) {
    const e = ESTILOS_MONTAR[id];
    for (const [k, v] of Object.entries(e.campos)) {
      const el = $(k); if (!el) continue;
      if (typeof v === "boolean") el.checked = v; else el.value = v;
      el.dispatchEvent(new Event("change"));   // cada aba guarda o ajuste do jeito dela
    }
    if (e.campos.l_estilo) { try { desenhaEstilos(); carregaPerso(); } catch (er) {} }
    revTransTipos = e.trans && e.trans.length ? e.trans : null; revSomNivel = e.somNivel || "cheio"; revTransDur = e.dur || 0.3; revTransCada = e.cada || 6;
  }
  let montarPend = null;
  const fazMontar = async () => {
    const id = $("mx_estilo").value, E = ESTILOS_MONTAR[id], t0 = Date.now(), feito = [], falhou = [];
    const etapa = async (nome, fn) => {
      log("▶ " + nome, "titulo");
      try { await fn(); feito.push(nome); return true; } catch (e) { log("  " + nome + " falhou: " + e.message, "erro"); falhou.push(nome); return false; }
    };
    aplicaEstiloMontar(id);
    log("Estilo " + E.nome + ": ajustei as opções das abas (corte, legenda, b-roll, câmera, Revisor) pra esse estilo.");
    if (montarPend) { montarPend = null; $("mx_planoBox").style.display = "none"; }
    const revisar0 = $("p_revisar").checked, corte0 = $("p_corte").checked, leg0 = $("p_leg").checked, broll0 = $("p_broll").checked, sfx0 = $("p_sfx").checked;
    try {
      // 1) primeiro corte: pausas, nível da voz, SFX (se o estilo usa), trilha, legenda, b-roll pela fala, tudo sem parar pra revisar
      $("p_corte").checked = $("mx_corte").checked; $("p_leg").checked = $("mx_leg").checked; $("p_broll").checked = $("mx_broll").checked; $("p_revisar").checked = false;
      // mesma receita do ⚡ Primeiro corte, mas o b-roll entra ANTES da legenda (a legenda fica na trilha de cima, sem roubar a do b-roll)
      if ($("mx_corte").checked) {
        const ok = await etapa("Cortar pausas", async () => { await fazAnalisarCorte(); await fazCortar(); });
        if (!ok) { log("Parei aqui: sem o corte, as outras etapas ficariam fora do lugar.", "aviso"); return; }
      }
      // sequência cortada é nova: esquece o que o Revisor "já fez" numa sequência antiga com o mesmo nome
      try { const nm = (await jsxJson("mp_info()")).nome, f = revFeitos(); if (f[nm]) { delete f[nm]; localStorage.setItem("meupainel_rev_feitos", JSON.stringify(f)); } } catch (e) {}
      await etapa("Nivelar a voz", fazNivelarVoz);
      if (E.campos.p_sfx) await etapa("SFX pela fala", fazSfxFala);
      await etapa("Trilha", () => fazTrilha(cfg()));
      if ($("mx_broll").checked) await etapa("Escolher b-rolls pela fala", fazSugerirBroll);
    } finally {
      $("p_revisar").checked = revisar0; $("p_corte").checked = corte0; $("p_leg").checked = leg0; $("p_broll").checked = broll0; $("p_sfx").checked = sfx0;
    }
    let seqNome = ""; try { seqNome = (await jsxJson("mp_info()")).nome; } catch (e) {}
    montarPend = { id, E, t0, feito, falhou, seqNome };
    // 📋 plano: para aqui e mostra o que vai entrar; o resto só roda no "Continuar"
    if ($("mx_plano").checked) {
      try { await desenhaPlano(); log("📋 Plano pronto (" + Math.round((Date.now() - t0) / 1000) + " s). Confira os b-rolls, troque o que quiser e clique em \"Continuar montagem\".", "ok"); return; }
      catch (e) { log("Não consegui montar o plano (" + e.message + "); sigo direto.", "aviso"); }
    }
    await fazMontar2();
  };
  // fase 2: coloca b-roll, legenda, câmera e Revisor (depois do plano aprovado)
  const fazMontar2 = async () => {
    const st = montarPend; if (!st) throw new Error("Não tem montagem pendente. Clique em 🪄 Montar edição.");
    const { E, feito, falhou } = st, t1 = Date.now();
    try { const nm = (await jsxJson("mp_info()")).nome; if (st.seqNome && nm !== st.seqNome) throw new Error("A sequência ativa mudou: abra \"" + st.seqNome + "\" e clique em Continuar de novo."); } catch (e) { if (/sequência ativa/.test(e.message)) throw e; }
    montarPend = null; $("mx_planoBox").style.display = "none"; $("mx_planoBox").innerHTML = "";
    aplicaEstiloMontar(st.id);
    const etapa = async (nome, fn) => {
      log("▶ " + nome, "titulo");
      try { await fn(); feito.push(nome); return true; } catch (e) { log("  " + nome + " falhou: " + e.message, "erro"); falhou.push(nome); return false; }
    };
    const copia0 = $("rv_copia").checked;
    // selos combinados ANTES dos b-rolls entrarem (a previsão põe os b-rolls de mentira em cima da timeline)
    let selosPlano = [];
    if ($("mx_rev").checked && $("rv_selos").checked) {
      try { const P = st.P || await previsaoPlano(); selosPlano = P.selos.filter((x) => !(st.selosFora || []).some((t) => Math.abs(t - x.t) < 0.3)); } catch (e) { log("  Não consegui prever os selos (" + e.message + ").", "aviso"); }
    }
    const doPlano = (x) => selosPlano.some((s) => Math.abs(s.t - x.t) < 0.3);
    try {
      if ($("mx_broll").checked && auto.some((t) => t.marcado && t.escolha)) await etapa("Colocar b-rolls", fazColocarBroll);
      legBloqueios = selosPlano.map(janelaSelo);
      try { if ($("mx_leg").checked) await etapa("Legenda animada", async () => { $("l_trilha").value = "-2"; await fazLegenda(); }); } finally { legBloqueios = null; }
      // 2) câmera no rosto nos clipes da V1 (avatar / pessoa falando)
      if ($("mx_cam").checked) await etapa("Câmera no rosto (" + $("cm_modo").selectedOptions[0].textContent.split(":")[0].split("(")[0].trim() + ")", () => fazCamera({ soV1: true }));
      // 3) Revisor: telas pretas viram b-roll, transições, selos, punch-in, b-roll com texto; aplica tudo o que ele sugerir
      if ($("mx_rev").checked) {
        $("rv_copia").checked = false;
        await etapa("Revisor (transições, selos, telas pretas, enquadramento)", async () => {
          let palavras = []; try { palavras = (await falaDaSequencia(cfg())).palavras || []; } catch (e) { log("  Sem a fala: selos ficam de fora.", "aviso"); }
          const r = await analisaRevisor(palavras);
          for (const x of rev.sug) x.marcado = x.tipo === "selo" ? doPlano(x) : true;   // só os selos do plano: a legenda já abriu espaço pra eles
          log("  " + r.sug.length + " sugestão(ões); aplicando " + rev.sug.filter((x) => x.marcado).length + ".");
          if (rev.sug.some((x) => x.marcado)) await fazRevAplicar();
        });
      }
    } finally { $("rv_copia").checked = copia0; }
    // 4) o que sobrou pro pente fino
    let resto = [];
    try { const r = await analisaRevisor(rev ? rev.palavras : []); resto = r.sug; } catch (e) {}
    log("🪄 Edição montada no estilo " + E.nome + " (" + Math.round((Date.now() - t1) / 1000) + " s depois do plano). Feito: " + feito.join(" · ") + (falhou.length ? ". Falhou: " + falhou.join(", ") : "") + ".", falhou.length ? "aviso" : "ok");
    if (resto.length) { log("Pro pente fino (" + resto.length + "): " + resto.slice(0, 8).map((x) => fmt(x.t) + " " + x.titulo).join(" · ") + (resto.length > 8 ? " …" : ""), "aviso"); if (window.mpAbrirAba) window.mpAbrirAba("rev"); }
    else log("O Revisor não achou mais nada pra arrumar. Agora é com você: pente fino. ✂️", "ok");
  };
  // 📋 previsão do plano: põe os b-rolls escolhidos numa cópia do mapa e roda as mesmas regras (cenas, destaques, transições, selos)
  async function previsaoPlano() {
    const mapa = await jsxJson("mp_mapaTimeline()"), c = cfg();
    const cortes = (mapa.video || []).filter((v) => v.tr === 0 && !v.extra).flatMap((v) => [v.ini, v.fim]);
    const marc = blocosBroll().map((b) => Object.assign({}, b.tr, { dur: b.dur }));   // cenas emendadas = um b-roll só
    const g = nucleo.grudaNosCortes(marc.map((t, i) => ({ k: i, t: t.ini, dur: t.dur })), cortes);
    const tri = parseInt($("r_trilha").value, 10) || 1;
    const falsos = g.map((x, i) => ({ tr: tri, i: 900 + i, ini: x.t, fim: x.t + x.dur, midia: marc[x.k].escolha.caminho, nome: marc[x.k].escolha.caminho.split(/[\\/]/).pop(), fx: [], extra: false }));
    const fake = Object.assign({}, mapa, { video: [...(mapa.video || []), ...falsos] });
    let palavras = []; try { palavras = (await falaDaSequencia(c)).palavras || []; } catch (e) {}
    const cenas = nucleo.cenasDaTimeline(fake);
    const estBr = $("l_estilo").value, estAv = $("l_cena").checked ? $("l_estiloAv").value : estBr;
    const pl = palavras.map((p) => Object.assign({}, p, { txt: p.txt || p.bruto || p.palavra }));
    const temAv = cenas.some((x) => x.tipo === "avatar"), temBr = cenas.some((x) => x.tipo === "broll");
    const ds = $("mx_leg").checked && $("l_cena").checked && $("l_dest").checked && estBr !== "editorial" && temAv && temBr ? nucleo.trechosDestaque($("l_auto").checked ? nucleo.marcarDestaques(pl) : pl, cenas, { cada: 7 }) : [];
    const chaves = ($("rv_chaves").value + "," + ($("l_destaques") ? $("l_destaques").value : "")).split(",").map((x) => x.trim()).filter(Boolean);
    const r = $("mx_rev").checked ? nucleo.revisarTimeline(fake, palavras, { trans: revTransTipos, transCada: revTransCada, chaves, tipos: { transicoes: $("rv_trans").checked, selos: $("rv_selos").checked, ritmo: false, problemas: false } }) : { sug: [] };
    const trans = r.sug.filter((x) => x.tipo === "transicao"), selos = r.sug.filter((x) => x.tipo === "selo" && !ds.some((d) => x.t >= d.ini - 0.3 && x.t < d.fim));
    const dur = Math.max(mapa.duracao || 0, ...cenas.map((x) => x.fim), 1);
    return { dur, cenas, ds, trans, selos, g, marc, estAv, estBr };
  }
  async function desenhaPlano() {
    const st = montarPend, box = $("mx_planoBox"); if (!st) return;
    const P = await previsaoPlano(); st.selosFora = st.selosFora || []; st.P = P;
    const pc = (t) => (100 * t / P.dur).toFixed(2) + "%", el = (tag, css, txt) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
    box.innerHTML = ""; box.style.display = "block";
    box.appendChild(el("div", "font-weight:700;margin:2px 0 4px", "📋 Plano da montagem (" + st.E.nome + ")"));
    const nSel = P.selos.filter((x) => !st.selosFora.some((t) => Math.abs(t - x.t) < 0.3)).length;
    box.appendChild(el("small", "display:block;opacity:.8;margin-bottom:6px", P.marc.length + " b-roll(s) · " + P.trans.length + " transição(ões) (" + [...new Set(P.trans.map((x) => x.trans))].join(", ") + ") · " + nSel + " selo(s) · " + P.ds.length + " destaque(s) · legenda " + P.estAv + " no avatar e " + P.estBr + " no b-roll" + ($("mx_homens").checked ? " · 👴 b-roll só homens idosos" : "")));
    // régua do tempo: cinza = avatar, roxo = b-roll, laranja = destaque, branco = transição, azul = selo
    const bar = el("div", "position:relative;height:26px;border-radius:5px;background:#2a2a2e;overflow:hidden;margin-bottom:2px");
    for (const c of P.cenas) bar.appendChild(el("div", "position:absolute;top:0;bottom:0;left:" + pc(c.ini) + ";width:" + pc(c.fim - c.ini) + ";background:" + (c.tipo === "avatar" ? "#55555c" : "#8C51FF")));
    for (const d of P.ds) bar.appendChild(el("div", "position:absolute;bottom:0;height:7px;left:" + pc(d.ini) + ";width:" + pc(d.fim - d.ini) + ";background:#ff9a3c"));
    for (const t of P.trans) { const m = el("div", "position:absolute;top:0;bottom:0;width:2px;background:#fff;left:" + pc(t.t)); m.title = "Transição " + t.trans + " em " + fmt(t.t); bar.appendChild(m); }
    for (const s of P.selos) { const m = el("div", "position:absolute;top:2px;width:9px;height:9px;border-radius:50%;background:#55d6ff;left:calc(" + pc(s.t) + " - 4px)"); m.title = "Selo " + s.texto; bar.appendChild(m); }
    box.appendChild(bar);
    box.appendChild(el("small", "display:block;opacity:.6;margin-bottom:6px", "cinza avatar · roxo b-roll · laranja destaque · branco transição · azul selo · 0 a " + fmt(P.dur)));
    // b-rolls: miniatura (clique = galeria pra trocar), fala, liga/desliga
    auto.forEach((tr, i) => {
      if (!tr.escolha && !tr.marcado) return;
      const lin = el("div", "display:flex;gap:6px;align-items:center;margin:3px 0;" + (tr.marcado ? "" : "opacity:.45") + (tr.liga || (auto[i + 1] && auto[i + 1].liga) ? ";background:rgba(140,81,255,.12);border:1px solid #8C51FF;border-radius:6px;padding:2px 4px" : ""));
      const cb = el("input"); cb.type = "checkbox"; cb.checked = tr.marcado; cb.title = "Liga/desliga este b-roll";
      cb.addEventListener("change", () => { marcaGrupo(tr, cb.checked); redesenhaTudo(); });
      const mini = tr.escolha ? quadroScrub(tr.escolha) : el("div", "", "—"); if (!tr.escolha) mini.className = "quadro";
      mini.title = "Clique pra trocar este b-roll"; mini.addEventListener("click", () => abrirGaleria(tr));
      const tx = el("div", "flex:1;min-width:0;font-size:11px;line-height:1.3");
      tx.appendChild(el("b", "", fmt(tr.ini) + " · " + tr.dur.toFixed(1) + " s  ")); tx.appendChild(document.createTextNode(tr.texto));
      tx.appendChild(el("div", "opacity:.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", tr.escolha ? tr.escolha.caminho.split(/[\\/]/).pop() : "sem b-roll"));
      const av = avisoGrupo(i); if (av) tx.appendChild(el("div", "color:" + (av.curto ? "#ffb547" : "#cdbbff"), av.txt));
      lin.appendChild(cb); lin.appendChild(mini); lin.appendChild(tx);
      if (i > 0) { const lk = botaoLiga(i, redesenhaTudo); lk.style.cssText = "width:26px;flex:0 0 26px;align-self:stretch;margin:0;padding:0"; lin.appendChild(lk); }
      box.appendChild(lin);
    });
    // selos e destaques
    if (P.selos.length) {
      const l = el("div", "margin-top:6px;display:flex;flex-wrap:wrap;gap:4px;align-items:center"); l.appendChild(el("small", "opacity:.7", "Selos:"));
      for (const s of P.selos) {
        const fora = st.selosFora.some((t) => Math.abs(t - s.t) < 0.3);
        const ch = el("button", "width:auto;padding:2px 7px;font-size:11px;margin:0;" + (fora ? "opacity:.4;text-decoration:line-through" : ""), fmt(s.t) + " " + s.texto.toUpperCase());
        ch.title = fora ? "Clique pra pôr de volta" : "Clique pra tirar este selo";
        ch.addEventListener("click", () => { st.selosFora = fora ? st.selosFora.filter((t) => Math.abs(t - s.t) >= 0.3) : [...st.selosFora, s.t]; tarefa("Atualizar plano", desenhaPlano); });
        l.appendChild(ch);
      }
      box.appendChild(l);
    }
    if (P.ds.length) box.appendChild(el("small", "display:block;margin-top:5px;opacity:.8", "Destaques (editorial no centro): " + P.ds.map((d) => fmt(d.ini) + " \"" + d.txt + "\"").join(" · ")));
    const bt = el("div", "display:flex;gap:6px;margin-top:8px");
    const ok = el("button", "flex:2;margin:0", "✅ Continuar montagem"); ok.addEventListener("click", () => tarefa("🪄 Continuar montagem", fazMontar2));
    const nao = el("button", "flex:1;margin:0", "✖ Parar aqui"); nao.title = "A sequência fica cortada e com trilha; os b-rolls sugeridos continuam na aba Vídeos";
    nao.addEventListener("click", () => { montarPend = null; box.style.display = "none"; box.innerHTML = ""; log("Montagem parada no plano. Os b-rolls sugeridos estão na aba 🎬 Vídeos.", "aviso"); });
    if ($("mx_leg").checked) {
      const tx = el("button", "flex:1.4;margin:0", ed && ed.previa ? "📝 Texto conferido ✓" : "📝 Conferir o texto");
      tx.title = "Abre a transcrição na aba 💬 Legendas pra você corrigir antes da legenda ser gerada. Depois volte aqui e clique em Continuar.";
      tx.addEventListener("click", () => tarefa("Conferir o texto", async () => { await conferirTexto(); log("Corrigiu? Volte na aba ✂️ Corte e clique em ✅ Continuar montagem.", "aviso"); }));
      bt.appendChild(ok); bt.appendChild(tx); bt.appendChild(nao);
    } else { bt.appendChild(ok); bt.appendChild(nao); }
    box.appendChild(bt);
  }
  $("bMontar").addEventListener("click", () => tarefa("🪄 Montar edição", fazMontar));

  // ---------- 🔍 punch-in ----------
  const Z_CAMPOS = ["z_trilha", "z_estilo", "z_forca", "z_chaves", "z_rampa"];
  (function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_punch") || "{}"); } catch (e) {} for (const k of Z_CAMPOS) if (s[k] != null) $(k).value = s[k]; })();
  for (const k of Z_CAMPOS) $(k).addEventListener("change", () => { const s = {}; for (const x of Z_CAMPOS) s[x] = $(x).value; try { localStorage.setItem("meupainel_punch", JSON.stringify(s)); } catch (e) {} });
  const FORCA = { leve: [0.06, 0.04], media: [0.12, 0.07], forte: [0.18, 0.1] };   // [punch, zoom lento]
  const fazPunchin = async () => {
    const c = cfg(), tri = parseInt($("z_trilha").value, 10), estilo = $("z_estilo").value, f = FORCA[$("z_forca").value] || FORCA.media, rampa = parseFloat($("z_rampa").value) || 0;
    let r;
    if (estilo === "sutil") r = await jsxJson("mp_punchin(" + tri + ", \"sutil\", \"\", " + f[1] + ", 0)");
    else {
      const { palavras } = await falaDaSequencia(c);
      const chaves = ($("z_chaves").value + "," + $("l_destaques").value).split(",").map((x) => x.trim()).filter(Boolean);
      const ev = nucleo.eventosPunchin(palavras, { estilo, forca: f[0], chaves });
      log(ev.length - 1 + " momento(s) de zoom (" + (estilo === "alternado" ? "a cada frase" : "palavras de impacto") + ")");
      r = await jsxJson("mp_punchin(" + tri + ", \"eventos\", " + str(JSON.stringify(ev)) + ", 0, " + rampa + ")");
    }
    log("Punch-in na V" + r.trilha + ": " + r.clipes + " clipe(s), " + r.chaves + " chave(s) na escala do Transformar.", "ok");
    if (r.comMovimento) log(r.comMovimento + " clipe(s) ainda têm chaves na Escala do Movimento (do punch-in antigo). Se não quiser, desligue o cronômetro da Escala em Controles de efeito.", "aviso");
    for (const e of r.erros || []) log("  " + e, "aviso");
  };
  $("bPunch").addEventListener("click", () => tarefa("Punch-in", fazPunchin));
  $("bPunchTirar").addEventListener("click", () => tarefa("Tirar punch-in", async () => {
    const r = await jsxJson("mp_punchin(" + parseInt($("z_trilha").value, 10) + ", \"tirar\", \"\", 0, 0)");
    log("Punch-in tirado de " + r.clipes + " clipe(s) da V" + r.trilha + ".", "ok");
  }));

  // ---------- 📦 exportar versões ----------
  const E_CAMPOS = ["e_primeiro", "e_sufixo", "e_extra", "e_sep", "e_pasta", "e_preset", "e_qual"];
  (function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_exp") || "{}"); } catch (e) {}
    for (const k of E_CAMPOS) if (s[k] != null) $(k).value = s[k];
    if (s.e_direto != null) $("e_direto").checked = s.e_direto;
    if (s.e_iniciar != null) $("e_iniciar").checked = s.e_iniciar;
    if (!s.e_qual_v2 || !$("e_qual").value) $("e_qual").value = "00 - Match Source - Medium bitrate.epr";   // padrão: taxa de bits média
    $("e_presetLinha").style.display = $("e_qual").value === "custom" ? "flex" : "none"; })();
  const salvaExp = () => { const s = {}; for (const k of E_CAMPOS) s[k] = $(k).value; s.e_direto = $("e_direto").checked; s.e_iniciar = $("e_iniciar").checked; s.e_qual_v2 = true; try { localStorage.setItem("meupainel_exp", JSON.stringify(s)); } catch (e) {} };
  for (const k of E_CAMPOS.concat(["e_direto", "e_iniciar"])) $(k).addEventListener("change", salvaExp);
  $("e_qual").addEventListener("change", () => { $("e_presetLinha").style.display = $("e_qual").value === "custom" ? "flex" : "none"; });
  // a predefinição tem que ser da MESMA versão do Premiere aberto (o Media Encoder 2025 não lê a do 2026)
  async function presetCerto() {
    if ($("e_qual").value === "custom") {
      const p = $("e_preset").value.trim();
      if (!p || !fs.existsSync(p)) throw new Error("Escolha o arquivo .epr da sua predefinição (📄).");
      return p;
    }
    const v = String((await jsxJson("mp_info()")).versao || ""), ano = 2000 + (parseInt(v, 10) || 25);
    const nomes = ["Adobe Media Encoder " + ano, "Adobe Premiere Pro " + ano];
    for (const n of nomes) { const p = path.join("C:/Program Files/Adobe", n, "MediaIO/systempresets/4E49434B_48323634", $("e_qual").value); if (fs.existsSync(p)) return p.replace(/\\/g, "/"); }
    throw new Error("Não achei a predefinição H.264 do Premiere " + ano + ". Escolha \"minha predefinição\" e aponte um .epr.");
  }
  $("e_pastaBtn").addEventListener("click", () => { const r = window.cep && window.cep.fs.showOpenDialog(false, true, "Pasta de saída", $("e_pasta").value || null); if (r && r.data && r.data[0]) { $("e_pasta").value = r.data[0]; salvaExp(); } });
  $("e_presetBtn").addEventListener("click", () => { const r = window.cep && window.cep.fs.showOpenDialog(false, false, "Predefinição (.epr)", null, ["epr"]); if (r && r.data && r.data[0]) { $("e_preset").value = r.data[0]; salvaExp(); } });

  let exp = null; // { pecas:[{ini, fim, nome, link, exportar, manual}], versoes:[{nome, partes, marcada}] }
  const fmtT = (x) => Math.floor(x / 60) + ":" + (x % 60).toFixed(1).padStart(4, "0");
  function nomeVersao(n, k) {
    const m = /^(.*?)(\d+)$/.exec($("e_primeiro").value.trim() || "C1"), pre = m ? m[1] : "C", num = (m ? parseInt(m[2], 10) : 1) + n;
    return pre + num + (k > 1 ? "_" + k : "") + $("e_sufixo").value.trim() + ($("e_extra").value.trim() ? " " + $("e_extra").value.trim() : "");
  }
  // cada bloco é um criativo; com 🔗 ele é a variação de hook do criativo de cima (C175 → C175_2 → C175_3)
  // variação k do nome do criativo de cima: C175_NOV_D_G4 → C175_2_NOV_D_G4; ..._H1 → ..._H2
  function variacaoDe(nome, k) {
    nome = String(nome).trim();
    if (/_H\d+(?=$|[\s_.])/i.test(nome)) return nome.replace(/_H\d+(?=$|[\s_.])/i, "_H" + k);
    const m = /^([A-Za-z]*\d+(?:V\d+)?)(_\d+(?=$|[\s_]))?(.*)$/.exec(nome);
    return m ? m[1] + "_" + k + m[3] : nome + "_" + k;
  }
  function montaVersoes() {
    let n = -1, k = 1, cab = null, base = null;   // base = último nome digitado num criativo: os de baixo continuam a numeração dele
    exp.pecas.forEach((p, i) => {
      if (i > 0 && p.link && cab) { k++; p.auto = variacaoDe(cab.manual || cab.auto, k); return; }
      n++; k = 1; cab = p;
      p.auto = base ? base.pre + (base.num + n - base.n) + base.resto : nomeVersao(n, 1);
      const m = p.manual && /^([A-Za-z]*)(\d+)(.*)$/.exec(p.manual.trim());
      if (m) base = { pre: m[1], num: parseInt(m[2], 10), resto: m[3], n };
    });
    exp.versoes = exp.pecas.filter((p) => p.exportar).map((p) => ({ nome: (p.manual || p.auto).trim(), partes: [[p.ini, p.fim]], marcada: true }));
  }
  function desenhaExp() {
    const box = $("e_lista"); box.innerHTML = "";
    if (!exp) { $("e_acoes").style.display = "none"; return; }
    const criativos = exp.pecas.filter((p, i) => i === 0 || !p.link).length;
    const r = document.createElement("div"); r.className = "resumo";
    r.textContent = exp.pecas.length + " bloco(s) · " + criativos + " criativo(s) · " + exp.versoes.length + " pra exportar";
    box.appendChild(r);
    const t1 = document.createElement("small"); t1.className = "desc"; t1.textContent = "☑ exporta · 🔗 = variação de hook do bloco de cima · clique no tempo pra ir até o bloco · o nome dá pra editar"; box.appendChild(t1);
    exp.pecas.forEach((p, i) => {
      const d = document.createElement("div"); d.className = "linha"; d.style.margin = "4px 0"; d.style.alignItems = "center";
      if (p.link) d.style.marginLeft = "14px";
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = p.exportar; cb.title = "Exportar este bloco";
      cb.addEventListener("change", () => { p.exportar = cb.checked; montaVersoes(); desenhaExp(); });
      const lk = document.createElement("button"); lk.textContent = "🔗"; lk.title = i === 0 ? "O primeiro bloco não tem bloco de cima" : (p.link ? "É variação do bloco de cima (clique pra separar)" : "Marcar como variação de hook do bloco de cima");
      lk.style.cssText = "width:auto;margin:0;padding:3px 6px;flex:none;" + (p.link ? "opacity:1;border-color:rgb(var(--c1l))" : "opacity:.35");
      lk.disabled = i === 0;
      lk.addEventListener("click", () => { p.link = !p.link; p.manual = null; exp.pecas.forEach((q) => (q.manual = q.manual)); montaVersoes(); desenhaExp(); });
      const sp = document.createElement("span"); sp.className = "fraco"; sp.style.cssText = "cursor:pointer;white-space:nowrap;flex:none"; sp.textContent = fmtT(p.ini) + " · " + (p.fim - p.ini).toFixed(0) + "s";
      sp.title = "Ir até o bloco" + (p.nome ? " (" + p.nome + ")" : ""); sp.addEventListener("click", () => jsx("mp_irPara(" + p.ini + ")"));
      const nm = document.createElement("input"); nm.value = p.manual || p.auto; nm.style.flex = "1"; nm.style.minWidth = "0"; if (!p.exportar) nm.style.opacity = ".45";
      nm.title = "Nome do arquivo (apague pra voltar ao automático)";
      nm.addEventListener("change", () => { const v = nm.value.trim(); p.manual = v && v !== p.auto ? v : null; montaVersoes(); desenhaExp(); });
      d.appendChild(cb); d.appendChild(lk); d.appendChild(sp); d.appendChild(nm); box.appendChild(d);
    });
    $("e_acoes").style.display = exp.versoes.length ? "block" : "none";
    if (!$("e_pasta").value) jsxJson("mp_info()").then((i) => { if (!$("e_pasta").value) $("e_pasta").value = i.projeto ? path.join(path.dirname(i.projeto), "Exportados") : ""; }).catch(() => {});
  }
  // nomes refeitos quando muda o primeiro número / sufixo
  for (const k of ["e_primeiro", "e_sufixo", "e_extra"]) $(k).addEventListener("change", () => { if (exp) { montaVersoes(); desenhaExp(); } });

  $("bExpAnalisar").addEventListener("click", () => tarefa("Ler a sequência pra exportar", async () => {
    const r = await jsxJson("mp_pedacosExport(" + str($("e_sep").value) + ", 0.3)");
    exp = { pecas: r.pedacos.map((p) => ({ ...p, link: false, exportar: true, manual: null })), fps: r.fps };
    montaVersoes(); desenhaExp();
    log(r.pedacos.length + " bloco(s) na sequência. Marque 🔗 nas variações de hook e desmarque o que não vai exportar.", "ok");
  }));

  async function montarVersoesSel() {
    const sel = (exp ? exp.versoes : []).filter((v) => v.marcada && v.nome);
    if (!sel.length) throw new Error("Nenhuma versão marcada. Clique em Ler a sequência primeiro.");
    const nomes = sel.map((v) => v.nome), rep = nomes.filter((n, i) => nomes.indexOf(n) !== i);
    if (rep.length) throw new Error("Nomes repetidos: " + [...new Set(rep)].join(", "));
    log("Montando " + sel.length + " sequência(s)…");
    const r = await jsxJson("mp_montarVersoes(" + str(JSON.stringify(sel.map((v) => ({ nome: v.nome, partes: v.partes })))) + ")");
    log(r.feitas.length + " sequência(s) na bin \"Versões (Feital Studio)\": " + r.feitas.map((f) => f.nome + " (" + f.duracao.toFixed(1) + " s)").join(", "), "ok");
    for (const e of r.erros || []) log("  " + e, "aviso");
    return r.feitas;
  }
  $("bExpMontar").addEventListener("click", () => tarefa("Montar as versões", montarVersoesSel));
  $("bExpExportar").addEventListener("click", () => tarefa("Montar e exportar", async () => {
    const pasta = $("e_pasta").value.trim();
    if (!pasta) throw new Error("Escolha a pasta de saída.");
    const preset = await presetCerto();
    log("Predefinição: " + ($("e_qual").value === "custom" ? path.basename(preset, ".epr") : $("e_qual").selectedOptions[0].textContent.replace(/ \(mais pesado\)$/, "")) + " (" + path.basename(path.dirname(path.dirname(path.dirname(path.dirname(preset))))) + ")");
    fs.mkdirSync(pasta, { recursive: true });
    const { ext } = await jsxJson("mp_extensaoExport(" + str(preset) + ")");
    // não sobrescreve arquivo pronto sem perguntar
    const sel = exp ? exp.versoes.filter((v) => v.marcada && v.nome) : [];
    const existem = sel.filter((v) => fs.existsSync(path.join(pasta, v.nome + "." + (ext || "mp4"))));
    if (existem.length && !window.confirm("Já existem na pasta:\n" + existem.map((v) => v.nome).join("\n") + "\n\nSubstituir?")) { log("Exportação cancelada (arquivos já existiam).", "aviso"); return; }
    const feitas = await montarVersoesSel();
    if (!feitas.length) return;
    // caminho com acento (Vídeos, NÃO...) costuma quebrar o Media Encoder e a exportação direta:
    // nesse caso exporta numa pasta temporária sem acento e move pra pasta certa quando o arquivo fica pronto
    const win = (p) => p.replace(/\//g, "\\");
    const comAcento = /[^\x20-\x7e]/.test(pasta);
    const temp = comAcento ? path.join(require("os").tmpdir(), "FeitalStudio-export-" + carimbo()) : pasta;
    if (comAcento) { fs.mkdirSync(temp, { recursive: true }); log("A pasta de saída tem acento: exporto primeiro em " + temp + " e movo pra pasta certa quando cada arquivo ficar pronto."); }
    const lista = feitas.map((f) => ({ id: f.id, nome: f.nome, arq: f.nome + "." + (ext || "mp4") }));
    const moverPronto = (arq) => {
      if (!comAcento) return true;
      const de = path.join(temp, arq), para = path.join(pasta, arq);
      try { fs.renameSync(de, de + ".pronto"); } catch (e) { return false; }   // ainda sendo escrito (bloqueado)
      fs.copyFileSync(de + ".pronto", para); fs.unlinkSync(de + ".pronto"); return true;
    };
    const presetW = win(preset);
    // 1) Media Encoder
    await jsxJson("mp_exportarUma(\"\", \"\", \"\", \"\", \"abrir\", 0)");
    const naFila = [], falhas = [];
    for (const [i, v] of lista.entries()) {
      const r = await jsxJson("mp_exportarUma(" + str(v.id) + ", " + str(v.nome) + ", " + str(win(path.join(temp, v.arq))) + ", " + str(presetW) + ", \"fila\", " + (i === 0 ? 8 : 2) + ")");
      if (r.foi) { naFila.push(v); log("  " + v.nome + ": na fila do Media Encoder"); }
      else { falhas.push(v); log("  " + v.nome + ": o Media Encoder recusou (" + r.erro + ")", "aviso"); }
    }
    if (naFila.length) {
      if ($("e_iniciar").checked) {
        try { await jsxJson("mp_exportarUma(\"\", \"\", \"\", \"\", \"iniciar\", 0)"); } catch (e) { log("Não consegui dar o play na fila: " + e.message + ". Aperte o ▶ no Media Encoder.", "aviso"); }
        log(naFila.length + " versão(ões) exportando no Media Encoder. Acompanhe o andamento por lá.", "ok");
      } else log(naFila.length + " versão(ões) na fila do Media Encoder, esperando você apertar ▶ lá (o painel avisa quando cada arquivo ficar pronto).", "ok");
      // acompanha: avisa quando cada arquivo aparece (e move, se estiver na pasta temporária)
      const faltam = new Map(naFila.map((v) => [v.arq, { tam: -1, igual: 0 }])), t0 = Date.now();
      const iv = setInterval(() => {
        for (const [arq, st] of faltam) {
          const p = path.join(temp, arq); let tam = -1; try { tam = fs.statSync(p).size; } catch (e) {}
          if (tam > 0 && tam === st.tam) st.igual++; else st.igual = 0;
          st.tam = tam;
          if (st.igual >= 2 && moverPronto(arq)) { faltam.delete(arq); log("✔ " + arq + " pronto (" + (tam / 1048576).toFixed(1) + " MB) em " + pasta, "ok"); }
        }
        if (!faltam.size) { clearInterval(iv); log("Exportação terminada: " + naFila.length + " arquivo(s) em " + pasta, "ok"); }
        else if (Date.now() - t0 > 3 * 3600 * 1000) { clearInterval(iv); log("Parei de acompanhar (3 h). Faltaram: " + [...faltam.keys()].join(", ") + (comAcento ? " (estão em " + temp + ")" : ""), "aviso"); }
      }, 5000);
    }
    // 2) plano B: direto pelo Premiere, um por um, conferindo o arquivo
    if (falhas.length && !$("e_direto").checked) log(falhas.length + " versão(ões) não foram exportadas (o plano B pelo Premiere está desligado).", "erro");
    if (falhas.length && $("e_direto").checked) {
      log("Exportando " + falhas.length + " versão(ões) direto pelo Premiere. O Premiere fica ocupado durante cada uma.");
      let ok = 0;
      for (const [i, v] of falhas.entries()) {
        log("  exportando " + v.nome + " (" + (i + 1) + "/" + falhas.length + ")…");
        await new Promise((r) => setTimeout(r, 50));   // deixa o log aparecer antes do Premiere ocupar
        const r = await jsxJson("mp_exportarUma(" + str(v.id) + ", " + str(v.nome) + ", " + str(win(path.join(temp, v.arq))) + ", " + str(presetW) + ", \"direto\", 0)");
        if (r.foi && moverPronto(v.arq)) { ok++; log("  ✔ " + v.arq + " (" + (r.tamanho / 1048576).toFixed(1) + " MB, " + Math.round(r.segundos) + " s)", "ok"); }
        else log("  ✖ " + v.nome + ": " + (r.erro || "não consegui mover o arquivo pra pasta certa"), "erro");
      }
      log(ok + " de " + falhas.length + " exportada(s) direto pelo Premiere em " + pasta, ok === falhas.length ? "ok" : "aviso");
    }
  }));

  // ---------- ✨ transições (entrada/saída do avatar) + clique entre b-rolls ----------
  const T_CAMPOS = ["t_cor", "t_tri", "t_dur", "t_deslize", "t_zoomin", "t_zoomout", "t_luz", "t_glitch", "t_som", "t_click", "t_click_tri", "t_click_arq"];
  const CLIQUE_PADRAO = "F:\\Assets vídeos\\Banco de ÁUDIO\\Efeitos sonoros úteis\\Click de mouse\\Click\\Click.wav";
  (function () { let o = {}; try { o = JSON.parse(localStorage.getItem("meupainel_trans") || "{}"); } catch (e) {}
    for (const k of T_CAMPOS) if (o[k] != null) { if ($(k).type === "checkbox") $(k).checked = o[k]; else $(k).value = o[k]; }
    if (o.t_cor == null) $("t_cor").value = $("v_cor").value;
    if (!$("t_click_arq").value) $("t_click_arq").value = fs.existsSync(CLIQUE_PADRAO) ? CLIQUE_PADRAO : path.join(cfg().pastaSfx || "", "clique.wav"); })();
  const pintaTcor = () => { const o = $("t_cor").selectedOptions[0]; $("t_cor").style.color = o ? o.style.color : ""; };
  for (const k of T_CAMPOS) $(k).addEventListener("change", () => { pintaTcor(); const o = {}; for (const x of T_CAMPOS) o[x] = $(x).type === "checkbox" ? $(x).checked : $(x).value; try { localStorage.setItem("meupainel_trans", JSON.stringify(o)); } catch (e) {} });
  pintaTcor();
  const MH_AUDIO = path.join(require("os").homedir(), "AppData", "Local", "MisterHorse", "ProductManager", "Products", "3283", "Assets", "Audio");
  const T_SONS = { deslize: "Transition Complex 14.wav", zoomin: "Swoosh Transition 28.wav", zoomout: "Swoosh Transition 03.wav", glitch: "Soft Glitchy Hiss 02.wav", luz: "Transition Basic 03.wav" };
  const T_NOMES = { deslize: "deslize", zoomin: "zoom in", zoomout: "zoom out", glitch: "glitch", luz: "light leak", flash: "flash" };
  // 🔊 kit de sons: biblioteca do Mr. Horse + seu Banco de ÁUDIO + sons padrão, separados por tipo
  const BANCO_SFX = "F:/Assets vídeos/Banco de ÁUDIO/Efeitos sonoros úteis";
  const memSom = {};
  let revSomNivel = "cheio", revTransDur = 0.3, revTransCada = 6;
  // transições: cada tipo de som vem do seu Banco de ÁUDIO; Mr. Horse só completa o que o banco não tem (glitch, riser); os gerados por código por último
  function kitAtual(c) {
    const banco = fs.existsSync(BANCO_SFX) ? nucleo.kitSfx([BANCO_SFX]) : {}, outros = nucleo.kitSfx([...pastasBib(), MH_AUDIO]), padrao = nucleo.kitSfx([c.pastaSfx || ""]), kit = {};
    const PRIM = /^(whoosh|pop|ding|tick|flash|impacto|dinheiro)$/;   // no resto (zoom, glitch, riser, reverso) junta banco + Mr. Horse
    for (const k of new Set([...Object.keys(banco), ...Object.keys(outros), ...Object.keys(padrao)])) {
      const b = banco[k] || [], o = outros[k] || [];
      kit[k] = PRIM.test(k) && b.length ? b : b.length + o.length ? [...b, ...o] : padrao[k] || [];
    }
    return kit;
  }
  // camadas de som da transição (whoosh + reforço), cada uma com variação de tom pra nunca soar igual
  function sonsTrans(tipo, c, t, kit) {
    // light leak: o som que você aprovou (Transition Basic 03 do Mr. Horse), sempre igual, sem variação de tom
    if (tipo === "luz") { const a = somDaTransicao("luz", c); if (a) return [{ camada: 0, arquivo: a, ganho: 0, t, pico: true }]; }
    kit = kit || kitAtual(c);
    let camadas = nucleo.sonsDaTransicao(tipo, kit, { nivel: revSomNivel, mem: memSom });
    if (!camadas.length) { const a = somDaTransicao(tipo, c); camadas = a ? [{ arquivo: a, ganho: 0, cat: "whoosh" }] : []; }
    return camadas.map((x, k) => ({ camada: k, arquivo: /whoosh|reverso|zoom/.test(x.cat) ? nucleo.variacaoSom(x.arquivo, [0.9, 1, 1.1][Math.floor(Math.random() * 3)], c) : x.arquivo, ganho: x.ganho, t, pico: true }));
  }
  // light leak e flash: vídeos transparentes numa trilha no topo
  async function sobreposicoesTransicao(lista, c, info) {
    const luz = lista.filter((p) => (p.trans || p.tipo) === "luz"), fl = lista.filter((p) => (p.trans || p.tipo) === "flash");
    if (!luz.length && !fl.length) return;
    const escala = Math.max(100, Math.round(Math.max(info.largura / 1080, info.altura / 1920) * 100)), itens = [];
    if (luz.length) { const leaks = nucleo.luzesTransicao(c); luz.forEach((p, k) => itens.push({ arquivo: leaks[k % leaks.length], t: Math.max(0, +(p.t - 0.4).toFixed(3)), ajuste: { x: 0.5, y: 0.5, escala } })); }
    if (fl.length) { const f = nucleo.flashTransicao(c); for (const p of fl) itens.push({ arquivo: f, t: Math.max(0, +(p.t - 0.07).toFixed(3)), ajuste: { x: 0.5, y: 0.5, escala } }); }
    itens.sort((a, b) => a.t - b.t);
    const tt = await jsxJson("mp_trilhaTopo()");
    const r = await jsxJson("mp_colocarVideos(" + str(JSON.stringify(itens)) + ", " + (tt.trilha - 1) + ", \"Transições\")");
    log((luz.length ? luz.length + " light leak(s)" : "") + (luz.length && fl.length ? " e " : "") + (fl.length ? fl.length + " flash(es)" : "") + " na V" + r.trilha + (tt.criada ? " (trilha nova)" : ""), "ok");
    for (const e of r.erros || []) log("  " + e, "aviso");
  }
  function somDaTransicao(tipo, c) {
    const a = path.join(MH_AUDIO, T_SONS[tipo]);
    if (fs.existsSync(a)) return a;
    const w = path.join(c.pastaSfx || "", "whoosh-entra.wav");
    return fs.existsSync(w) ? w : null;
  }
  async function sonsNoPico(lista, c) {
    // corta sons longos, nivela e põe o pico do som em cima do corte
    const out = [];
    for (const x of lista) {
      let a = nucleo.somCurto(x.arquivo, c);
      if ($("s_nivel").checked) { try { a = await nucleo.sfxNivelado(a, c, (parseFloat($("s_alvo").value) || -16) + (x.ganho || 0)); } catch (e) {} }
      out.push({ arquivo: a, t: Math.max(0, +(x.t - nucleo.picoDoSom(a, c)).toFixed(3)) });
    }
    return out;
  }
  $("bTrans").addEventListener("click", () => tarefa("Transições", async () => {
    const c = cfg(), info = await jsxJson("mp_info()");
    const tipos = ["deslize", "zoomin", "zoomout", "luz", "glitch", "flash"].filter((k) => $("t_" + k).checked);
    const d = parseFloat($("t_dur").value) || 0.3, pontos = [];
    if (tipos.length) {
      const cor = parseInt($("t_cor").value, 10), tv = $("t_tri").value;
      const rc = await clipesDaCor(cor, tv[0], parseInt(tv.slice(1), 10) || 0);
      if (!rc.clipes.length) throw new Error("Não achei clipes " + CORES_ROT[cor] + " na " + rc.fonte + ". Confira a cor e a trilha do avatar.");
      const iv = rc.clipes.map((k) => [k.inicio, k.fim]).sort((a, b) => a[0] - b[0]), blocos = [];
      for (const [a, b] of iv) { const u = blocos[blocos.length - 1]; if (u && a - u[1] <= 0.1) u[1] = Math.max(u[1], b); else blocos.push([a, b]); }
      const criativos = nucleo.blocosDeClipes(rc.todos);
      const naBorda = (t) => criativos.some((cr) => Math.abs(t - cr.ini) < 0.1 || Math.abs(t - cr.fim) < 0.1);
      for (const [a, b] of blocos) for (const t of [a, b]) if (!naBorda(t) && !pontos.some((p) => Math.abs(p.t - t) < 0.2)) pontos.push({ t: +t.toFixed(3) });
      pontos.sort((p, q) => p.t - q.t).forEach((p, k) => { p.tipo = tipos[k % tipos.length]; p.d = d; });
      log(pontos.length + " entrada(s)/saída(s) do avatar (" + CORES_ROT[cor] + " na " + rc.fonte + "): " + pontos.map((p) => p.t.toFixed(1) + "s " + T_NOMES[p.tipo]).join(" · "));
      const fx = pontos.filter((p) => p.tipo !== "luz" && p.tipo !== "flash");
      if (fx.length) {
        const r = await jsxJson("mp_transicoes(" + str(JSON.stringify(fx)) + ")");
        log(r.feitos + " transição(ões) nos clipes", "ok");
        for (const e of r.erros || []) log("  " + e, "aviso");
      }
      await sobreposicoesTransicao(pontos, c, info);
      if ($("t_som").checked && pontos.length) {
        const kit = kitAtual(c);
        const sons = await sonsNoPico(pontos.flatMap((p) => sonsTrans(p.tipo, c, p.t, kit)), c);
        if (sons.length > pontos.length) await jsxJson("mp_garanteAudio(" + (c.trilha + 2) + ")");
        const r = await jsxJson("mp_inserir(" + str(JSON.stringify(sons)) + ", " + c.trilha + ", \"SFX\", true)");
        log(r.inseridos + " som(ns) de transição na A" + (c.trilha + 1), "ok");
      }
    }
    if ($("t_click").checked) {
      const arq = $("t_click_arq").value.trim();
      if (!arq || !fs.existsSync(arq)) { log("Não achei o som do clique: " + arq, "aviso"); return; }
      const idx = parseInt($("t_click_tri").value, 10);
      let todos = [];
      try { todos = (await jsxJson("mp_clipesDaCor(-99, \"v\", " + idx + ")")).todos; } catch (e) { log("Cliques: " + e.message, "aviso"); return; }
      todos.sort((a, b) => a.inicio - b.inicio);
      const juntas = [];
      for (let k = 1; k < todos.length; k++) {
        const t = todos[k].inicio;
        if (Math.abs(todos[k - 1].fim - t) < 0.05 && !pontos.some((p) => Math.abs(p.t - t) < 0.15)) juntas.push({ arquivo: arq, t });
      }
      if (!juntas.length) { log("Nenhum b-roll emendado direto em outro na V" + (idx + 1) + ".", "aviso"); return; }
      const sons = await sonsNoPico(juntas, c);
      const r = await jsxJson("mp_inserir(" + str(JSON.stringify(sons)) + ", " + c.trilha + ", \"SFX\", true)");
      log(r.inseridos + " clique(s) entre b-rolls (V" + (idx + 1) + ") na A" + (c.trilha + 1), "ok");
    }
  }));

  // ---------- 🔎 Revisor da timeline ----------
  const RV_CAMPOS = ["rv_ritmo", "rv_gancho", "rv_trans", "rv_ritmoOn", "rv_selos", "rv_prob", "rv_fala", "rv_chaves", "rv_auto", "rv_copia"];
  (function () { let o = {}; try { o = JSON.parse(localStorage.getItem("meupainel_rev") || "{}"); } catch (e) {}
    for (const k of RV_CAMPOS) if (o[k] != null) { if ($(k).type === "checkbox") $(k).checked = o[k]; else $(k).value = o[k]; } })();
  for (const k of RV_CAMPOS) $(k).addEventListener("change", () => { const o = {}; for (const x of RV_CAMPOS) o[x] = $(x).type === "checkbox" ? $(x).checked : $(x).value; try { localStorage.setItem("meupainel_rev", JSON.stringify(o)); } catch (e) {} });
  const RV_ICONE = { texto: "🔤", enquadre: "🖼️", transicao: "✨", som: "🔊", ritmo: "⏱️", selo: "🏷️", piscando: "⚠️", buraco: "⬛", legenda: "💬" };
  const RV_COR = { texto: 4, enquadre: 4, transicao: 2, som: 6, ritmo: 3, selo: 7, piscando: 1, buraco: 1, legenda: 5 };   // cores dos marcadores do Premiere
  const RV_CORCSS = { texto: "#ffe08a", enquadre: "#ffe08a", transicao: "#c8a6ff", som: "#8fb0ff", ritmo: "#ffb36b", selo: "#6fe3e3", piscando: "#ff7d7d", buraco: "#ff7d7d", legenda: "#e6e6e6" };
  let rev = null, revAss = "";   // { mapa, palavras, sug, resumo }
  const chaveSug = (x) => x.tipo + "@" + x.t.toFixed(1) + (x.arq ? "@" + norm(x.arq) : "");   // texto/enquadre: o clipe certo (outro no mesmo lugar é outra sugestão)
  const revFeitos = () => { try { return JSON.parse(localStorage.getItem("meupainel_rev_feitos") || "{}"); } catch (e) { return {}; } };
  const guardaFeitos = (seq, lista) => { const f = revFeitos(); f[seq] = [...new Set([...(f[seq] || []), ...lista.map(chaveSug)])]; try { localStorage.setItem("meupainel_rev_feitos", JSON.stringify(f)); } catch (e) {} };
  async function analisaRevisor(palavras) {
    const mapa = await jsxJson("mp_mapaTimeline()");
    const chaves = ($("rv_chaves").value + "," + ($("l_destaques") ? $("l_destaques").value : "")).split(",").map((x) => x.trim()).filter(Boolean);
    const gancho = parseFloat($("rv_gancho").value) || 0;
    const c = cfg(), dims = {};
    for (const v of mapa.video) if (v.midia && !v.extra && !dims[v.midia] && fs.existsSync(v.midia)) dims[v.midia] = nucleo.dimensoesVideo(v.midia, c);
    // nota de "texto na tela" dos b-rolls que já estão na timeline (precisa do índice de IA)
    let textos = {}, textoForte = 0.022, verdes = {}, verdeForte = 0.03;
    if ($("rv_prob").checked && c.python && fs.existsSync(c.python)) {
      try { const rt = await pedir({ cmd: "texto", caminhos: [...new Set(mapa.video.filter((v) => v.midia && !v.extra).map((v) => v.midia))] }); textos = rt.texto || {}; textoForte = rt.forte || textoForte; verdes = rt.verde || {}; verdeForte = rt.verdeForte || verdeForte; } catch (e) {}
    }
    const r = nucleo.revisarTimeline(mapa, palavras, { dims, textos, textoForte, verdes, verdeForte, trans: revTransTipos, transCada: revTransCada, maxPlano: parseFloat($("rv_ritmo").value) || 4.5, gancho, maxGancho: 3, chaves,
      tipos: { transicoes: $("rv_trans").checked, ritmo: $("rv_ritmoOn").checked, selos: $("rv_selos").checked, problemas: $("rv_prob").checked } });
    const feitos = new Set(revFeitos()[mapa.nome] || []);
    r.sug = r.sug.filter((x) => !feitos.has(chaveSug(x)));
    const desmarcadas = new Set(rev ? rev.sug.filter((x) => !x.marcado).map(chaveSug) : []);
    for (const x of r.sug) if (desmarcadas.has(chaveSug(x))) x.marcado = false;
    rev = { mapa, palavras, sug: r.sug, resumo: r.resumo };
    try { revAss = (await jsxJson("mp_assinaturaTimeline()")).ass; } catch (e) {}
    desenhaRev();
    return r;
  }
  function desenhaRev() {
    const box = $("rv_lista"); box.innerHTML = "";
    if (!rev) { $("rv_acoes").style.display = "none"; return; }
    const r = document.createElement("div"); r.className = "resumo";
    const cont = {}; for (const x of rev.sug) cont[x.tipo] = (cont[x.tipo] || 0) + 1;
    r.textContent = rev.resumo.planos + " plano(s) · média " + (rev.resumo.media || 0).toFixed(1) + " s por plano" + (rev.resumo.criativos > 1 ? " · " + rev.resumo.criativos + " criativos" : "") +
      " · " + (rev.sug.length ? rev.sug.length + " sugestão(ões): " + Object.keys(cont).map((k) => RV_ICONE[k] + " " + cont[k]).join("  ") : "nada a sugerir 🎉");
    box.appendChild(r);
    rev.sug.forEach((x) => {
      const d = document.createElement("label"); d.className = "check take"; d.title = x.detalhe;
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = x.marcado;
      cb.addEventListener("change", () => { x.marcado = cb.checked; });
      const sp = document.createElement("span");
      const b = document.createElement("b"); b.textContent = fmt(x.t) + "  " + RV_ICONE[x.tipo] + " " + x.titulo; b.style.color = RV_CORCSS[x.tipo];
      const sm = document.createElement("small"); sm.className = "fraco"; sm.style.display = "block"; sm.textContent = x.detalhe;
      sp.appendChild(b); sp.appendChild(sm);
      sp.addEventListener("click", (e) => { e.preventDefault(); jsx("mp_irPara(" + x.t + ")"); });
      d.appendChild(cb); d.appendChild(sp); box.appendChild(d);
    });
    $("rv_acoes").style.display = rev.sug.length ? "block" : "none";
  }
  const fazRevisar = async (opc = {}) => {
    let palavras = [];
    if ($("rv_fala").checked) {
      try { palavras = (await falaDaSequencia(cfg())).palavras || []; }
      catch (e) { log("Sem a fala (" + e.message + "). Sigo só com a timeline: selos ficam de fora.", "aviso"); }
    }
    const r = await analisaRevisor(palavras);
    log("Timeline lida: " + r.resumo.planos + " plano(s), " + r.sug.length + " sugestão(ões). Clique numa linha pra ir até o ponto; desmarque o que não quiser e clique em 📍 Marcar na timeline.", "ok");
  };
  $("bRevisar").addEventListener("click", () => tarefa("Revisor da timeline", () => fazRevisar()));
  $("bRevMarcar").addEventListener("click", () => tarefa("Marcar sugestões", async () => {
    if (!rev) throw new Error("Clique em Analisar a timeline primeiro.");
    const l = rev.sug.filter((x) => x.marcado).map((x) => ({ t: x.t, dur: x.dur || 0, nome: x.titulo, coment: x.detalhe, cor: RV_COR[x.tipo] }));
    if (!l.length) throw new Error("Nenhuma sugestão marcada.");
    const r = await jsxJson("mp_marcarRevisor(" + str(JSON.stringify(l)) + ")");
    log(r.feitos + " marcador(es) na timeline" + (r.tirados ? " (troquei os " + r.tirados + " antigos do Revisor)" : "") + ". Roxo = transição, laranja = ritmo, ciano = selo, azul = som, vermelho = problema.", "ok");
    for (const e of r.erros || []) log("  " + e, "aviso");
    try { revAss = (await jsxJson("mp_assinaturaTimeline()")).ass; } catch (e) {}
  }));
  $("bRevLimpar").addEventListener("click", () => tarefa("Tirar marcadores do Revisor", async () => {
    const r = await jsxJson("mp_limparRevisor()");
    log(r.tirados + " marcador(es) do Revisor tirado(s). Os seus marcadores continuam lá.", "ok");
  }));

  // b-roll pela fala de cada janela {ini, d}: busca no índice, pula o que já está em "usados" (nome do arquivo), entra preenchendo a tela
  async function brollsPara(janelas, usados, c, info) {
    const lista = [], ideias = nucleo.lerIdeias(c.ideias);
    if (!srv) log("Carregando a IA de busca (uns segundos)…");
    for (const [k, j] of janelas.entries()) {
      const texto = (rev ? rev.palavras : []).filter((p) => p.t >= j.ini - 0.2 && p.t < j.ini + j.d).map((p) => p.bruto || p.palavra).join(" ");
      const ideia = nucleo.ideiaPara(texto, ideias, k), q = ideia ? ideia.q : nucleo.consultaDe(texto || "pessoa");
      const ops = await opcoesPara({ q, dur: j.d, pasta: ideia ? ideia.pasta : "" }, new Set(), 40);
      const op = ops.find((o) => !usados.has(norm(o.caminho)));
      if (!op) { log("  " + fmt(j.ini) + ": nada no índice para \"" + q + "\"", "aviso"); continue; }
      usados.add(norm(op.caminho));
      lista.push({ arquivo: op.caminho, t: +j.ini.toFixed(3), dur: +j.d.toFixed(3), ini: iniDo(op, j.d), escala: nucleo.escalaCobre(nucleo.dimensoesVideo(op.caminho, c), info.largura, info.altura) });
      log("  " + fmt(j.ini) + " \"" + q + "\" → " + path.basename(op.caminho));
    }
    return lista;
  }

  let revTransTipos = null;   // tipos de transição que o Revisor reveza (o 🪄 Montar edição escolhe pelo estilo)
  // ---------- 🎥 câmera no rosto ----------
  (function () { try { const s = JSON.parse(localStorage.getItem("meupainel_cam") || "{}"); if (s.modo) $("cm_modo").value = s.modo; if (s.forca) $("cm_forca").value = s.forca; } catch (e) {} })();
  for (const k of ["cm_modo", "cm_forca"]) $(k).addEventListener("change", () => { try { localStorage.setItem("meupainel_cam", JSON.stringify({ modo: $("cm_modo").value, forca: $("cm_forca").value })); } catch (e) {} });
  // acha o rosto no vídeo inteiro (uma vez por arquivo; fica guardado)
  function rostoDe(midia, c) {
    const py = path.join(c.estilos || "", ".venv", "Scripts", "python.exe"), sc = path.join(c.estilos || "", "rosto.py");
    if (!fs.existsSync(py) || !fs.existsSync(sc)) return Promise.reject(new Error("Não achei as IAs de estilo em: " + c.estilos + " (⚙️ Ajustes)."));
    const st = fs.statSync(midia), chave = require("crypto").createHash("md5").update(midia + "|" + st.size + "|" + st.mtimeMs).digest("hex").slice(0, 16);
    const out = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "rostos", chave + ".json");
    return new Promise((ok, falha) => {
      const p = cpr.spawn(py, ["-u", sc, midia, out], { cwd: c.estilos, windowsHide: true, env: Object.assign({}, process.env, { PYTHONIOENCODING: "utf-8", GLOG_minloglevel: "2", TF_CPP_MIN_LOG_LEVEL: "3" }) });
      let err = "";
      p.stderr.on("data", (d) => { err = (err + d.toString("utf8")).slice(-1500); });
      p.on("exit", (code) => {
        if (code !== 0) return falha(new Error("Câmera no rosto: a IA falhou em " + path.basename(midia) + ": " + (err.trim().split(/\r?\n/).pop() || code)));
        try { ok(JSON.parse(fs.readFileSync(out, "utf8"))); } catch (e) { falha(e); }
      });
    });
  }
  const fazCamera = async (opc = {}) => {
    const c = cfg(), alvo = await jsxJson("mp_clipesCamera(" + (opc.soV1 ? "true" : "") + ")");
    if (!alvo.clipes.length) throw new Error("Nenhum clipe de vídeo selecionado (e a V1 está vazia).");
    log((alvo.selecao ? alvo.clipes.length + " clipe(s) selecionado(s)" : "Nada selecionado: uso os " + alvo.clipes.length + " clipe(s) da V1") + ". Achando o rosto…");
    const porMidia = {}, lista = [];
    for (const cl of alvo.clipes) {
      if (!cl.midia || !fs.existsSync(cl.midia) || /\.(png|jpe?g|webp|psd|gif)$/i.test(cl.midia)) continue;
      if (!porMidia[cl.midia]) { log("  " + path.basename(cl.midia) + "…"); porMidia[cl.midia] = await rostoDe(cl.midia, c); }
      lista.push(cl);
    }
    // clipes em ordem na timeline: o punch alterna aberto/fechado na sequência em que aparecem
    lista.sort((a, b) => a.ini - b.ini);
    const envio = [], semRosto = [];
    let consertados = 0;
    lista.forEach((cl, k) => {
      const ro = porMidia[cl.midia], cobre = Math.max(alvo.largura / ro.W, alvo.altura / ro.H) * 100;
      // Movimento animado (versão antiga da câmera) ou sem cobrir a tela: deixa ele parado, centrado, cobrindo
      let movEscala = null, mov = cl.mov;
      if (!mov || mov.chaves || mov.s == null || mov.s < cobre - 0.5) { movEscala = +Math.max(cobre, mov && mov.s && !mov.chaves ? mov.s : 0).toFixed(1); mov = { s: movEscala, x: 0.5, y: 0.5 }; consertados++; }
      const r = nucleo.caminhoCamera(ro, Object.assign({}, cl, { mov }), { W: alvo.largura, H: alvo.altura, fps: alvo.fps }, { modo: $("cm_modo").value, forca: $("cm_forca").value, ordem: k });
      if (!r) semRosto.push(fmt(cl.ini)); else envio.push({ tr: cl.tr, ini: cl.ini, chaves: r.chaves, movEscala });
    });
    if (consertados) log("  " + consertados + " clipe(s) com o Movimento animado ou sem cobrir a tela: deixei o Movimento parado, cobrindo o quadro.", "aviso");
    if (!envio.length) throw new Error("Não achei rosto nesses clipes.");
    const r = await jsxJson("mp_cameraRosto(" + str(JSON.stringify(envio)) + ")");
    log(r.feitos + " clipe(s) com câmera no rosto (" + r.chaves + " quadros-chave no efeito Transformar; o Movimento ficou livre pra você). Ctrl+Z desfaz.", "ok");
    if (semRosto.length) log("  Sem rosto visível (ficaram como estavam): " + semRosto.join(", "), "aviso");
    for (const e of r.erros || []) log("  " + e, "aviso");
  };
  $("bCamera").addEventListener("click", () => tarefa("Câmera no rosto", () => fazCamera()));
  $("bCameraTirar").addEventListener("click", () => tarefa("Tirar câmera no rosto", async () => {
    const alvo = await jsxJson("mp_clipesCamera()");
    const r = await jsxJson("mp_cameraRosto(" + str(JSON.stringify(alvo.clipes.map((cl) => ({ tr: cl.tr, ini: cl.ini, tirar: true })))) + ")");
    log("Câmera tirada de " + r.feitos + " clipe(s).", "ok");
  }));

  // ---------- ✅ aplicar o que foi aprovado ----------
  const fazRevAplicar = async (opc = {}) => {
    if (!rev) throw new Error("Clique em Analisar a timeline primeiro.");
    const c = cfg(), info = await jsxJson("mp_info()");
    if (info.nome !== rev.mapa.nome) throw new Error("A sequência aberta mudou (" + info.nome + "). Analise de novo.");
    const sel = rev.sug.filter((x) => x.marcado), de = (t) => sel.filter((x) => x.tipo === t), feitos = [];
    if (!sel.length) throw new Error("Nenhuma sugestão marcada.");
    if ($("rv_copia").checked) { const cp = await jsxJson("mp_copiaSeguranca()"); log("Cópia de segurança: \"" + cp.nome + "\" (no painel Projeto).", "ok"); }
    const sfx = [];   // {arquivo, t} — todos os sons entram juntos no fim
    // 0) enquadramento: escala que preenche o quadro
    const enq = de("enquadre");
    if (enq.length) {
      const r = await jsxJson("mp_escalaClipes(" + str(JSON.stringify(enq.map((x) => ({ tr: x.tr, ini: x.ini, escala: x.escala })))) + ")");
      log(r.feitos + " clipe(s) reenquadrado(s) pra preencher a tela", "ok");
      for (const e of r.erros || []) log("  " + e, "aviso");
      feitos.push(...enq);
    }
    // 1) telas pretas → b-roll do índice, em pedaços de até 4 s; b-roll com texto na tela → troca por outro (mesmo lugar e trilha)
    const telas = sel.filter((x) => x.tipo === "buraco" && x.tela), comTexto = de("texto");
    if (comTexto.length && (!c.python || !c.indice || !fs.existsSync(c.python))) log("B-roll com texto: " + IA_AUSENTE, "aviso");
    else if (comTexto.length) {
      await atualizaUsadosSeq();
      const r0 = await jsxJson("mp_tirarClipes(" + str(JSON.stringify(comTexto.map((x) => ({ tr: x.tr, ini: x.ini })))) + ")");
      for (const e of r0.erros || []) log("  " + e, "aviso");
      const fps = info.fps || 30, qa = (v) => Math.round(v * fps) / fps;
      const porTrilha = {};
      for (const x of comTexto) (porTrilha[x.tr] = porTrilha[x.tr] || []).push({ ini: qa(x.ini), d: qa(x.fim) - qa(x.ini) });
      const usadosT = new Set([...usadosSeq, ...rev.mapa.video.filter((v) => v.midia).map((v) => norm(v.midia))]);
      for (const [tri, jan] of Object.entries(porTrilha)) {
        const lista = await brollsPara(jan, usadosT, c, info);
        if (!lista.length) continue;
        const r = await jsxJson("mp_colocarBrolls(" + str(JSON.stringify(lista)) + ", " + tri + ")");
        log(r.colocados + " b-roll(s) com texto trocado(s) por outro sem texto (V" + r.trilha + ")", "ok");
        for (const e of r.erros || []) log("  " + e, "aviso");
        registraUso(lista.map((x) => x.arquivo));
      }
      feitos.push(...comTexto);
    }
    if (telas.length) {
      if (!c.python || !c.indice || !fs.existsSync(c.python)) log("Telas pretas: " + IA_AUSENTE, "aviso");
      else {
        if (!srv) log("Carregando a IA de busca (uns segundos)…");
        await atualizaUsadosSeq();
        // o que já está na sequência (caminho normalizado) não entra de novo
        const usados = new Set([...usadosSeq, ...rev.mapa.video.filter((v) => v.midia).map((v) => norm(v.midia))]), jan = [];
        for (const x of telas) {
          // pedaços em quadros inteiros (sem sobrar 1 quadro preto entre um e outro)
          const fps = info.fps || 30, qa = (v) => Math.round(v * fps) / fps, n = Math.max(1, Math.ceil(x.dur / 4));
          const bordas = Array.from({ length: n + 1 }, (_, k) => qa(x.t + (x.dur * k) / n));
          for (let k = 0; k < n; k++) jan.push({ ini: bordas[k], d: +(bordas[k + 1] - bordas[k]).toFixed(4) });
        }
        const lista = await brollsPara(jan, usados, c, info);
        if (lista.length) {
          const tri = parseInt($("r_trilha").value, 10);
          const r = await jsxJson("mp_colocarBrolls(" + str(JSON.stringify(lista)) + ", " + tri + ")");
          log(r.colocados + " b-roll(s) nas telas pretas (V" + r.trilha + ")" + (r.pulados ? ", " + r.pulados + " pulado(s)" : ""), "ok");
          for (const e of r.erros || []) log("  " + e, "aviso");
          registraUso(lista.map((x) => x.arquivo)); feitos.push(...telas);
        }
      }
    }
    // 2) planos parados → punch-in que segura até o próximo ponto (alterna fecha/abre dentro do mesmo plano)
    const ritmo = de("ritmo").sort((a, b) => a.t - b.t);
    if (ritmo.length) {
      const pontos = [], porSeg = {};
      for (const x of ritmo) (porSeg[x.seg] = porSeg[x.seg] || []).push(x);
      for (const l of Object.values(porSeg)) l.forEach((x, k) => { if (k % 2 === 0) pontos.push({ t: x.t, ate: l[k + 1] ? l[k + 1].t : x.ate, m: x.avatar ? 1.12 : 1.1 }); });
      const r = await jsxJson("mp_zoomPontos(" + str(JSON.stringify(pontos)) + ")");
      log(r.feitos + " punch-in(s) nos planos parados (Transformar, sem mexer nas chaves que já existiam)", "ok");
      for (const e of r.erros || []) log("  " + e, "aviso");
      feitos.push(...ritmo);
    }
    // 3) transições (efeito nos dois lados do corte) + whoosh no pico
    const trans = de("transicao");
    if (trans.length) {
      const fx = trans.filter((x) => x.trans !== "luz" && x.trans !== "flash").map((x) => ({ t: x.t, tipo: x.trans, d: revTransDur }));
      if (fx.length) { const r = await jsxJson("mp_transicoes(" + str(JSON.stringify(fx)) + ")"); log(r.feitos + " transição(ões) nos clipes", "ok"); for (const e of r.erros || []) log("  " + e, "aviso"); }
      await sobreposicoesTransicao(trans, c, info);
      const kit = kitAtual(c);
      for (const x of trans) sfx.push(...sonsTrans(x.trans, c, x.t, kit));
      feitos.push(...trans);
    }
    for (const x of de("som")) { const l = sonsTrans("deslize", c, x.t); if (l.length) { sfx.push(...l); feitos.push(x); } }
    // 4) selos: renderiza tudo de uma vez e põe numa trilha nova no topo, com ding (número) ou pop (palavra)
    const selos = de("selo");
    if (selos.length) {
      if (!c.hyperframes || !fs.existsSync(c.hyperframes)) log("Selos: não achei o HyperFrames (" + c.hyperframes + ").", "aviso");
      else {
        const pasta = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "selos"); fs.mkdirSync(pasta, { recursive: true });
        const t0 = Date.now();
        // com legenda na tela, o selo sobe (não briga com ela)
        const temLeg = rev.mapa.video.some((v) => /legenda/i.test((v.nome || "") + " " + (v.midia || "")) && selos.some((x) => { const a = x.t + 0.03, b = x.t + Math.min(2.6, Math.max(1.3, x.dur || 1.6)) - 0.03; return v.ini < b && v.fim > a; }));   // tempo real do selo, sem a folga
        log("  " + (temLeg ? "Tem legenda embaixo de algum selo: os selos sobem pro alto da tela." : "Nenhuma legenda embaixo dos selos: eles ficam no centro."));
        const pecas = await nucleo.renderizarSelos({ selos, largura: info.largura, altura: info.altura, fps: info.fps, pasta, cfg: c, log, topo: temLeg ? 27 : 66 });
        log("  render dos selos pronto em " + Math.round((Date.now() - t0) / 1000) + " s", "ok");
        const tt = await jsxJson("mp_trilhaTopo()");
        const r = await jsxJson("mp_colocarVideos(" + str(JSON.stringify(pecas)) + ", " + (tt.trilha - 1) + ", \"Selos\")");
        log(r.colocados + " selo(s) na V" + r.trilha + (tt.criada ? " (trilha nova)" : ""), "ok");
        for (const e of r.erros || []) log("  " + e, "aviso");
        for (const x of selos) { const a = (/\b(reais|real|dinheiro)\b|r\$/i.test(x.texto || "") && somBanco("dinheiro")) || path.join(c.pastaSfx || "", x.num ? "ding.wav" : "pop.wav"); if (fs.existsSync(a)) sfx.push({ arquivo: a, t: x.t + 0.05 }); }   // valor em reais = som de dinheiro
        feitos.push(...selos);
      }
    }
    // 5) sons (whoosh no pico do corte, ding/pop no selo)
    if (sfx.length) {
      const pico = await sonsNoPico(sfx.filter((x) => x.pico), c), resto = await prepLista(sfx.filter((x) => !x.pico).map(({ arquivo, t }) => ({ arquivo, t })), c);
      if (sfx.some((x) => x.camada > 0)) await jsxJson("mp_garanteAudio(" + (c.trilha + 2) + ")");   // reforço (impacto) numa trilha embaixo
      const r = await jsxJson("mp_inserir(" + str(JSON.stringify([...pico, ...resto])) + ", " + c.trilha + ", \"SFX\", true)");
      log(r.inseridos + " som(ns) na A" + (c.trilha + 1) + " (whoosh nas transições, ding/pop nos selos)", "ok");
    }
    const manuais = sel.filter((x) => x.tipo === "piscando" || x.tipo === "legenda" || (x.tipo === "buraco" && !x.tela));
    if (manuais.length) log(manuais.length + " sugestão(ões) ficam com você (cortes piscando, buracos de quadros, legenda): são ajustes de corte que o painel não faz sozinho.", "aviso");
    guardaFeitos(rev.mapa.nome, feitos);
    try { await jsxJson("mp_limparRevisor()"); } catch (e) {}
    await analisaRevisor(rev.palavras);
    log("Pronto: " + feitos.length + " sugestão(ões) aplicadas. Ctrl+Z desfaz passo a passo" + ($("rv_copia").checked ? ", e a cópia de segurança está no painel Projeto" : "") + ".", "ok");
  };
  $("bRevAplicar").addEventListener("click", () => tarefa("Aplicar sugestões do Revisor", () => fazRevAplicar()));
  // "tempo real": a cada 5 s compara a impressão digital da timeline e reanalisa se mudou (sem transcrever de novo)
  setInterval(async () => {
    if (!$("rv_auto").checked || !rev || ocupado || !$("aba-rev").classList.contains("on")) return;
    let a = ""; try { a = (await jsxJson("mp_assinaturaTimeline()")).ass; } catch (e) { return; }
    if (!a || a === revAss) return;
    try { const r = await analisaRevisor(rev.palavras); log("🔎 Timeline mudou: " + r.sug.length + " sugestão(ões) agora.", "fraco"); } catch (e) {}
  }, 5000);

  // ---------- 🎨 pintar a seleção (cor que o painel consegue ler) ----------
  $("bPintarSel").addEventListener("click", () => tarefa("Pintar a seleção", async () => {
    const cor = parseInt($("l_cor").value, 10), sel = await jsxJson("mp_selecaoTrechos()");
    if (!sel.trechos.length) throw new Error("Nenhum clipe selecionado. Selecione os clipes na timeline (Ctrl+clique) e tente de novo.");
    const fps = (await jsxJson("mp_info()")).fps || 30, q = (x) => Math.round(x * fps) / fps;
    const tr = sel.trechos.map((t) => ({ ini: q(t.ini), fim: q(t.fim) })).filter((t) => t.fim > t.ini);
    const r = await jsxJson("mp_pintarTrechos(" + str(JSON.stringify(tr)) + ", " + cor + ", -1)");
    log(tr.length + " trecho(s) pintado(s) de " + (CORES_ROT[cor] || "cor " + cor) + " (" + r.pedacos + " pedaço(s) na V1/A1). Agora a legenda, o b-roll e a exportação por cor enxergam essa cor.", "ok");
    for (const e of r.erros || []) log("  " + e, "aviso");
  }));

  // ---------- 🎭 trechos do avatar (HeyGen) ----------
  (function () { try { const v = localStorage.getItem("meupainel_avcob"); if (v) $("v_cob").value = v; } catch (e) {} })();
  $("v_cob").addEventListener("change", () => { try { localStorage.setItem("meupainel_avcob", $("v_cob").value); } catch (e) {} if (av) { av.lista = nucleo.trechosAvatar(av.palavras, { secoes: av.secoes, blocos: av.blocos, cobertura: parseFloat($("v_cob").value) }); aplicaIA(); desenhaAv(); } });
  let av = null; // { palavras, secoes, blocos, lista, info, arq, E (vetores das frases p/ a IA) }
  // 🤖 sugestão aprendida com os seus criativos (avatar-modelo.json): "% avatar" ao lado de cada frase
  let avModelo = null;
  function aplicaIA() {
    if (!av || !av.E || av.E.length !== av.lista.length || !avModelo) return;
    const p = nucleo.probAvatar(av.lista, av.E, av.blocos, avModelo);
    av.lista.forEach((x, i) => { x.ia = p[i]; });
  }
  async function iaAvatar() {
    if (!avModelo) avModelo = JSON.parse(fs.readFileSync(path.join(DIR, "avatar-modelo.json"), "utf8"));
    const r = await pedir({ cmd: "frases", textos: av.lista.map((x) => x.texto) });
    av.E = r.vet; aplicaIA();
  }
  function desenhaAv() {
    const box = $("v_res"); box.innerHTML = "";
    if (!av) { $("v_acoes").style.display = "none"; return; }
    const segs = nucleo.segmentosAvatar(av.lista), durAv = segs.reduce((a, x) => a + x.fim - x.ini, 0);
    const r = document.createElement("div"); r.className = "resumo";
    r.textContent = segs.length + " trecho(s) de avatar · " + durAv.toFixed(1) + " s" + (av.blocos.length > 1 ? " · " + av.blocos.length + " criativos" : "");
    box.appendChild(r);
    if (av.lista.some((x) => x.ia != null)) {
      const sim = av.lista.filter((x) => x.ia >= 0.5), junto = av.lista.filter((x) => (x.ia >= 0.5) === !!x.marcado).length;
      const ri = document.createElement("small"); ri.className = "desc";
      ri.textContent = "🤖 A IA treinada nos seus criativos sugere " + sim.length + " frase(s) de avatar · concorda com as regras em " + Math.round(100 * junto / av.lista.length) + "%. O % aparece ao lado de cada frase.";
      const bi = document.createElement("button"); bi.textContent = "🤖 Marcar como a IA sugere"; bi.style.marginTop = "4px";
      bi.addEventListener("click", () => { av.lista.forEach((x) => { if (x.ia != null) x.marcado = x.ia >= 0.5; }); desenhaAv(); log("Marquei as frases que a IA sugeriu. Dá pra ajustar uma a uma na lista.", "ok"); });
      box.appendChild(ri); box.appendChild(bi);
    }
    let ultimo = "";
    av.lista.forEach((x) => {
      const cab = (av.blocos.length > 1 ? "Criativo " + (x.bloco + 1) + " · " : "") + (x.secao || "");
      if (cab && cab !== ultimo) { const h = document.createElement("small"); h.className = "desc"; h.style.marginTop = "6px"; h.style.color = "#c8b1ff"; h.textContent = cab; box.appendChild(h); ultimo = cab; }
      const d = document.createElement("label"); d.className = "check take";
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = x.marcado;
      cb.addEventListener("change", () => { x.marcado = cb.checked; desenhaAv(); });
      const sp = document.createElement("span"); sp.textContent = x.ini.toFixed(1) + "s  " + x.texto + (x.motivo ? "  · " + x.motivo : "");
      if (x.marcado) sp.style.color = "#ff9ad5";
      if (x.ia != null) { const b = document.createElement("b"); b.textContent = "  🤖 " + Math.round(100 * x.ia) + "%"; b.style.fontWeight = "600"; b.style.color = x.ia >= 0.5 ? "#ff9ad5" : "#9a92b0"; b.title = "Chance de ser avatar, pelo que a IA aprendeu dos seus criativos"; sp.appendChild(b); }
      sp.addEventListener("click", (e) => { e.preventDefault(); jsx("mp_irPara(" + x.ini + ")"); });
      d.appendChild(cb); d.appendChild(sp); box.appendChild(d);
    });
    $("v_acoes").style.display = segs.length ? "block" : "none";
  }
  $("bAvAnalisar").addEventListener("click", () => tarefa("Escolher trechos do avatar", async () => {
    const c = cfg();
    const { info, arq, palavras } = await falaDaSequencia(c);
    const { clipes } = await jsxJson("mp_clipes()");
    const blocos = nucleo.blocosDeClipes(clipes);
    let secoes = [], pal = palavras;
    const arqSec = arq.replace(/\.json$/, ".secoes.json");
    if (fs.existsSync(arqSec)) secoes = JSON.parse(fs.readFileSync(arqSec, "utf8"));
    else {
      // sequência sem corte: as marcações ainda estão na fala; usa e tira elas das frases
      const mk = nucleo.marcasDeSecao(palavras);
      secoes = mk.map((m) => ({ secao: m.secao, t: m.f }));
      pal = palavras.filter((p) => !mk.some((m) => p.t >= m.t - 0.01 && p.f <= m.f + 0.01));
    }
    if (secoes.length) log("Partes: " + secoes.map((x) => x.secao + " em " + fmt(x.t)).join(", "));
    av = { info, palavras: pal, secoes, blocos, clipes };
    av.lista = nucleo.trechosAvatar(pal, { secoes, blocos, cobertura: parseFloat($("v_cob").value) });
    desenhaAv(); $("caixaAvatar").open = true;
    log(nucleo.segmentosAvatar(av.lista).length + " trecho(s) de avatar escolhidos pelo contexto. Revise na lista.", "ok");
    try { await iaAvatar(); desenhaAv(); log("🤖 Sugestão da IA pronta: o % de cada frase está na lista (≥ 50% = ela colocaria avatar).", "ok"); }
    catch (e) { log("🤖 Sugestão da IA indisponível agora (" + String(e.message || e).slice(0, 120) + "). As regras continuam valendo.", "fraco"); }
  }));
  const segsAv = async () => {
    if (!av) throw new Error("Clique em Escolher os trechos primeiro.");
    const fps = (await jsxJson("mp_info()")).fps || 30, q = (x) => Math.round(x * fps) / fps;
    return nucleo.segmentosAvatar(av.lista).map((x) => ({ ...x, ini: q(x.ini), fim: q(x.fim) })).filter((x) => x.fim > x.ini);
  };
  $("bAvPintar").addEventListener("click", () => tarefa("Pintar trechos do avatar", async () => {
    const segs = await segsAv();
    const r = await jsxJson("mp_pintarTrechos(" + str(JSON.stringify(segs.map((x) => ({ ini: x.ini, fim: x.fim })))) + ", 6, 5)");
    log(r.trechos + " trecho(s) de avatar em rosa (" + r.pedacos + " pedaço(s) na V1/A1, bin \"Avatar (trechos)\"); o resto ficou verde.", "ok");
    for (const e of r.erros || []) log("  " + e, "aviso");
    log("Se mexer nos clipes depois de pintar, clique em Escolher os trechos de novo antes de exportar.");
  }));
  (function () { try { const o = JSON.parse(localStorage.getItem("meupainel_avexp") || "{}"); if (o.junto != null) $("v_junto").checked = o.junto; if (o.pausa != null) $("v_pausa").value = o.pausa;
    if (o.primeiro != null) $("v_primeiro").value = o.primeiro; if (o.sufixo != null) $("v_sufixo").value = o.sufixo; if (o.pasta != null) $("v_pasta").value = o.pasta;
    if (o.cor != null) $("v_cor").value = o.cor; if (o.trilha != null) $("v_trilha").value = o.trilha; if (o.etiqueta != null) $("v_etiqueta").value = o.etiqueta; } catch (e) {} })();
  const CORES_ROT = ["Violeta","Íris","Caribe","Lavanda","Cerúleo","Floresta","Rosa","Manga","Roxo","Azul","Verde-azulado","Magenta","Bronzeado","Verde","Marrom","Amarelo"];
  const pintaSelCor = () => { const o = $("v_cor").selectedOptions[0]; $("v_cor").style.color = o ? o.style.color : ""; };
  const etiquetaAv = () => ($("v_etiqueta").value.trim() || ($("v_cor").value === "6" ? "avatar" : CORES_ROT[+$("v_cor").value].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")));
  // nome dos arquivos: "C175" + complemento; os criativos seguintes vão numerando (C176, C177...)
  const nomeAv = () => {
    const txt = ($("v_primeiro").value || $("e_primeiro").value || "C1").trim(), m = /^(.*?)(\d+)$/.exec(txt);
    return { pre: m ? m[1] : txt + "_", num0: m ? parseInt(m[2], 10) : 1, suf: $("v_sufixo").value.trim() };
  };
  const exemploAv = () => { const n = nomeAv(), e = etiquetaAv(); $("v_exemplo").textContent = "Ex.: " + n.pre + n.num0 + n.suf + "_" + e + ".mp3, " + n.pre + (n.num0 + 1) + n.suf + "_" + e + ".mp3…"; };
  const salvaAv = () => { try { localStorage.setItem("meupainel_avexp", JSON.stringify({ junto: $("v_junto").checked, pausa: $("v_pausa").value, primeiro: $("v_primeiro").value, sufixo: $("v_sufixo").value, pasta: $("v_pasta").value,
    cor: $("v_cor").value, trilha: $("v_trilha").value, etiqueta: $("v_etiqueta").value })); } catch (e) {} };
  for (const k of ["v_junto", "v_pausa", "v_primeiro", "v_sufixo", "v_pasta", "v_cor", "v_trilha", "v_etiqueta"]) $(k).addEventListener("change", () => { pintaSelCor(); exemploAv(); salvaAv(); });
  $("v_etiqueta").addEventListener("input", exemploAv);
  pintaSelCor();
  const trilhaCor = () => { const v = $("v_trilha").value; return { tipo: v[0], idx: parseInt(v.slice(1), 10) || 0 }; };
  $("bCores").addEventListener("click", () => tarefa("Cores usadas", async () => {
    const t = trilhaCor(), r = await clipesDaCor(-99, t.tipo, t.idx);
    const cont = {}; for (const c of r.todos) cont[c.rot] = (cont[c.rot] || 0) + 1;
    const txt = Object.keys(cont).map(Number).sort((a, b) => cont[b] - cont[a]).map((k) => (CORES_ROT[k] || "sem cor") + ": " + cont[k]).join(" · ");
    $("v_coresUsadas").textContent = "Na " + r.fonte + ": " + (txt || "nada");
    log("Cores na " + r.fonte + ": " + (txt || "nada"));
  }));
  $("v_pastaBtn").addEventListener("click", () => {
    const r = window.cep && window.cep.fs.showOpenDialog(false, true, "Pasta dos áudios do avatar", $("v_pasta").value || null);
    if (r && r.data && r.data[0]) { $("v_pasta").value = r.data[0]; salvaAv(); log("Áudios do avatar vão pra: " + r.data[0], "ok"); }
  });
  $("v_abrir").addEventListener("click", () => { const p = $("v_pasta").value.trim(); if (p && fs.existsSync(p)) require("child_process").exec('explorer "' + p + '"'); else log("Escolha uma pasta que exista (📁).", "aviso"); });
  for (const k of ["v_primeiro", "v_sufixo"]) $(k).addEventListener("input", exemploAv);
  exemploAv();
  $("bAvExportar").addEventListener("click", () => tarefa("Exportar trechos por cor (.mp3)", async () => {
    const c = cfg(), info = await jsxJson("mp_info()");
    const corN = parseInt($("v_cor").value, 10), corNome = CORES_ROT[corN], tc = trilhaCor(), etq = etiquetaAv();
    const r = await clipesDaCor(corN, tc.tipo, tc.idx);
    if (!r.clipes.length) throw new Error("Não achei clipes " + corNome + " na " + r.fonte + ". Clique em 🔍 pra ver as cores dessa trilha.");
    const blocos = nucleo.blocosRosa(r.clipes);
    const criativos = nucleo.blocosDeClipes(r.todos);   // criativos = grupos de clipes separados por espaço vazio
    // partes (H1/H2/corpo) guardadas no corte, se houver
    let secoes = [];
    try { const arq = arqTransc(info, (await jsxJson("mp_clipes()")).clipes).replace(/\.json$/, ".secoes.json"); if (fs.existsSync(arq)) secoes = JSON.parse(fs.readFileSync(arq, "utf8")); } catch (e) {}
    const secaoEm = (t) => { let sc = "corpo"; for (const x of [...secoes].sort((a, b) => a.t - b.t)) if (x.t <= t + 0.05) sc = x.secao; return sc; };
    const { pre, num0, suf } = nomeAv();
    const raiz = info.projeto ? path.dirname(info.projeto) : path.join(require("os").homedir(), "Documents");
    const escolhida = $("v_pasta").value.trim();
    const pasta = escolhida ? escolhida : path.join(raiz, "Trechos por cor", info.nome.replace(/[\\/:*?"<>|]/g, "_") + "-" + carimbo());
    fs.mkdirSync(pasta, { recursive: true });
    log(r.clipes.length + " pedaço(s) " + corNome + " na " + r.fonte + " → " + blocos.length + " bloco(s)" + (criativos.length > 1 ? " em " + criativos.length + " criativos" : ""));
    const cont = {}, linhas = [];
    const criDe0 = (b) => Math.max(0, criativos.findIndex((cr) => b.ini >= cr.ini - 0.05 && b.ini < cr.fim + 0.05));
    {
      const previstos = new Set(), cnt = {};
      for (const b of blocos) {
        if ($("v_junto").checked) previstos.add(pre + (num0 + criDe0(b)) + suf + "_" + etq + ".mp3");
        else { const ch = pre + (num0 + criDe0(b)) + suf + "_" + secaoEm(b.ini); cnt[ch] = (cnt[ch] || 0) + 1; previstos.add(ch + "_" + etq + "_" + cnt[ch] + ".mp3"); }
      }
      const ja = [...previstos].filter((n) => fs.existsSync(path.join(pasta, n)));
      if (ja.length && !window.confirm("Já existem nesta pasta:\n" + ja.join("\n") + "\n\nSubstituir?")) { log("Exportação cancelada (os arquivos já existiam em " + pasta + ").", "aviso"); return; }
    }
    const criDe = (b) => Math.max(0, criativos.findIndex((cr) => b.ini >= cr.ini - 0.05 && b.ini < cr.fim + 0.05));
    if ($("v_junto").checked) {
      // um .mp3 por criativo: todos os blocos rosa dele em ordem, com uma pausa curta entre eles
      const pausa = parseFloat($("v_pausa").value) || 0, porCri = {};
      for (const b of blocos) (porCri[criDe(b)] = porCri[criDe(b)] || []).push(b);
      for (const k of Object.keys(porCri).map(Number).sort((a, b) => a - b)) {
        const nome = pre + (num0 + k) + suf + "_" + etq + ".mp3", pedacos = [], marcas = [];
        let cursor = 0;
        porCri[k].forEach((b, j) => {
          if (j > 0) cursor += pausa;
          marcas.push("  bloco " + (j + 1) + ": começa em " + cursor.toFixed(2) + " s do .mp3  (na timeline: " + fmt(b.ini) + " – " + fmt(b.fim) + ", " + secaoEm(b.ini) + ")");
          b.clipes.forEach((i, q) => {
            const cl = r.clipes[i]; if (!cl.midia) return;
            pedacos.push({ clipe: i, ini: cl.entrada, fim: cl.saida, t: q === 0 ? cursor : undefined });
            cursor += cl.saida - cl.entrada;
          });
        });
        if (!pedacos.length) { log("  " + nome + ": mídia não encontrada", "aviso"); continue; }
        const dur = await nucleo.audioDosPedacos(pedacos, r.clipes, path.join(pasta, nome), c);
        linhas.push(nome + "  (" + porCri[k].length + " bloco(s), " + dur.toFixed(1) + " s)", ...marcas, "");
        log("  " + nome + " · " + porCri[k].length + " bloco(s) · " + dur.toFixed(1) + " s");
      }
      fs.writeFileSync(path.join(pasta, escolhida ? "trechos-" + etq + "-" + carimbo() + ".txt" : "trechos.txt"), linhas.join("\r\n"), "utf8");
      log(Object.keys(porCri).length + " .mp3 (um por criativo) em " + pasta, "ok");
      try { require("child_process").exec('explorer "' + pasta + '"'); } catch (e) {}
      return;
    }
    for (const b of blocos) {
      const k = criDe(b);
      const chave = pre + (num0 + k) + suf + "_" + secaoEm(b.ini);
      cont[chave] = (cont[chave] || 0) + 1;
      const nome = chave + "_" + etq + "_" + cont[chave] + ".mp3";
      const pedacos = b.clipes.map((i) => ({ clipe: i, ini: r.clipes[i].entrada, fim: r.clipes[i].saida })).filter((p) => r.clipes[p.clipe].midia);
      if (!pedacos.length) { log("  " + nome + ": mídia não encontrada", "aviso"); continue; }
      const dur = await nucleo.audioDosPedacos(pedacos, r.clipes, path.join(pasta, nome), c);
      linhas.push(nome + "  (" + fmt(b.ini) + " – " + fmt(b.fim) + ", " + dur.toFixed(1) + " s, " + b.clipes.length + " pedaço(s))");
      log("  " + nome + " · " + dur.toFixed(1) + " s");
    }
    fs.writeFileSync(path.join(pasta, escolhida ? "trechos-" + etq + "-" + carimbo() + ".txt" : "trechos.txt"), linhas.join("\r\n"), "utf8");
    log(linhas.length + " .mp3 (" + corNome + ") em " + pasta, "ok");
    try { require("child_process").exec('explorer "' + pasta + '"'); } catch (e) {}
  }));

  // ---------- log: copiar e limpar ----------
  $("bCopiar").addEventListener("click", () => {
    const texto = Array.from(logEl.children).map((d) => d.textContent).join("\n");
    const ta = document.createElement("textarea"); ta.value = texto; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
    const b = $("bCopiar"), antes = b.textContent; b.textContent = ok ? "✅ Copiado!" : "❌ Não copiou"; setTimeout(() => (b.textContent = antes), 1500);
  });
  $("bLimpar").addEventListener("click", () => { logEl.innerHTML = ""; });

  log("Feital Studio carregado. Comece por \"Testar conexão\".");
})();
