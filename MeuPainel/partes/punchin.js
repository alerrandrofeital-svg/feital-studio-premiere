// partes/punchin.js — punch-in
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
