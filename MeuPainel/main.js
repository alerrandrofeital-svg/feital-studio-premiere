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
  async function prepSom(arq, c) {
    let a = arq;
    if ($("s_bib").checked) { const cat = nucleo.categoriaDoSom(a); if (cat) { const x = nucleo.sfxDaBiblioteca(cat, nucleo.bibliotecaSfx(pastasBib())); if (x) a = x; } }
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
  const LEG_CAMPOS = ["l_estilo", "l_destaques", "l_trilha", "l_bloop", "l_cor_on", "l_cor", "l_cor_tri", "l_leve"];
  let estilos = [];
  try { estilos = nucleo.listarEstilos(); } catch (e) { log("Não consegui ler os estilos: " + e.message, "erro"); }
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
      for (const p of pal) for (const w of p.txt.split(" ").filter(Boolean)) { const n = nucleo.normalizar(w); if (n) bruta.push({ palavra: n.replace(/ /g, ""), bruto: w, t: p.t, f: p.f, chave: !!p.chave }); }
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
    if ($("l_cor_on").checked) { L.cor = parseInt($("l_cor").value, 10); L.corTri = $("l_cor_tri").value; }
    const tv = await jsxJson(`mp_checaTrilha(${parseInt(L.trilha, 10)})`); log(`Trilha de destino: V${tv.trilha}${tv.criada ? " (criei uma trilha nova)" : " (vazia)"}`);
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
    const pecas = await nucleo.renderizarLegenda({ palavras: job.palavras, estilo: L.estilo, perso: persoDe(L.estilo), leve: $("l_leve").value || "faixa", limites: job.limites || null, largura: info.largura, altura: info.altura, fps: info.fps, dur: info.duracao, pasta: job.pasta, cfg: c, log,
      progresso: (txt, nova) => { if (nova || !linhaRender) { linhaRender = log(txt); if (nova) linhaRender = null; } else { linhaRender.textContent = txt; logEl.scrollTop = logEl.scrollHeight; } } });
    log(`  render pronto em ${Math.round((Date.now() - t0) / 1000)} s: ${pecas.length} pedaço(s)`, "ok");
    const r = await jsxJson(`mp_colocarVideos(${str(JSON.stringify(pecas))}, ${tv.trilha - 1})`);
    log(`Legenda colocada na V${r.trilha} (${r.colocados} pedaço(s))`, "ok");
    for (const e of r.erros || []) log("  " + e, "aviso");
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
    const { info, palavras: brutas, arq: transc } = await falaDaSequencia(c);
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
    await renderEColoca({ pasta, palavras: deslocaFino(palavras), leg }, info, c);
  };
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
    await renderEColoca({ pasta: ed.pasta, palavras: deslocaFino(palavras), leg }, info, c);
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
    if (usadosSeq.has(norm(r.caminho))) { const u = document.createElement("span"); u.className = "selo us"; u.textContent = compacto ? "usado" : "já usado neste bloco"; q.appendChild(u); }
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
    const r = await pedir({ cmd: "buscar", q, n: 24, tipo: $("b_tipo").value || null, maxdur: parseFloat($("b_dur").value) || 0 });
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
      if (pal.length && pal[0].v === 2) { log("Reaproveitando a transcrição de \"" + info.nome + "\" (os clipes da " + fonte + " não mudaram)"); return { info, arq, palavras: pal }; }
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
    const r = await pedir({ cmd: "buscar", q: tr.q, n, tipo: "video", maxdur: 60 });
    const ok = r.resultados.filter((x) => !ev(x.caminho) && (x.duracao || 0) >= tr.dur + 0.2);
    tr.n = n; tr.fim = r.resultados.length < n;   // fim = o índice não tem mais nada pra essa busca
    // pasta preferida (do dicionário de ideias) sobe na lista, sem esconder o resto
    const pf = (tr.pasta || "").toLowerCase(), daPasta = (x) => pf && x.caminho.toLowerCase().includes(pf);
    const ord = pf ? [...ok.filter(daPasta), ...ok.filter((x) => !daPasta(x))] : ok;
    return [...ord.filter((x) => !usados.has(x.caminho)), ...ord.filter((x) => usados.has(x.caminho))];
  }
  const iniDo = (op, dur) => Math.max(0, Math.min(1.0, ((op.duracao || dur) - dur) / 3));

  function desenhaAuto() {
    const box = $("r_lista"); box.innerHTML = "";
    $("r_acoes").style.display = auto.length ? "flex" : "none";
    auto.forEach((tr, i) => {
      const d = document.createElement("div"); d.className = "trecho" + (tr.marcado ? "" : " off");
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = tr.marcado;
      cb.addEventListener("change", () => { tr.marcado = cb.checked; d.classList.toggle("off", !cb.checked); });
      const corpo = document.createElement("div"); corpo.className = "corpo";
      const fala = document.createElement("div"); fala.className = "fala"; fala.title = "Clique pra levar a agulha até aqui";
      const b = document.createElement("b"); b.textContent = `${tr.ini.toFixed(1)}s · ${tr.dur.toFixed(1)}s`; fala.appendChild(b); fala.appendChild(document.createTextNode(tr.texto));
      fala.addEventListener("click", () => jsx(`mp_irPara(${tr.ini})`));
      const q = document.createElement("input"); q.className = "q" + (tr.ideia ? " ideia" : ""); q.value = tr.q; q.title = "Busca usada. Edite e aperte Enter pra buscar de novo.";
      q.addEventListener("keydown", (e) => { if (e.key !== "Enter") return; tarefa("Buscar de novo", async () => {
        tr.q = q.value.trim(); const usados = new Set(auto.filter((x, k) => k !== i && x.escolha).map((x) => x.escolha.caminho));
        tr.ops = await opcoesPara(tr, usados); tr.ver = 6; tr.escolha = tr.ops[0] || null; tr.padrao = tr.escolha ? tr.escolha.caminho : null; desenhaAuto(); log(`Trecho ${tr.ini.toFixed(1)}s: ${tr.ops.length} opções pra "${tr.q}"`);
      }); });
      const ops = document.createElement("div"); ops.className = "ops";
      if (!tr.ops.length) { const v = document.createElement("div"); v.className = "vazio"; v.textContent = "Nada bom achado. Mude a busca acima."; ops.appendChild(v); }
      const ver = tr.ops.slice(0, tr.ver || 6);
      if (tr.escolha && !ver.includes(tr.escolha)) ver.unshift(tr.escolha);
      for (const op of ver) {
        const o = document.createElement("div"); o.className = "op" + (tr.escolha === op ? " sel" : ""); o.title = op.caminho;
        o.addEventListener("click", () => { tr.escolha = op; tr.marcado = true; desenhaAuto(); });
        const du = document.createElement("span"); du.textContent = Math.round(op.duracao || 0) + "s";
        const qo = quadroScrub(op); selos(qo, op, true); o.appendChild(qo); o.appendChild(du); ops.appendChild(o);
      }
      if (tr.ops.length > (tr.ver || 6) || (!tr.fim && tr.ops.length)) {
        const mais = document.createElement("div"); mais.className = "op mais"; mais.textContent = "➕ mais"; mais.title = "Mostrar outros vídeos pra esta busca";
        mais.title = "Abrir a galeria com todas as opções deste trecho";
        mais.addEventListener("click", () => abrirGaleria(tr));
        ops.appendChild(mais);
      }
      corpo.appendChild(fala); corpo.appendChild(q); corpo.appendChild(ops);
      d.appendChild(cb); d.appendChild(corpo); box.appendChild(d);
    });
  }

  // ---------- galeria de b-roll (abre no "➕ mais") ----------
  let galTr = null, galVideo = null;
  const pastaDe = (p) => { const partes = String(p).split(/[\\/]/); return partes.slice(-2, -1)[0] || ""; };
  function paraVideo() { if (galVideo) { try { galVideo.pause(); galVideo.removeAttribute("src"); galVideo.load(); galVideo.remove(); } catch (e) {} galVideo = null; } }
  function fecharGaleria() { paraVideo(); $("galeria").style.display = "none"; galTr = null; desenhaAuto(); }
  function desenhaGaleria() {
    const tr = galTr; if (!tr) return;
    const grade = $("g_grade"); paraVideo(); grade.innerHTML = "";
    const usados = new Set(auto.filter((x) => x !== tr && x.escolha && x.marcado).map((x) => x.escolha.caminho));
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
      d.addEventListener("click", () => { tr.escolha = op; tr.marcado = true; log(`Trecho ${tr.ini.toFixed(1)}s: escolhido ${op.caminho.split(/[\\/]/).pop()}`, "ok"); fecharGaleria(); });
      grade.appendChild(d);
    }
  }
  async function galeriaBuscar(n) {
    const tr = galTr; if (!tr) return;
    const rolagem = $("g_grade").scrollTop;
    const usados = new Set(auto.filter((x) => x !== tr && x.escolha && x.marcado).map((x) => x.escolha.caminho));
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
    for (const [i, t] of trechos.entries()) {
      const base = nucleo.consultaDe(t.texto), ideia = nucleo.ideiaPara(t.texto, ideias, i);
      const q = ideia ? ideia.q : (base.split(" ").length < 3 ? (ant + " " + base).trim() : base); ant = base;   // dicionário de ideias > frase > contexto da anterior
      const tr = { ...t, q, ideia: !!ideia, pasta: ideia ? ideia.pasta : "", marcado: i % freq === 0, ops: [], escolha: null, ver: 6 };
      tr.ops = await opcoesPara(tr, usados); tr.escolha = tr.ops.find((o) => !usados.has(o.caminho)) || tr.ops[0] || null;
      tr.padrao = tr.escolha ? tr.escolha.caminho : null;
      if (tr.escolha && tr.marcado) usados.add(tr.escolha.caminho);
      auto.push(tr);
    }
    desenhaAuto(); $("caixaAuto").open = true;
    log(`Pronto: ${auto.filter((x) => x.marcado).length} trechos marcados em "${info.nome}". Revise e clique em "Colocar os marcados".`, "ok");
  };
  $("bAuto").addEventListener("click", () => tarefa("B-roll automático pela fala", fazSugerirBroll));

  $("bAutoNada").addEventListener("click", () => { auto.forEach((t) => (t.marcado = false)); desenhaAuto(); });
  const fazColocarBroll = async () => {
    const lista = auto.filter((t) => t.marcado && t.escolha).map((t) => ({ arquivo: t.escolha.caminho, t: t.ini, dur: t.dur, ini: iniDo(t.escolha, t.dur) }));
    if (!lista.length) throw new Error("Nenhum trecho marcado com b-roll escolhido.");
    const tri = parseInt($("r_trilha").value, 10);
    log(`Colocando ${lista.length} b-roll(s) na V${tri + 1}…`);
    const r = await jsxJson(`mp_colocarBrolls(${str(JSON.stringify(lista))}, ${tri})`);
    log(`Pronto: ${r.colocados} b-roll(s) na V${r.trilha}${r.pulados ? `, ${r.pulados} pulado(s) porque já tinha clipe ali` : ""} (bin "B-roll automático")`, "ok");
    if (r.audioTirado) log(`Tirei o áudio que veio junto com os b-rolls (${r.audioTirado}) e recoloquei ${r.restaurados} áudio(s) que ele tinha apagado.`, "aviso");
    for (const e of r.erros || []) log("  " + e, "aviso");
    {
      const feitos = auto.filter((t) => t.marcado && t.escolha), itens = [];
      let trocas = 0;
      for (const t of feitos) {
        const trocou = t.padrao && t.escolha.caminho !== t.padrao;
        itens.push({ caminho: t.escolha.caminho, q: t.q, w: trocou ? 1 : 0.4 });
        if (trocou) {
          trocas++;
          const i = t.ops.findIndex((o) => o.caminho === t.escolha.caminho);
          for (const o of t.ops.slice(0, Math.min(Math.max(i, 0), 3))) if (o.caminho !== t.escolha.caminho) itens.push({ caminho: o.caminho, q: t.q, w: -0.25 });
        }
      }
      await aprende(itens, "✨ Aprendi com " + feitos.length + " escolha(s)" + (trocas ? " (" + trocas + " em que você trocou a sugestão)" : "") + ". As próximas buscas parecidas já vêm com elas no topo.");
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
  function montaVersoes() {
    let n = -1, k = 1;
    exp.pecas.forEach((p, i) => {
      if (i > 0 && p.link) k++; else { n++; k = 1; }
      p.auto = nomeVersao(n, k);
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
  const T_NOMES = { deslize: "deslize", zoomin: "zoom in", zoomout: "zoom out", glitch: "glitch", luz: "light leak" };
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
      if ($("s_nivel").checked) { try { a = await nucleo.sfxNivelado(a, c, parseFloat($("s_alvo").value) || -16); } catch (e) {} }
      out.push({ arquivo: a, t: Math.max(0, +(x.t - nucleo.picoDoSom(a, c)).toFixed(3)) });
    }
    return out;
  }
  $("bTrans").addEventListener("click", () => tarefa("Transições", async () => {
    const c = cfg(), info = await jsxJson("mp_info()");
    const tipos = ["deslize", "zoomin", "zoomout", "luz", "glitch"].filter((k) => $("t_" + k).checked);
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
      const fx = pontos.filter((p) => p.tipo !== "luz");
      if (fx.length) {
        const r = await jsxJson("mp_transicoes(" + str(JSON.stringify(fx)) + ")");
        log(r.feitos + " transição(ões) nos clipes", "ok");
        for (const e of r.erros || []) log("  " + e, "aviso");
      }
      const luz = pontos.filter((p) => p.tipo === "luz");
      if (luz.length) {
        log("  preparando os light leaks…");
        const leaks = nucleo.luzesTransicao(c), tt = await jsxJson("mp_trilhaTopo()");
        const escala = Math.max(100, Math.round(Math.max(info.largura / 1080, info.altura / 1920) * 100));
        const lista = luz.map((p, k) => ({ arquivo: leaks[k % leaks.length], t: Math.max(0, +(p.t - 0.4).toFixed(3)), ajuste: { x: 0.5, y: 0.5, escala } }));
        const r = await jsxJson("mp_colocarVideos(" + str(JSON.stringify(lista)) + ", " + (tt.trilha - 1) + ", \"Transições\")");
        log(r.colocados + " light leak(s) na V" + r.trilha + (tt.criada ? " (trilha nova)" : ""), "ok");
        for (const e of r.erros || []) log("  " + e, "aviso");
      }
      if ($("t_som").checked && pontos.length) {
        const sons = await sonsNoPico(pontos.map((p) => ({ arquivo: somDaTransicao(p.tipo, c), t: p.t })).filter((x) => x.arquivo), c);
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
  $("v_cob").addEventListener("change", () => { try { localStorage.setItem("meupainel_avcob", $("v_cob").value); } catch (e) {} if (av) { av.lista = nucleo.trechosAvatar(av.palavras, { secoes: av.secoes, blocos: av.blocos, cobertura: parseFloat($("v_cob").value) }); desenhaAv(); } });
  let av = null; // { palavras, secoes, blocos, lista, info, arq }
  function desenhaAv() {
    const box = $("v_res"); box.innerHTML = "";
    if (!av) { $("v_acoes").style.display = "none"; return; }
    const segs = nucleo.segmentosAvatar(av.lista), durAv = segs.reduce((a, x) => a + x.fim - x.ini, 0);
    const r = document.createElement("div"); r.className = "resumo";
    r.textContent = segs.length + " trecho(s) de avatar · " + durAv.toFixed(1) + " s" + (av.blocos.length > 1 ? " · " + av.blocos.length + " criativos" : "");
    box.appendChild(r);
    let ultimo = "";
    av.lista.forEach((x) => {
      const cab = (av.blocos.length > 1 ? "Criativo " + (x.bloco + 1) + " · " : "") + (x.secao || "");
      if (cab && cab !== ultimo) { const h = document.createElement("small"); h.className = "desc"; h.style.marginTop = "6px"; h.style.color = "#c8b1ff"; h.textContent = cab; box.appendChild(h); ultimo = cab; }
      const d = document.createElement("label"); d.className = "check take";
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = x.marcado;
      cb.addEventListener("change", () => { x.marcado = cb.checked; desenhaAv(); });
      const sp = document.createElement("span"); sp.textContent = x.ini.toFixed(1) + "s  " + x.texto + (x.motivo ? "  · " + x.motivo : "");
      if (x.marcado) sp.style.color = "#ff9ad5";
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
