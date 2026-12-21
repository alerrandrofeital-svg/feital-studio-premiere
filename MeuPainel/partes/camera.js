// partes/camera.js — câmera no rosto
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
  const envio = [], semRosto = [], centros = $("cm_modo").value === "estavel" ? nucleo.centrosEstaveis(lista, porMidia) : new Map();
  let consertados = 0;
  lista.forEach((cl, k) => {
    const ro = porMidia[cl.midia], cobre = Math.max(alvo.largura / ro.W, alvo.altura / ro.H) * 100;
    // Movimento animado (versão antiga da câmera) ou sem cobrir a tela: deixa ele parado, centrado, cobrindo
    let movEscala = null, mov = cl.mov;
    if (!mov || mov.chaves || mov.s == null || mov.s < cobre - 0.5) { movEscala = +Math.max(cobre, mov && mov.s && !mov.chaves ? mov.s : 0).toFixed(1); mov = { s: movEscala, x: 0.5, y: 0.5 }; consertados++; }
    const r = nucleo.caminhoCamera(ro, Object.assign({}, cl, { mov }), { W: alvo.largura, H: alvo.altura, fps: alvo.fps }, { modo: $("cm_modo").value, forca: $("cm_forca").value, ordem: k, fixo: centros.get(cl) || null });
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
