// partes/gaveta.js — troca de telas: o Montar é a casa; as ferramentas avulsas moram na gaveta, no fim dela, e cada uma abre numa tela só sua
const FERRAMENTAS = [
  ["cor", "tesoura", "Corte", "silêncio e takes"], ["leg", "texto", "Legenda", "estilos e cores"], ["vid", "filme", "B-roll", "busca e galeria"], ["av", "pessoa", "Avatar", "trechos e cores"],
  ["cam", "camera", "Câmera", "rosto e punch-in"], ["tra", "troca", "Transições", "flash, luz e cliques"], ["som", "som", "Sons", "SFX e música"], ["pop", "texto", "Animações", "ícones e CTA (Feital Pop)"], ["pin", "pincel", "Pintar seleção", "cor dos clipes"],
  ["rev", "olho", "Revisor", "confere a timeline"], ["exp", "export", "Exportar", "versões e áudios"],
];
const svgG = (n) => '<svg class="i" aria-hidden="true"><use href="#g-' + n + '"/></svg>';
const TELAS = new Set(["ini", "cfg", ...FERRAMENTAS.map((f) => f[0])]), rolou = {};   // rolou = onde cada tela estava, pra voltar no mesmo lugar
let telaAtual = "";
function abreTela(id) {
  if (!TELAS.has(id)) id = "ini";
  if (telaAtual) rolou[telaAtual] = window.scrollY || 0;
  telaAtual = id; document.body.dataset.tela = id;
  document.querySelectorAll(".aba").forEach((s) => s.classList.toggle("on", s.id === "aba-" + id));
  $("gQual").value = id; $("gCfg").classList.toggle("sel", id === "cfg");
  try { localStorage.setItem("meupainel_aba", id); } catch (e) {}
  if (window.scrollTo) window.scrollTo(0, rolou[id] || 0);
  if (id === "ini" && typeof desenhaTrilha === "function") { leEspelhos(); desenhaTrilha(); }
}
window.mpAbrirAba = abreTela;
for (const [id, ic, nome, sub] of FERRAMENTAS) {
  const b = document.createElement("button"), t = document.createElement("span"), s = document.createElement("small");
  b.className = "gBotao"; b.dataset.aba = id; b.innerHTML = svgG(ic); t.textContent = nome; s.textContent = sub; t.appendChild(s); b.appendChild(t);
  b.addEventListener("click", () => abreTela(id)); $("gGrade").appendChild(b);
}
for (const [id, nome] of [["ini", "Montar"], ...FERRAMENTAS.map((f) => [f[0], f[2]]), ["cfg", "Ajustes"]]) { const o = document.createElement("option"); o.value = id; o.textContent = nome; $("gQual").appendChild(o); }
$("gQuantas").textContent = FERRAMENTAS.length + " ferramentas";
$("gQual").addEventListener("change", () => abreTela($("gQual").value));
$("gVolta").addEventListener("click", () => abreTela("ini"));
$("gCfg").addEventListener("click", () => abreTela(telaAtual === "cfg" ? "ini" : "cfg"));
$("gRev").addEventListener("click", () => $("bRevJanela").click());
// o atalho do topo abre a gaveta e leva até ela (a trilha é comprida)
$("gFerr").addEventListener("click", () => { if (telaAtual !== "ini") abreTela("ini"); $("gaveta").open = true; $("gaveta").scrollIntoView({ block: "end", behavior: "smooth" }); });
try { $("gaveta").open = localStorage.getItem("meupainel_gaveta") === "1"; } catch (e) {}
$("gaveta").addEventListener("toggle", () => { try { localStorage.setItem("meupainel_gaveta", $("gaveta").open ? "1" : "0"); } catch (e) {} });
// 🖌️ pintar a seleção: a mesma cor e o mesmo botão da ferramenta Legenda
$("pin_cor").innerHTML = $("l_cor").innerHTML; $("pin_cor").value = $("l_cor").value;
const corPin = () => { const o = $("pin_cor").selectedOptions[0]; $("pin_cor").style.color = o ? o.style.color : ""; };
$("pin_cor").addEventListener("change", () => { $("l_cor").value = $("pin_cor").value; $("l_cor").dispatchEvent(new Event("change")); corPin(); });
$("l_cor").addEventListener("change", () => { if ($("pin_cor").value !== $("l_cor").value) { $("pin_cor").value = $("l_cor").value; corPin(); } });
$("bPin").addEventListener("click", () => $("bPintarSel").click()); corPin();
(function () { let t = "ini"; try { t = localStorage.getItem("meupainel_aba") || "ini"; } catch (e) {} abreTela(t); })();
