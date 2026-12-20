// partes/viradas.js — avatar em vai-e-volta (Dream Face): mede os vídeos da V1 e diz onde o avatar não deve aparecer
const VIR_GUARDA = path.join(require("os").homedir(), "AppData", "Roaming", "MeuPainel", "viradas.json");
const virContadas = new Set();   // já contei no registro que este arquivo tem viradas
// o que evitar, por arquivo de avatar (o painel acerta sozinho; dá pra trocar na lista de frases)
const virOpcoes = () => { try { return JSON.parse(localStorage.getItem("meupainel_viradas") || "{}"); } catch (e) { return {}; } };
function guardaVirOpcao(midias, valor) {
  const o = virOpcoes(); for (const m of midias) { delete o[norm(m)]; if (valor !== "auto") o[norm(m)] = valor; }
  const ks = Object.keys(o); for (const k of ks.slice(0, Math.max(0, ks.length - 60))) delete o[k];
  try { localStorage.setItem("meupainel_viradas", JSON.stringify(o)); } catch (e) {}
}
// { viradas, fora: [[ini, fim]], voltas, midias, evita } em tempo de timeline. Nunca derruba a tarefa: sem medida, segue sem viradas.
async function viradasSeq({ mapa, folga = 0.5, leve } = {}) {
  const nada = { viradas: [], fora: [], voltas: [], midias: [], evita: "auto" };
  try {
    const m = mapa || await jsxJson("mp_mapaTimeline()"), medidas = {}, usa = {};
    const v1 = (m.video || []).filter((c) => c.tr === 0 && !c.extra && c.ent != null && /\.(mp4|mov|m4v|mkv|webm|avi|mxf)$/i.test(c.midia || ""));
    for (const c of v1) { const u = usa[c.midia] = usa[c.midia] || { s: 0, ate: 0 }; u.s += c.fim - c.ini; u.ate = Math.max(u.ate, c.sai); }
    for (const [arq, u] of Object.entries(usa)) {
      if (u.s < 6 || u.ate > 1800 || !fs.existsSync(arq)) continue;   // b-roll curtinho na V1 e vídeo já pronto de meia hora não são avatar
      try {
        const pronta = await nucleo.viradasDoVideo(arq, { guarda: VIR_GUARDA, soGuardadas: true });
        if (!pronta && leve && u.ate > 600) continue;   // a conferida em tempo real não pode pesar
        if (!pronta && !leve) log("🔁 Procurando loops no avatar: " + path.basename(arq) + " (uns segundos, só na primeira vez)…", "fraco");
        medidas[arq] = pronta || await nucleo.viradasDoVideo(arq, { ffmpeg: cfg().ffmpeg, guarda: VIR_GUARDA });
      } catch (e) { if (!leve) log("  Não consegui medir " + path.basename(arq) + ": " + String(e.message || e).slice(0, 120), "aviso"); }
    }
    const midias = Object.keys(medidas).filter((x) => medidas[x].v.length); if (!midias.length) return nada;
    const o = virOpcoes(), evita = midias.map((x) => o[norm(x)]).find(Boolean) || "auto", anda = midias.some((x) => nucleo.avatarAnda(medidas[x].v));
    if (evita === "nada") return { ...nada, midias, evita, anda };
    const r = nucleo.viradasNaTimeline(v1, medidas, { folga, evita });
    for (const x of midias) if (!virContadas.has(x) && !leve) { virContadas.add(x); log("🔁 " + path.basename(x) + " tem loop: " + medidas[x].v.length + " no vídeo, " + r.viradas.filter((y) => y.midia === x).length + " nesta sequência" + (nucleo.avatarAnda(medidas[x].v) ? ". Ele anda, então também cubro a parte de trás pra frente inteira" : "") + ".", "ok"); }
    return { ...r, midias, evita, anda };
  } catch (e) { return nada; }
}
// usados pela lista de frases do avatar (partes/avatar.js)
const foraAv = () => (av && av.vir ? av.vir.fora : []);
const semPedaco = (x) => x.limpo != null && x.limpo < Math.min(1.2, x.fim - x.ini - 0.02);
// os loops ficam num quadro próprio, fora da escolha das frases: já estão resolvidos, é só pra conferir
function listaLoops(box) {
  if (!av || !av.vir || !av.vir.midias.length) return;
  const n = av.vir.viradas.length, d = document.createElement("details"); d.className = "loops";
  const t = document.createElement("summary"); t.textContent = "🔁 Loops do avatar: " + (n ? n + ", o b-roll cobre" : "nenhum nesta sequência"); d.appendChild(t);
  const s = document.createElement("small"); s.className = "desc"; s.textContent = "Nestes pontos o movimento começa a se repetir de trás pra frente. Você não precisa marcar nada aqui."; d.appendChild(s);
  const g = document.createElement("div"); g.className = "tempos"; for (const v of av.vir.viradas) g.appendChild(botaoTempo(v.t)); d.appendChild(g);
  const l = document.createElement("select"); l.title = "O que o avatar não deve mostrar";
  for (const [v, x] of [["auto", "automático" + (av.vir.anda ? " (ele anda: cobre a parte de trás pra frente inteira)" : " (cobre só o ponto do loop)")], ["viradas", "cobrir só o ponto do loop"], ["voltas", "cobrir a parte de trás pra frente inteira"], ["idas", "inverter: cobrir a outra metade"], ["nada", "não cobrir loops"]]) { const o = document.createElement("option"); o.value = v; o.textContent = x; l.appendChild(o); }
  l.value = av.vir.evita;
  l.addEventListener("change", async () => { guardaVirOpcao(av.vir.midias, l.value); const r = await viradasSeq({ folga: 0.75 }); if (!av) return; av.vir = r; marcaAv(!av.porIA && av.E != null); desenhaAv(); });
  d.appendChild(l); box.appendChild(d);
}
