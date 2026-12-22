// partes/verificador.js — 🩺 Verificar os 3 apps (Ajustes → Atualizações): mostra o que está certo, o que falta e o botão que conserta
const VER_APPS = [["painel", "Painel Feital Studio"], ["pop", "Feital Pop"], ["voz", "Feital Voz"]];
const VER_ICONE = { ok: "✅", aviso: "⚠️", erro: "❌", opcional: "➖" };
let ver = null;   // { itens, painel: release, voz: release }
const VER_ACOES = {
  "atualizar-painel": ["⬇️ Atualizar o painel e o Pop", () => instalaPainelVer()],
  "reinstalar-painel": ["🧰 Reinstalar o painel e o Pop", () => instalaPainelVer()],
  "instalar-ia": ["⬇️ Instalar a busca por IA e a câmera no rosto", () => instalaIA()],
  "instalar-transc": ["⚡ Instalar a transcrição rápida e o modo Precisa (até 2,4 GB)", () => instalaTransc()],
  "instalar-qwen": ["🧠 Instalar ou ligar o Qwen (baixa até 13 GB)", () => instalaQwen()],
  "atualizar-voz": ["⬇️ Atualizar o Feital Voz", () => atualizaVozVer()],
  "instalar-voz": ["⬇️ Instalar o Feital Voz", () => instalaVozVer()],
};
async function instalaPainelVer() {
  const r = ver.painel || (await nucleo.ultimaVersao()); if (!r.exe) throw new Error("O instalador ainda não está na página da versão " + r.versao + ". Tente daqui a pouco.");
  await baixaEAbre(r.exe, "Siga os passos e reinicie o Premiere no fim.");
}
async function instalaVozVer() {
  const r = ver.voz || (await nucleo.ultimaVersao(nucleo.REPO_VOZ, nucleo.EXE_VOZ)); if (!r.exe) throw new Error("O instalador do Feital Voz não está na página da versão " + r.versao + ".");
  await baixaEAbre(r.exe, "Suas chaves e projetos continuam.", "Feital Voz - Instalador " + r.versao + ".exe");
}
// aberto, ele se atualiza sozinho; fechado, vai pelo instalador
async function atualizaVozVer() {
  let e = null; try { log("Pedindo pro Feital Voz se atualizar…"); e = await nucleo.atualizaVozAberto(); } catch (x) {}
  if (e && e.pronta) { log("✅ Feital Voz " + e.pronta + " baixado. Ele reinicia sozinho quando ficar 1 minuto parado.", "ok"); return verificaApps(); }
  if (e && e.erro) log("O Feital Voz não conseguiu (" + e.erro + "). Vou pelo instalador.", "aviso");
  await instalaVozVer();
}
function desenhaVer(msg) {
  const box = $("ver_res"); box.innerHTML = "";
  const el = (tag, txt, css, pai = box) => { const e = document.createElement(tag); e.textContent = txt; if (css) e.style.cssText = css; pai.appendChild(e); return e; };
  if (msg) el("small", msg, "display:block;margin-top:6px");
  if (!ver) return;
  for (const [id, nome] of VER_APPS) {
    const l = ver.itens.filter((i) => i.app === id); if (!l.length) continue;
    const fora = l.length === 1 && l[0].estado === "opcional";
    el("div", (fora ? VER_ICONE.opcional : VER_ICONE[nucleo.piorEstado(l)]) + " " + nome, "font-weight:700;margin-top:10px");
    for (const i of l) el("small", VER_ICONE[i.estado] + " " + i.nome + ": " + i.texto, "display:block;margin:3px 0 0 8px;white-space:pre-wrap");
    // o que completa o painel: um botão pra cada, além do conserto
    for (const a of ["instalar-ia", "instalar-transc", "instalar-qwen"]) if (l.some((i) => i.acao === a)) { const b = el("button", VER_ACOES[a][0], "margin-top:6px"); b.addEventListener("click", () => (a === "instalar-ia" ? tarefa(VER_ACOES[a][0].replace(/^\S+ /, ""), VER_ACOES[a][1]) : VER_ACOES[a][1]())); }
    // um botão por app: consertar vale mais que atualizar (reinstalar já traz a versão nova)
    const ac = l.filter((i) => i.acao && !/^instalar-(ia|transc|qwen)$/.test(i.acao)).sort((a, b) => (a.estado === "erro" ? 0 : 1) - (b.estado === "erro" ? 0 : 1))[0];
    if (ac && !(id === "pop" && ver.itens.some((i) => i.app === "painel" && /-painel$/.test(i.acao || "")))) { const b = el("button", VER_ACOES[ac.acao][0], "margin-top:6px"); b.addEventListener("click", () => tarefa(VER_ACOES[ac.acao][0].replace(/^\S+ /, ""), VER_ACOES[ac.acao][1])); }
  }
}
async function verificaApps() {
  ver = null; desenhaVer("Conferindo os três apps…");
  const [painel, voz] = await Promise.all([nucleo.ultimaVersao().catch(() => null), nucleo.ultimaVersao(nucleo.REPO_VOZ, nucleo.EXE_VOZ).catch(() => null)]);
  const [qwen, transc] = await Promise.all([nucleo.estadoQwen(), nucleo.estadoTransc({ modelo: $("c_modelo").value.trim() })]);
  const partes = await Promise.all([
    nucleo.verificaPainel({ cfg: cfg(), versao: VERSAO, nova: painel, portatil: PORTATIL, qwen, transc, musicas: musicasDoPainel().length }),
    nucleo.verificaPop({ dir: POP_DIR, ligar: () => popLigado({ forcar: true }), portatil: PORTATIL }),
    nucleo.verificaVoz({ nova: voz }),
  ]);
  ver = { itens: [].concat(...partes), painel, voz };
  const n = (e) => ver.itens.filter((i) => i.estado === e).length, erros = n("erro"), avisos = n("aviso");
  for (const [id, nome] of VER_APPS) for (const i of ver.itens) if (i.app === id) log(VER_ICONE[i.estado] + " " + nome + " · " + i.nome + ": " + i.texto, i.estado === "erro" ? "erro" : i.estado === "aviso" ? "aviso" : "");
  const res = erros ? erros + " problema(s) para resolver" + (avisos ? " e " + avisos + " aviso(s)." : ".") : avisos ? "Tudo funcionando, com " + avisos + " aviso(s)." : "Tudo certo com os três apps.";
  log("🩺 " + res, erros ? "erro" : avisos ? "aviso" : "ok"); desenhaVer(res);
}
$("bVerificar").addEventListener("click", () => tarefa("Verificar os 3 apps", verificaApps));
