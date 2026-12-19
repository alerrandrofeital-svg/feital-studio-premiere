// partes/rodape.js — log: copiar e limpar; mensagem de abertura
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
retomaMontagem();   // 🪄 ficou uma montagem no meio? mostra onde parou (por último: todas as abas já carregaram os ajustes delas)
