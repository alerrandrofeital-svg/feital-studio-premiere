// partes/exportar.js — exportar versões
// ---------- 📦 exportar versões ----------
const E_CAMPOS = ["e_primeiro", "e_sufixo", "e_extra", "e_sep", "e_pasta", "e_preset", "e_qual"];
(function () { let s = {}; try { s = JSON.parse(localStorage.getItem("meupainel_exp") || "{}"); } catch (e) {}
  for (const k of E_CAMPOS) if (s[k] != null) $(k).value = s[k];
  if (s.e_direto != null) $("e_direto").checked = s.e_direto;
  if (s.e_iniciar != null) $("e_iniciar").checked = s.e_iniciar;
  if (s.e_juntar != null) $("e_juntar").checked = s.e_juntar;
  if (!s.e_qual_v2 || !$("e_qual").value) $("e_qual").value = "00 - Match Source - Medium bitrate.epr";   // padrão: taxa de bits média
  $("e_presetLinha").style.display = $("e_qual").value === "custom" ? "flex" : "none"; })();
const salvaExp = () => { const s = {}; for (const k of E_CAMPOS) s[k] = $(k).value; s.e_direto = $("e_direto").checked; s.e_iniciar = $("e_iniciar").checked; s.e_juntar = $("e_juntar").checked; s.e_qual_v2 = true; try { localStorage.setItem("meupainel_exp", JSON.stringify(s)); } catch (e) {} };
for (const k of E_CAMPOS.concat(["e_direto", "e_iniciar", "e_juntar"])) $(k).addEventListener("change", salvaExp);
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
$("e_pastaBtn").addEventListener("click", async () => { const p = await escolhePasta("Pasta de saída", $("e_pasta").value); if (p) { $("e_pasta").value = p; salvaExp(); } });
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
// 🧩 hook + corpo: cada hook vira um arquivo com o corpo do mesmo criativo (C25 = H1+corpo, C25_2 = H2+corpo)
function montaJuntando() {
  const extra = $("e_extra").value.trim() ? " " + $("e_extra").value.trim() : "", suf = $("e_sufixo").value.trim();
  exp.criativos = nucleo.criativosHookCorpo(exp.pecas); exp.versoes = [];
  exp.pecas.forEach((p) => { p.papel = null; p.auto = ""; });
  exp.criativos.forEach((c, n) => {
    const corpo = c.corpo != null ? exp.pecas[c.corpo] : null;
    const cod = (corpo && corpo.codigo) || c.hooks.map((i) => exp.pecas[i].codigo).find(Boolean);
    const base = cod ? cod + suf + extra : nomeVersao(n, 1);
    const alvos = c.hooks.length ? c.hooks : [c.corpo];
    alvos.forEach((i, k) => {
      const p = exp.pecas[i]; p.papel = i === c.corpo ? "so-corpo" : (corpo ? "hook" : "hook-sem-corpo");
      p.auto = k === 0 ? base : variacaoDe(base, k + 1);
      if (!p.exportar || (corpo && !corpo.exportar && i !== c.corpo)) return;
      const partes = corpo && i !== c.corpo ? [[p.ini, p.fim], [corpo.ini, corpo.fim]] : [[p.ini, p.fim]];
      exp.versoes.push({ nome: (p.manual || p.auto).trim(), partes, marcada: true, criativo: n });
    });
    if (corpo && c.hooks.length) { corpo.papel = "corpo"; corpo.auto = "corpo de " + base + " (vai junto com os hooks)"; }
  });
}
function montaVersoes() {
  if ($("e_juntar").checked) return montaJuntando();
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
  const juntar = $("e_juntar").checked;
  const criativos = juntar ? exp.criativos.length : exp.pecas.filter((p, i) => i === 0 || !p.link).length;
  const r = document.createElement("div"); r.className = "resumo";
  r.textContent = exp.pecas.length + " bloco(s) · " + criativos + " criativo(s) · " + exp.versoes.length + " pra exportar";
  box.appendChild(r);
  const t1 = document.createElement("small"); t1.className = "desc"; t1.textContent = juntar ? "☑ exporta (desmarcar o corpo pula o criativo inteiro) · clique no tempo pra ir até o bloco · o nome dá pra editar"
    : "☑ exporta · 🔗 = variação de hook do bloco de cima · clique no tempo pra ir até o bloco · o nome dá pra editar"; box.appendChild(t1);
  exp.pecas.forEach((p, i) => {
    const d = document.createElement("div"); d.className = "linha"; d.style.margin = "4px 0"; d.style.alignItems = "center";
    if (!juntar && p.link) d.style.marginLeft = "14px";
    if (juntar && p.papel === "corpo") d.style.marginLeft = "14px";
    if (juntar && i > 0 && (p.papel === "hook" || p.papel === "so-corpo") && exp.pecas[i - 1].papel !== "hook") d.style.marginTop = "10px";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = p.exportar; cb.title = "Exportar este bloco";
    cb.addEventListener("change", () => { p.exportar = cb.checked; montaVersoes(); desenhaExp(); });
    const lk = document.createElement("button"); lk.textContent = "🔗"; lk.title = i === 0 ? "O primeiro bloco não tem bloco de cima" : (p.link ? "É variação do bloco de cima (clique pra separar)" : "Marcar como variação de hook do bloco de cima");
    lk.style.cssText = "width:auto;margin:0;padding:3px 6px;flex:none;" + (p.link ? "opacity:1;border-color:rgb(var(--c1l))" : "opacity:.35");
    lk.disabled = i === 0;
    if (juntar) { const ehCorpo = p.papel === "corpo" || p.papel === "so-corpo"; lk.textContent = ehCorpo ? "📄" : "🎣"; lk.title = ehCorpo ? "Corpo" : "Hook"; lk.disabled = true; lk.style.opacity = "1"; }
    lk.addEventListener("click", () => { p.link = !p.link; p.manual = null; exp.pecas.forEach((q) => (q.manual = q.manual)); montaVersoes(); desenhaExp(); });
    const sp = document.createElement("span"); sp.className = "fraco"; sp.style.cssText = "cursor:pointer;white-space:nowrap;flex:none"; sp.textContent = fmtT(p.ini) + " · " + (p.fim - p.ini).toFixed(0) + "s";
    sp.title = "Ir até o bloco" + (p.nome ? " (" + p.nome + ")" : ""); sp.addEventListener("click", () => jsx("mp_irPara(" + p.ini + ")"));
    const nm = document.createElement("input"); nm.value = p.manual || p.auto; nm.style.flex = "1"; nm.style.minWidth = "0"; if (!p.exportar) nm.style.opacity = ".45";
    nm.title = "Nome do arquivo (apague pra voltar ao automático)";
    if (juntar && p.papel === "corpo") { nm.disabled = true; nm.title = "O corpo entra em todos os hooks de cima"; nm.style.fontStyle = "italic"; }
    nm.addEventListener("change", () => { const v = nm.value.trim(); p.manual = v && v !== p.auto ? v : null; montaVersoes(); desenhaExp(); });
    d.appendChild(cb); d.appendChild(lk); d.appendChild(sp); d.appendChild(nm); box.appendChild(d);
  });
  $("e_acoes").style.display = exp.versoes.length ? "block" : "none";
  if (!$("e_pasta").value) jsxJson("mp_info()").then((i) => { if (!$("e_pasta").value) $("e_pasta").value = i.projeto ? path.join(path.dirname(i.projeto), "Exportados") : ""; }).catch(() => {});
}
// nomes refeitos quando muda o primeiro número / sufixo
for (const k of ["e_primeiro", "e_sufixo", "e_extra", "e_juntar"]) $(k).addEventListener("change", () => { if (exp) { montaVersoes(); desenhaExp(); } });

$("bExpAnalisar").addEventListener("click", () => tarefa("Ler a sequência pra exportar", async () => {
  const r = await jsxJson("mp_pedacosExport(" + str($("e_sep").value) + ", 0.3)");
  exp = { pecas: r.pedacos.map((p) => ({ ...p, link: false, exportar: true, manual: null })), fps: r.fps };
  // código do criativo (C25…) pelo nome dos clipes da A1/V1 que caem em cada bloco
  try {
    const cl = (await jsxJson("mp_clipes()")).clipes;
    for (const p of exp.pecas) for (const c of cl) if (c.fim > p.ini + 0.05 && c.inicio < p.fim - 0.05) { p.codigo = nucleo.codigoDoNome(c.nome) || nucleo.codigoDoNome(path.basename(c.midia || "")); if (p.codigo) break; }
  } catch (e) {}
  montaVersoes(); desenhaExp();
  if ($("e_juntar").checked) {
    const semCod = exp.criativos.filter((c) => ![c.corpo, ...c.hooks].some((i) => i != null && exp.pecas[i].codigo)).length;
    const sobra = exp.criativos.some((c) => c.corpo == null);
    log(r.pedacos.length + " bloco(s) → " + exp.criativos.length + " criativo(s), " + exp.versoes.length + " vídeo(s) (cada hook + o corpo dele)." + (semCod ? " " + semCod + " criativo(s) sem código no nome do áudio: numerei a partir do primeiro." : "") + " Confira a lista antes de montar.", "ok");
    if (sobra) log("Tem hook no fim sem corpo depois: ele sai sozinho. Confira se não falta um corpo.", "aviso");
  } else log(r.pedacos.length + " bloco(s) na sequência. Marque 🔗 nas variações de hook e desmarque o que não vai exportar.", "ok");
}));

async function montarVersoesSel() {
  const sel = (exp ? exp.versoes : []).filter((v) => v.marcada && v.nome);
  if (!sel.length) throw new Error("Nenhuma versão marcada. Clique em Ler a sequência primeiro.");
  const nomes = sel.map((v) => v.nome), rep = nomes.filter((n, i) => nomes.indexOf(n) !== i);
  if (rep.length) throw new Error("Nomes repetidos: " + [...new Set(rep)].join(", "));
  const src = { info: await jsxJson("mp_info()"), clipes: (await jsxJson("mp_clipes()")).clipes };   // a sequência original, antes de montar
  log("Montando " + sel.length + " sequência(s)…");
  const r = await jsxJson("mp_montarVersoes(" + str(JSON.stringify(sel.map((v) => ({ nome: v.nome, partes: v.partes })))) + ")");
  log(r.feitas.length + " sequência(s) na bin \"Versões (Feital Studio)\": " + r.feitas.map((f) => f.nome + " (" + f.duracao.toFixed(1) + " s)").join(", "), "ok");
  if ((r.guardadas || []).length) log("Já existia sequência com esse nome: guardei a antiga como " + r.guardadas.map((g) => "\"" + g + "\"").join(", ") + " (nada foi apagado).", "aviso");
  for (const e of r.erros || []) log("  " + e, "aviso");
  if ($("e_musica").checked && $("e_juntar").checked && r.feitas.length) {
    try { await musicaNasVersoes(src, sel, r.feitas); } catch (e) { log("Música nas versões: " + e.message, "aviso"); }
  }
  return r.feitas;
}
// 🎵 a última etapa: cada versão (hook + corpo) ganha a música do criativo dela, inteira, sem recomeçar no corpo
async function musicaNasVersoes(src, sel, feitas) {
  const salvas = (() => { try { return JSON.parse(localStorage.getItem(chaveMusSeq(src.info.id || src.info.nome)) || "null"); } catch (e) { return null; } })();
  const nCr = Math.max(...sel.map((v) => (v.criativo || 0) + 1));
  const musicas = salvas && salvas.length >= nCr && salvas.every((x) => fs.existsSync(x)) ? salvas : await escolheMusicasSeq(null);
  if (musicas !== salvas) localStorage.setItem(chaveMusSeq(src.info.id || src.info.nome), JSON.stringify(musicas));
  const vozCortada = arqTransc(src.info, src.clipes).replace(/\.json$/, ".wav"), temCortada = fs.existsSync(vozCortada);
  const raiz = src.info.projeto ? path.join(path.dirname(src.info.projeto), "MeuPainel-trilhas") : path.join(require("os").homedir(), "Documents", "MeuPainel-trilhas");
  fs.mkdirSync(raiz, { recursive: true });
  let abaixo = parseFloat($("p_vol").value); if (!(abaixo >= 6)) abaixo = 16;
  const usadas = new Set();
  try {
    for (const f of feitas) {
      const v = sel.find((x) => x.nome === f.nome); if (!v) continue;
      // a voz da versão: os pedaços da sequência original, um depois do outro
      const voz = []; let off = 0;
      for (const [ini, fim] of v.partes) {
        if (temCortada) voz.push({ midia: vozCortada, entrada: ini, saida: fim, inicio: off, fim: off + fim - ini });
        else for (const c of src.clipes) {
          const a = Math.max(c.inicio, ini), b = Math.min(c.fim, fim); if (b - a < 0.02 || !c.midia) continue;
          voz.push({ midia: c.midia, entrada: c.entrada + (a - c.inicio), saida: c.entrada + (b - c.inicio), inicio: off + a - ini, fim: off + b - ini });
        }
        off += fim - ini;
      }
      const mus = musicas[(v.criativo || 0) % musicas.length];
      log("🎵 " + f.nome + ": " + path.basename(mus) + "…");
      const saida = path.join(raiz, f.nome.replace(/[\\/:*?"<>|]/g, "_") + "-trilha-" + carimbo() + ".wav");
      await nucleo.trilhaComDucking({ clipes: voz, musica: mus, dur: off, saida, cfg: cfg(), abaixo });
      await jsxJson("mp_abrirSeq(" + str(f.id) + ", " + str(f.nome) + ")");
      const { trilhas } = await jsxJson("mp_trilhasAudio()");
      let tri = (trilhas.find((x) => x.i !== 0 && x.vazia) || {}).i;
      if (tri == null) { const n = trilhas.length; const g = await jsxJson("mp_garanteAudio(" + (n + 1) + ")"); if (g.trilhas <= n) throw new Error(f.nome + ": não consegui criar uma trilha de áudio pra música."); tri = n; }
      const ri = await jsxJson("mp_inserir(" + str(JSON.stringify([{ arquivo: saida, t: 0 }])) + ", " + tri + ", \"Música\")");
      for (const e of ri.erros || []) log("  " + e, "aviso");
      usadas.add(mus);
    }
    for (const m of usadas) marcaMusicaUsada(m);
    log("🎵 Música em " + feitas.length + " versão(ões): uma por criativo, do começo ao fim, " + abaixo + " dB abaixo da voz.", "ok");
  } finally { try { await jsxJson("mp_abrirSeq(" + str(src.info.id) + ", " + str(src.info.nome) + ")"); } catch (e) {} }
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
