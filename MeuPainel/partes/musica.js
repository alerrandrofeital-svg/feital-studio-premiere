// partes/musica.js — música e efeitos sonoros (busca)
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
