// partes/atualizar.js — 🔄 Atualizações (Ajustes): confere se tem versão nova no GitHub, baixa e abre o instalador
const VERSAO = (() => { try { return JSON.parse(fs.readFileSync(path.join(DIR, "versao.json"), "utf8")).versao; } catch (e) { return "0"; } })();
const ATU_DIA = "meupainel_atualiz_dia";
let atuNova = null;
function desenhaAtualiz(msg) {
  const box = $("atu_res"); box.innerHTML = "";
  const t = (tag, txt, css) => { const e = document.createElement(tag); e.textContent = txt; if (css) e.style.cssText = css; box.appendChild(e); return e; };
  if (msg) t("small", msg, "display:block;margin-top:6px");
  if (!atuNova) return;
  t("div", "Versão " + atuNova.versao + " disponível (você tem a " + VERSAO + ")", "font-weight:700;margin-top:6px");
  if (atuNova.notas) { const n = t("small", atuNova.notas.replace(/\*\*/g, "").replace(/`/g, "").split(/\n##\s*Instalar/)[0].replace(/^#+\s*/gm, "").trim(), "display:block;white-space:pre-wrap;max-height:180px;overflow:auto;opacity:.85;margin:4px 0"); n.className = "desc"; }
  if (!atuNova.exe) { t("small", "O instalador ainda não está nesta versão. Tente daqui a pouco.", "display:block"); return; }
  const b = document.createElement("button"); b.textContent = "⬇️ Baixar e instalar a " + atuNova.versao;
  const s = document.createElement("small"); s.textContent = "Baixa " + Math.round(atuNova.exe.tamanho / 1048576) + " MB para a pasta Downloads e abre o instalador. Depois, reinicie o Premiere."; b.appendChild(s);
  b.addEventListener("click", () => tarefa("Baixar atualização", baixaAtualiz)); box.appendChild(b);
}
async function confereAtualiz(calado) {
  const r = await nucleo.ultimaVersao();
  atuNova = nucleo.versaoMaior(r.versao, VERSAO) ? r : null;
  try { localStorage.setItem(ATU_DIA, new Date().toDateString()); } catch (e) {}
  $("aba-cfg-ponto") && ($("aba-cfg-ponto").style.display = atuNova ? "" : "none");
  if (atuNova) log("🔄 Tem versão nova do Feital Studio: " + atuNova.versao + ". Veja em Ajustes → Atualizações.", "aviso");
  else if (!calado) log("✅ Você está na versão mais nova (" + VERSAO + ").", "ok");
  desenhaAtualiz(atuNova ? "" : "Você está na versão mais nova (" + VERSAO + ").");
}
// baixa um instalador para Downloads (reaproveita se já estiver lá inteiro) e abre
async function baixaEAbre(exe, depois, nome) {
  const pasta = path.join(require("os").homedir(), "Downloads"), dest = path.join(fs.existsSync(pasta) ? pasta : require("os").tmpdir(), nome || exe.nome.replace(/\./g, " ").replace(/ exe$/i, ".exe"));
  if (!fs.existsSync(dest) || fs.statSync(dest).size !== exe.tamanho) {
    let ult = -1;
    log("⬇️ Baixando " + path.basename(dest) + " (" + Math.round(exe.tamanho / 1048576) + " MB)…");
    await nucleo.baixarInstalador(exe, dest, (f, t) => { const p = t ? Math.floor((100 * f) / t / 10) * 10 : -1; if (p > ult) { ult = p; desenhaAtualiz("Baixando… " + p + "%"); } });
  }
  log("✅ Baixado em " + dest + ". Abrindo o instalador. " + depois, "ok");
  desenhaAtualiz("Instalador aberto. " + depois);
  require("child_process").spawn("cmd.exe", ["/c", "start", "", dest], { detached: true, stdio: "ignore", windowsHide: true }).unref();
}
async function baixaAtualiz() {
  if (!atuNova || !atuNova.exe) throw new Error("Clique em Verificar atualização primeiro.");
  await baixaEAbre(atuNova.exe, "Siga os passos e reinicie o Premiere no fim.");
}
$("atu_versao").textContent = "Você tem a versão " + VERSAO + ".";
$("bAtualiz").addEventListener("click", () => tarefa("Verificar atualização", () => confereAtualiz(false)));
// uma vez por dia, quieto: só avisa se tiver novidade (sem internet, não diz nada)
setTimeout(() => { let hoje = ""; try { hoje = localStorage.getItem(ATU_DIA); } catch (e) {} if (hoje !== new Date().toDateString()) confereAtualiz(true).catch(() => {}); }, 8000);
