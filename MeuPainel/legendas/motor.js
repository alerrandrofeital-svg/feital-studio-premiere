// Motor de legenda animada (HyperFrames). Lê window.LEG e desenha o quadro de cada instante (hf-seek).
// window.LEG = { dur, estilo: {modo, maxPalavras, maxCaracteres, posY, maiusculas}, palavras: [{txt, t, f, chave, censura}] }
(function () {
  const L = window.LEG, E = L.estilo || {};
  const raiz = document.getElementById("leg");
  raiz.style.top = L.topoPx != null ? L.topoPx + "px" : ((E.posY != null ? E.posY : 0.7) * 100) + "%";
  const clamp = (x) => Math.min(1, Math.max(0, x));
  // a palavra começa a animar ANT s antes de ser dita e fica nítida no instante em que é dita (sem sensação de atraso)
  const ANT = E.antecipa != null ? E.antecipa : 0.1, DUR = 0.12;

  // ---- agrupa as palavras em blocos ----
  const grupos = [];
  const ps = L.palavras;
  if (E.modo === "palavra") {
    for (const p of ps) grupos.push([p]);
  } else {
    const maxP = E.maxPalavras || 4, maxC = E.maxCaracteres || 24;
    let g = [], chars = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], prox = ps[i + 1];
      g.push(p); chars += p.txt.length + 1;
      const fimFrase = /[.?!:…,;]$/.test(p.txt);
      const pausa = prox && prox.t - p.f > 0.45;
      const cheio = g.length >= maxP || (prox && chars + prox.txt.length > maxC);
      if (fimFrase || pausa || cheio || !prox) { grupos.push(g); g = []; chars = 0; }
    }
  }
  // cada bloco fica na tela do início da 1ª palavra até o começo do próximo (ou um pouco depois da última palavra)
  for (let i = 0; i < grupos.length; i++) {
    const g = grupos[i], prox = grupos[i + 1];
    g.ini = g[0].t - ANT; g.fim = prox ? Math.min(prox[0].t - ANT, g[g.length - 1].f + 0.6) : g[g.length - 1].f + 0.8;
  }
  const textoDe = (p) => (E.maiusculas ? p.txt.toUpperCase() : p.txt);
  // papéis: "destaque" (palavra importante: chave ou palavra longa que não é de ligação) e "principal" (a mais importante do bloco)
  const VAZ = new Set("a o as os um uma uns umas de do da dos das e em no na nos nas que se por pra pro pras pros para com sem eu tu ele ela nos voce me te lhe meu minha seu sua seus suas isso isto esse essa este esta e ja nao mais muito bem so tao foi era ser ter tem vai vou".split(" "));
  const limpa = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const g of grupos) {
    let melhor = null;
    for (const p of g) {
      const n = limpa(p.txt);
      p._dest = !!p.chave || (!!E.destaqueAuto && n.length >= (E.minDestaque || 6) && !VAZ.has(n));
      if (!melhor || (p.chave && !melhor.chave) || (!!p.chave === !!melhor.chave && !VAZ.has(n) && n.length > limpa(melhor.txt).length)) melhor = p;
    }
    g._principal = melhor;
  }

  let atual = -1, spans = [], bloco = null;
  function quadro(t) {
    let gi = -1;
    for (let i = 0; i < grupos.length; i++) if (t >= grupos[i].ini && t < grupos[i].fim) { gi = i; break; }
    if (gi !== atual) {
      atual = gi; raiz.innerHTML = "";
      if (gi >= 0) {
        bloco = document.createElement("div"); bloco.className = "bloco";
        const G = grupos[gi];
        spans = G.map((p, j) => {
          const s = document.createElement("span");
          s.className = "w" + (p.chave ? " chave" : "") + (p.censura ? " censura" : "") + (p._dest ? " destaque" : "") + (E.principal && p === G._principal ? " principal" : "") + (j === G.length - 1 ? " ultima" : "") + (j === 0 ? " primeira" : "");
          s.textContent = textoDe(p); bloco.appendChild(s); return s;
        });
        raiz.appendChild(bloco);
      }
    }
    if (gi < 0) return;
    const g = grupos[gi];
    bloco.style.setProperty("--e", clamp((t - g.ini) / DUR).toFixed(3));        // entrada do bloco (0→1), cheia no instante da 1ª palavra
    bloco.style.setProperty("--s", clamp((g.fim - t) / 0.12).toFixed(3));               // saída do bloco (1→0)
    g.forEach((p, j) => {
      const s = spans[j], dita = t >= p.t - ANT, ativa = dita && (t < p.f + 0.05 || j === g.length - 1) && !(g[j + 1] && t >= g[j + 1].t - ANT);
      s.classList.toggle("dita", dita); s.classList.toggle("futura", !dita); s.classList.toggle("ativa", ativa);
      s.style.setProperty("--p", clamp((t - p.t + ANT) / DUR).toFixed(3));                    // "pop" da palavra (0→1), completo ~quando é dita
    });
  }
  // o vídeo renderizado só tem os trechos com fala, colados: converte o tempo do vídeo no tempo real da sequência
  const TR = L.trechos && L.trechos.length ? L.trechos : [{ ini: 0, dur: L.dur, off: 0 }];
  const real = (tau) => { for (const tr of TR) if (tau < tr.off + tr.dur - 1e-6) return tr.ini + Math.max(0, tau - tr.off); const u = TR[TR.length - 1]; return u.ini + (tau - u.off); };
  window.addEventListener("hf-seek", (e) => quadro(real(e.detail.time)));
  quadro(real(0));
})();
