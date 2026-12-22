// MeuPainel — lado do Premiere (ExtendScript). Cada função devolve uma string JSON.

// JSON mínimo (o ExtendScript do Premiere nem sempre tem JSON nativo)
function mp_json(v) {
  if (v === null || v === undefined) return "null";
  var t = typeof v;
  if (t === "number") return isFinite(v) ? String(v) : "null";
  if (t === "boolean") return v ? "true" : "false";
  if (t === "string") {
    return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + '"';
  }
  if (v instanceof Array) { var a = []; for (var i = 0; i < v.length; i++) a.push(mp_json(v[i])); return "[" + a.join(",") + "]"; }
  var p = []; for (var k in v) if (v.hasOwnProperty(k)) p.push(mp_json(k) + ":" + mp_json(v[k])); return "{" + p.join(",") + "}";
}
function mp_ok(d) { d = d || {}; d.ok = true; return mp_json(d); }
function mp_erro(msg) { return mp_json({ ok: false, erro: String(msg) }); }
function mp_seq() { return app.project ? app.project.activeSequence : null; }

// projeto aberto, mesmo sem nenhuma sequência
function mp_projeto() { try { return mp_ok({ projeto: (app.project && app.project.path) || "" }); } catch (e) { return mp_erro(e); } }

function mp_info() {
  try {
    var s = mp_seq();
    if (!s) return mp_erro("Nenhuma sequência aberta. Abra uma sequência na linha do tempo.");
    var fps = 30; try { fps = 1 / s.getSettings().videoFrameRate.seconds; } catch (e1) {}
    var dur = 0; try { dur = parseFloat(s.end) / 254016000000; } catch (e2) {}
    return mp_ok({ nome: s.name, id: s.sequenceID, video: s.videoTracks.numTracks, audio: s.audioTracks.numTracks, versao: app.version,
      largura: s.frameSizeHorizontal, altura: s.frameSizeVertical, fps: fps, duracao: dur, projeto: app.project.path || "" });
  } catch (e) { return mp_erro(e); }
}

// Clipes da fala: a A1 (a voz) se ela tiver arquivo de verdade; senão a V1. Marca o que é sequência aninhada ou mídia que não existe.
function mp_listaTrilha(tr) {
  var lista = [];
  for (var i = 0; i < tr.clips.numItems; i++) {
    var c = tr.clips[i], pi = c.projectItem, caminho = "", existe = false, aninhada = false;
    try { caminho = pi ? pi.getMediaPath() : ""; } catch (e1) { caminho = ""; }
    try { aninhada = pi ? pi.isSequence() : false; } catch (e2) {}
    try { existe = caminho ? new File(caminho).exists : false; } catch (e3) {}
    lista.push({ nome: c.name, midia: caminho, entrada: c.inPoint.seconds, saida: c.outPoint.seconds, inicio: c.start.seconds, fim: c.end.seconds, existe: existe, aninhada: aninhada });
  }
  return lista;
}
function mp_clipes() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var A = s.audioTracks.numTracks && s.audioTracks[0].clips.numItems ? mp_listaTrilha(s.audioTracks[0]) : [];
    var V = s.videoTracks.numTracks && s.videoTracks[0].clips.numItems ? mp_listaTrilha(s.videoTracks[0]) : [];
    var serve = function (l) { for (var i = 0; i < l.length; i++) if (l[i].existe) return true; return false; };
    var fonte = "", lista = [];
    if (serve(A)) { fonte = "A1"; lista = A; } else if (serve(V)) { fonte = "V1"; lista = V; }
    else if (A.length) { fonte = "A1"; lista = A; } else if (V.length) { fonte = "V1"; lista = V; }
    else return mp_erro("A V1 e a A1 estão vazias.");
    return mp_ok({ fonte: fonte, clipes: lista, semMidia: !serve(lista) });
  } catch (e) { return mp_erro(e); }
}
// Plano B pra fala sem arquivo direto (sequência aninhada, gráfico...): exporta o áudio da sequência inteira em .wav
function mp_exportarAudioSeq(saida, preset) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var ENTIRE = 0; try { if (app.encoder.ENCODE_ENTIRE !== undefined) ENTIRE = app.encoder.ENCODE_ENTIRE; } catch (e9) {}
    var ret = s.exportAsMediaDirect(saida, preset, ENTIRE), f = new File(saida);
    if (!f.exists || f.length <= 0) return mp_erro("O Premiere não exportou o áudio da sequência (" + ret + ")");
    return mp_ok({ saida: saida });
  } catch (e) { return mp_erro(e); }
}

function mp_marcadores() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var ms = s.markers, lista = [];
    if (!ms || ms.numMarkers === 0) return mp_ok({ marcadores: [] });
    var m = ms.getFirstMarker();
    while (m) { lista.push({ t: m.start.seconds, nome: m.name || "" }); m = ms.getNextMarker(m); }
    return mp_ok({ marcadores: lista });
  } catch (e) { return mp_erro(e); }
}

// Acha (ou cria) uma bin na raiz do projeto
function mp_bin(nome) {
  var raiz = app.project.rootItem;
  for (var i = 0; i < raiz.children.numItems; i++) {
    var it = raiz.children[i];
    if (it.type === ProjectItemType.BIN && it.name === nome) return it;
  }
  return raiz.createBin(nome);
}
function mp_normal(p) { return String(p).replace(/\\/g, "/").toLowerCase(); }
function mp_achaNaBin(bin, caminho) {
  var alvo = mp_normal(caminho);
  for (var i = 0; i < bin.children.numItems; i++) {
    var it = bin.children[i];
    try { if (mp_normal(it.getMediaPath()) === alvo) return it; } catch (e) {}
  }
  return null;
}
function mp_tempo(seg) { var t = new Time(); t.seconds = seg; return t; }

// Insere sons: listaJson = '[{"arquivo":"C:/...wav","t":12.3}, ...]'; trilha = índice (0 = A1)
// garante pelo menos n trilhas de áudio (camadas de som das transições precisam de espaço)
function mp_garanteAudio(n) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var n0 = s.audioTracks.numTracks;
    if (n0 < n) { app.enableQE(); try { qe.project.getActiveSequence().addTracks(0, 0, n - n0, 1, n0, 0, 0); } catch (e1) {} }
    return mp_ok({ trilhas: mp_seq().audioTracks.numTracks, criadas: Math.max(0, mp_seq().audioTracks.numTracks - n0) });
  } catch (e) { return mp_erro(e); }
}
function mp_inserir(listaJson, trilha, nomeBin, protege) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var lista = eval("(" + listaJson + ")");
    if (trilha >= s.audioTracks.numTracks) return mp_erro("A sequência só tem " + s.audioTracks.numTracks + " trilhas de áudio. Crie a A" + (trilha + 1) + " ou escolha outra trilha.");
    var bin = mp_bin(nomeBin || "SFX");
    // importa o que ainda não está na bin
    var faltam = [], vistos = {};
    for (var i = 0; i < lista.length; i++) {
      var a = lista[i].arquivo;
      if (vistos[mp_normal(a)]) continue; vistos[mp_normal(a)] = true;
      if (!mp_achaNaBin(bin, a)) faltam.push(a);
    }
    if (faltam.length) app.project.importFiles(faltam, true, bin, false);
    // protege = true (SFX): nunca corta um clipe que já está ali. Se a trilha pedida estiver ocupada
    // naquele momento, tenta as outras (menos a A1); se não tiver lugar, pula.
    var ocup = [], ok = 0, erros = [], movidos = 0, pulados = 0, semLugar = [];
    for (var t = 0; t < s.audioTracks.numTracks; t++) { var o = []; for (var k = 0; k < s.audioTracks[t].clips.numItems; k++) o.push([s.audioTracks[t].clips[k].start.seconds, s.audioTracks[t].clips[k].end.seconds]); ocup.push(o); }
    var ordem = [trilha]; for (var t2 = 1; t2 < s.audioTracks.numTracks; t2++) if (t2 !== trilha) ordem.push(t2);
    for (var j = 0; j < lista.length; j++) {
      var item = mp_achaNaBin(bin, lista[j].arquivo);
      if (!item) { erros.push("não importou: " + lista[j].arquivo); continue; }
      var alvo = trilha;
      if (protege) {
        var dur = 1; try { dur = item.getOutPoint().seconds - item.getInPoint().seconds; } catch (e4) {}
        var t0 = lista[j].t, t1 = t0 + dur; alvo = -1;
        for (var q = 0; q < ordem.length && alvo < 0; q++) {
          var livre = true, oc = ocup[ordem[q]];
          for (var m = 0; m < oc.length; m++) if (t0 < oc[m][1] - 0.01 && t1 > oc[m][0] + 0.01) { livre = false; break; }
          if (livre) alvo = ordem[q];
        }
        if (alvo < 0) { pulados++; semLugar.push(j); continue; }
        if (alvo !== trilha) movidos++;
        ocup[alvo].push([t0, t1]);
      }
      var tr = s.audioTracks[alvo];
      try { tr.overwriteClip(item, mp_tempo(lista[j].t)); ok++; }
      catch (e2) {
        try { tr.overwriteClip(item, lista[j].t); ok++; } catch (e3) { erros.push(lista[j].t.toFixed(2) + "s: " + e3); }
      }
    }
    return mp_ok({ inseridos: ok, importados: faltam.length, erros: erros, movidos: movidos, pulados: pulados, semLugar: semLugar });
  } catch (e) { return mp_erro(e); }
}

function mp_legenda(caminho) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var bin = mp_bin("Legendas");
    app.project.importFiles([caminho], true, bin, false);
    var item = mp_achaNaBin(bin, caminho);
    if (!item) return mp_erro("O Premiere não importou o arquivo: " + caminho);
    var formato = (typeof Sequence !== "undefined" && Sequence.CAPTION_FORMAT_SUBTITLE !== undefined) ? Sequence.CAPTION_FORMAT_SUBTITLE : 0;
    var r = s.createCaptionTrack(item, 0, formato);
    return mp_ok({ criada: r !== false });
  } catch (e) { return mp_erro(e); }
}

// Coloca um vídeo (a legenda .mov) numa trilha de vídeo vazia, no início da sequência
function mp_colocarVideo(caminho, trilha) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    if (trilha < 0) trilha = s.videoTracks.numTracks - 1;
    if (trilha >= s.videoTracks.numTracks) return mp_erro("A sequência só tem " + s.videoTracks.numTracks + " trilhas de vídeo.");
    var tr = s.videoTracks[trilha];
    if (tr.clips.numItems > 0) return mp_erro("A V" + (trilha + 1) + " não está vazia. Crie uma trilha de vídeo vazia no topo (ou escolha outra) pra não apagar nada.");
    var bin = mp_bin("Legendas");
    app.project.importFiles([caminho], true, bin, false);
    var item = mp_achaNaBin(bin, caminho);
    if (!item) return mp_erro("O Premiere não importou: " + caminho);
    try { tr.overwriteClip(item, mp_tempo(0)); } catch (e3) { tr.overwriteClip(item, 0); }
    return mp_ok({ trilha: trilha + 1 });
  } catch (e) { return mp_erro(e); }
}

function mp_checaTrilha(trilha) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    // -2 = próxima trilha vazia acima da V1 (cria uma no topo se não tiver)
    if (trilha === -2) {
      for (var i = 1; i < s.videoTracks.numTracks; i++) if (s.videoTracks[i].clips.numItems === 0) return mp_ok({ trilha: i + 1, criada: false });
      var antes = s.videoTracks.numTracks;
      try { app.enableQE(); qe.project.getActiveSequence().addTracks(1, antes, 0); } catch (e1) {}
      s = mp_seq();
      if (s.videoTracks.numTracks > antes) return mp_ok({ trilha: s.videoTracks.numTracks, criada: true });
      return mp_erro("Não tem trilha de vídeo vazia acima da V1 e não consegui criar uma. Crie uma trilha de vídeo vazia e rode de novo.");
    }
    if (trilha < 0) trilha = s.videoTracks.numTracks - 1;
    if (trilha >= s.videoTracks.numTracks) {
      try { app.enableQE(); var q = qe.project.getActiveSequence(); var falta = trilha + 1 - s.videoTracks.numTracks; q.addTracks(falta, s.videoTracks.numTracks, 0); } catch (e5) {}
      s = mp_seq();
      if (trilha >= s.videoTracks.numTracks) return mp_erro("A sequência só tem " + s.videoTracks.numTracks + " trilhas de vídeo e não consegui criar a V" + (trilha + 1) + ". Escolha \"próxima trilha vazia\".");
      return mp_ok({ trilha: trilha + 1, criada: true });
    }
    if (s.videoTracks[trilha].clips.numItems > 0) return mp_erro("A V" + (trilha + 1) + " não está vazia. Escolha \"próxima trilha vazia\" (eu acho ou crio uma) ou outra trilha.");
    return mp_ok({ trilha: trilha + 1, criada: false });
  } catch (e) { return mp_erro(e); }
}

// Coloca vários pedaços de vídeo (a legenda por trechos) numa trilha de vídeo vazia
function mp_colocarVideos(listaJson, trilha, nomeBin, juntar) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var lista = eval("(" + listaJson + ")");
    if (trilha < 0) trilha = s.videoTracks.numTracks - 1;
    if (trilha >= s.videoTracks.numTracks) return mp_erro("A sequência só tem " + s.videoTracks.numTracks + " trilhas de vídeo.");
    var tr = s.videoTracks[trilha];
    if (tr.clips.numItems > 0 && !juntar) return mp_erro("A V" + (trilha + 1) + " não está vazia.");   // juntar: 2ª parte da legenda por cena
    var bin = mp_bin(nomeBin || "Legendas"), caminhos = [], visto = {};
    for (var i = 0; i < lista.length; i++) if (!visto[lista[i].arquivo] && !mp_achaNaBin(bin, lista[i].arquivo)) { visto[lista[i].arquivo] = 1; caminhos.push(lista[i].arquivo); }
    if (caminhos.length) 
    app.project.importFiles(caminhos, true, bin, false);
    var ok = 0, erros = [];
    for (var j = 0; j < lista.length; j++) {
      var item = mp_achaNaBin(bin, lista[j].arquivo);
      if (!item) { erros.push("não importou: " + lista[j].arquivo); continue; }
      var foi = false;
      try { tr.overwriteClip(item, mp_tempo(lista[j].t)); ok++; foi = true; }
      catch (e2) { try { tr.overwriteClip(item, lista[j].t); ok++; foi = true; } catch (e3) { erros.push(lista[j].t + "s: " + e3); } }
      // modo leve: o pedaço é só a faixa da legenda; põe no lugar certo do quadro (Posição) e no tamanho certo (Escala)
      var A = lista[j].ajuste;
      if (foi && A) {
        try {
          var cl = null; for (var k = 0; k < tr.clips.numItems; k++) if (Math.abs(tr.clips[k].start.seconds - lista[j].t) < 0.05) cl = tr.clips[k];
          var mov = null; if (cl) for (var c = 0; c < cl.components.numItems; c++) if (cl.components[c].matchName === "AE.ADBE Motion") mov = cl.components[c];
          if (mov) { mov.properties[0].setValue([A.x, A.y], 1); if (A.escala && Math.abs(A.escala - 100) > 0.01) mov.properties[1].setValue(A.escala, 1); }
          else erros.push(lista[j].t + "s: não achei o Movimento pra posicionar a faixa");
        } catch (e4) { erros.push(lista[j].t + "s: posição da faixa: " + e4); }
      }
    }
    return mp_ok({ trilha: trilha + 1, colocados: ok, erros: erros });
  } catch (e) { return mp_erro(e); }
}

// pedaços da legenda animada que estão na timeline (com a posição e a escala que eles têm agora)
function mp_legendas() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var out = [];
    for (var t = 0; t < s.videoTracks.numTracks; t++) for (var k = 0; k < s.videoTracks[t].clips.numItems; k++) {
      var c = s.videoTracks[t].clips[k], m = ""; try { m = c.projectItem.getMediaPath(); } catch (e1) {}
      if (!/[\\\/]legenda-[^\\\/]+-\d{3}\.mov$/i.test(m)) continue;
      var aj = null;
      try { for (var i = 0; i < c.components.numItems; i++) if (c.components[i].matchName === "AE.ADBE Motion") { var p = c.components[i].properties; if (!p[0].isTimeVarying() && !p[1].isTimeVarying()) { var xy = p[0].getValue(); aj = { x: xy[0], y: xy[1], escala: p[1].getValue() }; } } } catch (e2) {}
      out.push({ tr: t, ini: c.start.seconds, fim: c.end.seconds, entrada: c.inPoint.seconds, midia: m, ajuste: aj });
    }
    return mp_ok({ clipes: out });
  } catch (e) { return mp_erro(e); }
}

// Move a agulha (playhead) da sequência para um tempo em segundos
function mp_irPara(seg) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    s.setPlayerPosition(String(Math.round(seg * 254016000000)));
    return mp_ok({});
  } catch (e) { return mp_erro(e); }
}

// Insere um b-roll (só o vídeo, sem o áudio dele) na posição da agulha, numa trilha de vídeo.
// maxSeg > 0 limita a duração (usa o começo do clipe).
function mp_inserirBroll(caminho, trilha, maxSeg) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    if (trilha >= s.videoTracks.numTracks) return mp_erro("A sequência só tem " + s.videoTracks.numTracks + " trilhas de vídeo. Crie a V" + (trilha + 1) + ".");
    var bin = mp_bin("B-roll");
    var item = mp_achaNaBin(bin, caminho);
    if (!item) { app.project.importFiles([caminho], true, bin, false); item = mp_achaNaBin(bin, caminho); }
    if (!item) return mp_erro("O Premiere não importou: " + caminho);
    var usar = item, ehVideo = /\.(mp4|mov|mkv|avi|webm|m4v|mxf)$/i.test(caminho);
    if (ehVideo) {
      // subclipe só com vídeo (takeVideo=1, takeAudio=0), cortado em maxSeg
      var ini = new Time(); ini.seconds = 0;
      var fim = item.getOutPoint();
      if (maxSeg > 0 && fim.seconds > maxSeg) { fim = new Time(); fim.seconds = maxSeg; }
      try { usar = item.createSubClip(item.name + " (vídeo)", ini, fim, 0, 1, 0) || item; } catch (e1) { usar = item; }
    }
    var agulha = s.getPlayerPosition();
    s.videoTracks[trilha].overwriteClip(usar, agulha);
    return mp_ok({ trilha: trilha + 1, t: agulha.seconds, subclipe: usar !== item });
  } catch (e) { return mp_erro(e); }
}

// Foto das trilhas de áudio: [{t, ini, fim, id, pi, nome}]
function mp_fotoAudio(s) {
  var f = [];
  for (var t = 0; t < s.audioTracks.numTracks; t++) {
    var tr = s.audioTracks[t];
    for (var k = 0; k < tr.clips.numItems; k++) {
      var c = tr.clips[k], pi = null, id = "";
      try { pi = c.projectItem; id = pi ? pi.nodeId : ""; } catch (e) {}
      f.push({ t: t, ini: c.start.seconds, fim: c.end.seconds, id: id, pi: pi, nome: c.name });
    }
  }
  return f;
}

// B-roll automático: listaJson = '[{"arquivo":"C:/...mp4","t":12.3,"dur":3.1,"ini":1.0}, ...]'
// Cada item vira um subclipe só de vídeo (ini → ini+dur) colocado em t. Não sobrescreve nada que já está na trilha.
// trocar: onde já tem b-roll que o painel pôs, sai o antigo e entra o novo. Clipe que você pôs à mão nunca sai.
function mp_brollMeu(c) {
  try { var pi = c.projectItem; return !!pi && (/ @\d+(\.\d+)?s$/.test(pi.name) || String(pi.treePath).indexOf("\\B-roll autom") >= 0); } catch (e) { return false; }
}
function mp_colocarBrolls(listaJson, trilha, trocar) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var lista = eval("(" + listaJson + ")");
    if (trilha >= s.videoTracks.numTracks) return mp_erro("A sequência só tem " + s.videoTracks.numTracks + " trilhas de vídeo. Crie a V" + (trilha + 1) + ".");
    var tr = s.videoTracks[trilha], postos = [], trocados = 0, iguais = 0;
    var bin = mp_bin("B-roll automático"), faltam = [], vistos = {};
    for (var i = 0; i < lista.length; i++) {
      var a = lista[i].arquivo; if (vistos[mp_normal(a)]) continue; vistos[mp_normal(a)] = true;
      if (!mp_achaNaBin(bin, a)) faltam.push(a);
    }
    if (faltam.length) app.project.importFiles(faltam, true, bin, false);
    var ok = 0, erros = [], pulados = 0, tempos = [], criados = {};
    var antes = mp_fotoAudio(s);
    for (var j = 0; j < lista.length; j++) {
      var L = lista[j], t0 = L.t, t1 = L.t + L.dur, bate = false, igual = false, sai = [];
      for (var m = 0; m < postos.length; m++) if (t0 < postos[m][1] - 0.02 && t1 > postos[m][0] + 0.02) { bate = true; break; }
      for (var m2 = 0; m2 < tr.clips.numItems && !bate; m2++) {
        var vc = tr.clips[m2], va = vc.start.seconds, vb = vc.end.seconds;
        if (t0 >= vb - 0.02 || t1 <= va + 0.02) continue;
        // o b-roll que o painel acabou de pôr sobrou 1 ou 2 quadros por cima deste: não é motivo pra pular (o de agora cobre a sobra)
        var sobra = false; for (var m5 = 0; m5 < postos.length; m5++) if (Math.abs(va - postos[m5][0]) < 0.05 && t0 >= postos[m5][1] - 0.02 && vb - t0 < 0.15) sobra = true;
        if (sobra) continue;
        if (!trocar || !mp_brollMeu(vc)) { bate = true; break; }
        var vm = ""; try { vm = mp_normal(vc.projectItem.getMediaPath()); } catch (e11) {}
        if (vm === mp_normal(L.arquivo) && Math.abs(va - t0) < 0.05 && Math.abs(vb - t1) < 0.1) { igual = true; break; }
        var preso = false; for (var m4 = 0; m4 < postos.length; m4++) if (va < postos[m4][1] - 0.02 && vb > postos[m4][0] + 0.02) preso = true;
        if (preso) { bate = true; break; }
        sai.push({ c: vc, t: va });
      }
      if (bate) { pulados++; continue; }
      if (igual) { iguais++; postos.push([t0, t1]); continue; }
      var item = mp_achaNaBin(bin, L.arquivo);
      if (!item) { erros.push("não importou: " + L.arquivo); continue; }
      try {
        var ini = new Time(); ini.seconds = L.ini || 0;
        var fim = new Time(); fim.seconds = (L.ini || 0) + L.dur;
        var foto = /\.(jpe?g|png|webp|bmp|tiff?)$/i.test(L.arquivo), sub = item;
        // foto: o Premiere trata como um clipe de 12 horas e ignora o subclipe; marca a entrada/saída nela mesma
        if (foto) { item.setInPoint(ini, 4); item.setOutPoint(fim, 4); }
        else sub = item.createSubClip(item.name + " @" + (Math.round(t0 * 10) / 10) + "s", ini, fim, 0, 1, 0) || item;
        try { criados[sub.nodeId] = true; criados[item.nodeId] = true; } catch (e5) {}
        var jaTinha = false;
        for (var m3 = sai.length - 1; m3 >= 0; m3--) { if (Math.abs(sai[m3].t - t0) < 0.1) jaTinha = true; sai[m3].c.remove(0, 0); trocados++; }
        tr.overwriteClip(sub, mp_tempo(t0));
        // a mídia com outro fps às vezes perde ou ganha 1 quadro no fim: acerta no fim pedido (o subclipe não tem limite rígido)
        try { for (var z = 0; z < tr.clips.numItems; z++) { var pc = tr.clips[z]; if (Math.abs(pc.start.seconds - t0) < 0.02) { var fpsS = 30; try { fpsS = 1 / s.getSettings().videoFrameRate.seconds; } catch (e9) {} var t1q = Math.round(t1 * fpsS) / fpsS; if (pc.end.seconds < t1q - 0.001) { var tf = new Time(); tf.ticks = String(Math.round(t1q * 254016000000)); pc.end = tf; } if (pc.end.seconds > t1q + 0.001) { var tc = new Time(); tc.ticks = String(Math.round(t1q * 254016000000)); pc.end = tc; } if (L.escala) mp_poeEscala(pc, L.escala); break; } } } catch (e8) {}
        postos.push([t0, t1]); ok++; if (!jaTinha) tempos.push(t0);   // onde já tinha b-roll, o whoosh já está lá
      } catch (e2) { erros.push(t0.toFixed(2) + "s: " + e2); }
    }
    // o Premiere às vezes traz o áudio do b-roll junto (mesmo pedindo só vídeo) e ele apaga o que
    // estava na trilha de áudio (música, SFX). Tira esse áudio e recoloca o que foi apagado.
    var tirados = 0, restaurados = 0, perdidos = [];
    for (var a = 0; a < s.audioTracks.numTracks; a++) {
      var at = s.audioTracks[a];
      for (var k2 = at.clips.numItems - 1; k2 >= 0; k2--) {
        var cl = at.clips[k2], pid = "";
        try { pid = cl.projectItem ? cl.projectItem.nodeId : ""; } catch (e6) {}
        if (pid && criados[pid]) { try { cl.remove(0, 0); tirados++; } catch (e7) {} }
      }
    }
    if (tirados) {
      var depois = mp_fotoAudio(s);
      for (var b = 0; b < antes.length; b++) {
        var A = antes[b], inteiro = false;
        for (var d = 0; d < depois.length; d++) { var D = depois[d]; if (D.t === A.t && D.id === A.id && Math.abs(D.ini - A.ini) < 0.02 && Math.abs(D.fim - A.fim) < 0.02) { inteiro = true; break; } }
        if (inteiro || !A.pi) continue;
        var durMidia = -1; try { durMidia = A.pi.getOutPoint().seconds - A.pi.getInPoint().seconds; } catch (e8) {}
        if (Math.abs(durMidia - (A.fim - A.ini)) < 0.06) {
          try { s.audioTracks[A.t].overwriteClip(A.pi, mp_tempo(A.ini)); restaurados++; } catch (e9) { perdidos.push("A" + (A.t + 1) + " " + A.ini.toFixed(1) + "s"); }
        } else perdidos.push("A" + (A.t + 1) + " " + A.ini.toFixed(1) + "s (" + A.nome + ")");
      }
    }
    if (perdidos.length) erros.push("Não consegui recolocar estes áudios (confira, pode ter buraco): " + perdidos.join(", "));
    return mp_ok({ trilha: trilha + 1, trocados: trocados, iguais: iguais, colocados: ok, pulados: pulados, importados: faltam.length, erros: erros, tempos: tempos, audioTirado: tirados, restaurados: restaurados });
  } catch (e) { return mp_erro(e); }
}

// Corte de silêncio/takes: duplica a sequência ativa, esvazia a V1/A1 da cópia e remonta só os trechos que ficam.
// planoJson = '[{"clipe":0,"ini":10.0,"fim":12.2}, ...]' (clipe = índice na V1, ou na A1 se a V1 estiver vazia; ini/fim = tempo da mídia)
function mp_sequenciaCortada(planoJson, fonte) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var plano = eval("(" + planoJson + ")");
    var temV = s.videoTracks.numTracks > 0 && s.videoTracks[0].clips.numItems > 0;
    if (!fonte) fonte = temV ? "V1" : "A1";
    var orig = fonte === "V1" ? s.videoTracks[0] : s.audioTracks[0], itens = [];
    for (var i = 0; i < orig.clips.numItems; i++) itens.push(orig.clips[i].projectItem);
    // a fala vem de um vídeo (com áudio junto)? então o corte refaz a V1 (vídeo + áudio ligados); senão, só a A1
    var ehVideo = function (pi) { var p = ""; try { p = pi.getMediaPath(); } catch (e) {} return /.(mp4|mov|mkv|avi|webm|m4v|mxf|mts)$/i.test(p); };
    var usaV = fonte === "V1" || (temV && itens.length && ehVideo(itens[0]));
    var antes = {}; for (var a = 0; a < app.project.sequences.numSequences; a++) antes[app.project.sequences[a].sequenceID] = true;
    s.clone();
    var nova = null;
    for (var b = 0; b < app.project.sequences.numSequences; b++) { var q = app.project.sequences[b]; if (!antes[q.sequenceID]) nova = q; }
    if (!nova) return mp_erro("Não consegui duplicar a sequência.");
    var base = s.name.replace(/ \(cortada( \d+)?\)$/, "") + " (cortada", nomes = {};
    for (var c2 = 0; c2 < app.project.sequences.numSequences; c2++) nomes[app.project.sequences[c2].name] = true;
    var nn = base + ")", num = 2; while (nomes[nn]) { nn = base + " " + num + ")"; num++; }
    nova.name = nn;
    // esvazia a A1 da cópia (e a V1 só se o vídeo vai ser refeito); o resto fica como está
    var limpar = [usaV && nova.videoTracks.numTracks ? nova.videoTracks[0] : null, nova.audioTracks.numTracks ? nova.audioTracks[0] : null];
    for (var L = 0; L < limpar.length; L++) if (limpar[L]) for (var k = limpar[L].clips.numItems - 1; k >= 0; k--) { try { limpar[L].clips[k].remove(0, 0); } catch (e1) {} }
    var bin = mp_bin("Cortes"), cursor = 0, ok = 0, erros = [];
    // trabalha em quadros inteiros (ticks): somar segundos quebrados deixava buracos de 1-2 quadros
    var tpq = 0; try { tpq = Number(s.timebase); } catch (et) {}
    if (!(tpq > 0)) tpq = 254016000000 / 30;
    var noQuadro = function (seg) { return Math.round(seg * 254016000000 / tpq); };
    var emTicks = function (q) { var t = new Time(); t.ticks = String(Math.round(q * tpq)); return t; };
    var cursorQ = 0;
    var dest = usaV ? nova.videoTracks[0] : nova.audioTracks[0];
    for (var j = 0; j < plano.length; j++) {
      var m = plano[j], pi = itens[m.clipe];
      if (!pi) { erros.push("clipe " + m.clipe + " não existe"); continue; }
      try {
        var qi = noQuadro(m.ini), qf = noQuadro(m.fim);
        if (qf <= qi) continue;
        var sub = pi.createSubClip(pi.name + " corte " + (j + 1), emTicks(qi), emTicks(qf), 0, 1, 1);
        try { sub.moveBin(bin); } catch (e2) {}
        if (m.t != null) cursorQ = noQuadro(m.t);   // cada criativo fica no seu lugar (espaços entre eles mantidos)
        dest.overwriteClip(sub, emTicks(cursorQ));
        cursorQ += qf - qi; cursor = cursorQ * tpq / 254016000000; ok++;
      } catch (e3) { erros.push((j + 1) + ": " + e3); }
    }
    try { app.project.openSequence(nova.sequenceID); } catch (e4) {}
    return mp_ok({ nome: nova.name, pedacos: ok, duracao: cursor, erros: erros });
  } catch (e) { return mp_erro(e); }
}

// ---------- punch-in (zoom pela Escala do Movimento) ----------
function mp_escalaDe(item) {
  for (var c = 0; c < item.components.numItems; c++) {
    var comp = item.components[c];
    if (comp.matchName === "AE.ADBE Motion") return comp.properties[1];   // 0 = Posição, 1 = Escala
  }
  return null;
}
function mp_t(seg) { var t = new Time(); t.seconds = seg; return t; }
function mp_chave(p, seg, valor) {
  try { p.addKey(mp_t(seg)); p.setValueAtKey(mp_t(seg), valor, 1); }
  catch (e) { p.addKey(seg); p.setValueAtKey(seg, valor, 1); }
}
// Escala "de verdade" do clipe, sem o zoom que a gente já tenha colocado (a menor chave)
function mp_escalaBase(p) {
  if (!p.isTimeVarying()) return p.getValue();
  var ks = p.getKeys(), menor = null;
  for (var k = 0; k < ks.length; k++) { var v = p.getValueAtKey(ks[k]); if (menor === null || v < menor) menor = v; }
  return menor === null ? p.getValue() : menor;
}
// Escala do efeito Transformar do clipe (põe o efeito se ainda não tiver). Deixa o Movimento livre pra ajustes à mão.
function mp_qeClipe(qeTrilha, cl) {
  for (var i = 0; i < qeTrilha.numItems; i++) {
    var it = qeTrilha.getItemAt(i);
    if (!it || it.type === "Empty") continue;
    var st = null; try { st = it.start.secs; } catch (e) {}
    if (st !== null && Math.abs(st - cl.start.seconds) < 0.02) return it;
  }
  return null;
}
function mp_ehTransf(comp) {
  var mn = String(comp.matchName || ""), dn = String(comp.displayName || "");
  return /geometry/i.test(mn) || /^transform/i.test(dn);
}
function mp_achaTransf(cl) {
  for (var c = cl.components.numItems - 1; c >= 0; c--) if (mp_ehTransf(cl.components[c])) return cl.components[c];
  return null;
}
function mp_listaComp(cl) {
  var l = []; for (var c = 0; c < cl.components.numItems; c++) l.push(cl.components[c].displayName + " [" + cl.components[c].matchName + "]");
  return l.join(", ");
}
// pega o clipe de novo direto da sequência ativa (o objeto antigo não enxerga efeitos novos)
function mp_clipeFresco(trilha, idx) { return app.project.activeSequence.videoTracks[trilha].clips[idx]; }
function mp_transfDe(cl, qeTrilha, criar, tr, idx) {
  // o punch-in usa um Transformar parado (Posição sem chaves). O da câmera no rosto (Posição animada) fica intacto.
  // Não dá pra confiar na ordem: o Premiere põe o efeito novo antes ou depois dos outros.
  var parado = function (c) { for (var k = c.components.numItems - 1; k >= 0; k--) { var x = c.components[k]; if (mp_ehTransf(x) && !x.properties[1].isTimeVarying()) return x; } return null; };
  var comp = parado(cl);
  if (!comp && criar) {
    var fx = null, nomes = ["Transformar", "Transform"];
    for (var n = 0; n < nomes.length && !fx; n++) { try { fx = qe.project.getVideoEffectByName(nomes[n]); } catch (e) {} }
    if (!fx) throw "não achei o efeito Transformar no Premiere";
    var q = mp_qeClipe(qeTrilha, cl); if (!q) throw "não achei o clipe pra pôr o efeito";
    q.addVideoEffect(fx);
    cl = mp_clipeFresco(tr, idx);
    comp = parado(cl);
    if (!comp) throw "o efeito Transformar entrou, mas não consegui ler ele. Efeitos do clipe: " + mp_listaComp(cl);
  }
  if (!comp) return null;
  // acha as propriedades pelo nome (PT ou EN); se não achar, usa a posição padrão (2 = escala uniforme, 3 = escala)
  var props = comp.properties, escala = null, uniforme = null;
  for (var k = 0; k < props.numItems; k++) {
    var nm = String(props[k].displayName || "").toLowerCase();
    if (!uniforme && /uniform/.test(nm)) uniforme = props[k];
    else if (!escala && /(escala|scale)/.test(nm) && !/(largura|width|uniform)/.test(nm)) escala = props[k];
  }
  if (!uniforme) uniforme = props[2];
  if (!escala) escala = props[3];
  try { if (!uniforme.getValue()) uniforme.setValue(true, 1); } catch (e2) {}
  return escala;
}

// modo: "sutil" (zoom lento em cada clipe) ou "eventos" (eventosJson = [{t, m}] em tempo da sequência; m = multiplicador)
// intensidade (sutil): quanto cresce até o fim do clipe (0.06 = +6%). rampa: segundos da transição do zoom (0 = corte seco).
// "tirar" volta a escala do Transformar pra 100%.
function mp_punchin(trilha, modo, eventosJson, intensidade, rampa) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    if (trilha >= s.videoTracks.numTracks) return mp_erro("A sequência só tem " + s.videoTracks.numTracks + " trilhas de vídeo.");
    app.enableQE();
    var qeTrilha = qe.project.getActiveSequence().getVideoTrackAt(trilha);
    var tr = s.videoTracks[trilha], ev = eventosJson ? eval("(" + eventosJson + ")") : [];
    var fps = 30; try { fps = 1 / s.getSettings().videoFrameRate.seconds; } catch (e0) {}
    var quadro = 1 / fps, ok = 0, chaves = 0, erros = [], comMovimento = 0;
    rampa = rampa || 0;
    for (var i = 0; i < tr.clips.numItems; i++) {
      var cl = tr.clips[i];
      try {
        var mv = mp_escalaDe(cl); if (mv && mv.isTimeVarying()) comMovimento++;
        var p = mp_transfDe(cl, qeTrilha, modo !== "tirar", trilha, i);
        cl = mp_clipeFresco(trilha, i);
        if (!p) { if (modo === "tirar") ok++; else erros.push(cl.name + ": sem escala no Transformar"); continue; }
        p.setTimeVarying(false); p.setValue(100, 1);
        if (modo === "tirar") { ok++; continue; }
        p.setTimeVarying(true);
        var ini = cl.start.seconds, fim = cl.end.seconds, entrada = cl.inPoint.seconds;
        var local = function (t) { return entrada + (t - ini); };
        if (modo === "sutil") {
          mp_chave(p, local(ini), 100); mp_chave(p, local(fim - quadro), 100 * (1 + intensidade)); chaves += 2;
        } else {
          var m0 = 1; for (var a = 0; a < ev.length; a++) if (ev[a].t <= ini + 0.001) m0 = ev[a].m;
          mp_chave(p, local(ini), 100 * m0); chaves++;
          var atual = m0, ultimo = ini;
          for (var b = 0; b < ev.length; b++) {
            var e = ev[b];
            if (e.t <= ini + quadro || e.t >= fim - quadro || e.m === atual) continue;
            if (rampa > 0) {
              // zoom gradual: começa no momento e chega no valor novo depois de "rampa" segundos
              var chega = Math.min(e.t + rampa, fim - quadro);
              mp_chave(p, local(Math.max(e.t, ultimo + quadro)), 100 * atual);
              mp_chave(p, local(chega), 100 * e.m); ultimo = chega;
            } else {
              mp_chave(p, local(e.t - quadro), 100 * atual);   // segura até 1 quadro antes
              mp_chave(p, local(e.t), 100 * e.m);              // e pula (corte de câmera)
              ultimo = e.t;
            }
            atual = e.m; chaves += 2;
          }
        }
        var pegou = 0; try { pegou = p.isTimeVarying() ? p.getKeys().length : 0; } catch (e3) {}
        if (!pegou) erros.push(cl.name + ": o Premiere não aceitou as chaves de escala (" + (p.displayName || "?") + ")");
        ok++;
      } catch (e1) { erros.push(cl.name + ": " + e1); }
    }
    return mp_ok({ trilha: trilha + 1, clipes: ok, chaves: chaves, erros: erros, comMovimento: comMovimento });
  } catch (e) { return mp_erro(e); }
}

// Pontos de volume (Nível) no clipe de áudio que começa em t0 na trilha. chavesJson = [{t, db}] em tempo da sequência.
function mp_volumeChaves(trilha, t0, chavesJson) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var tr = s.audioTracks[trilha], cl = null;
    for (var i = 0; i < tr.clips.numItems; i++) if (Math.abs(tr.clips[i].start.seconds - t0) < 0.05) cl = tr.clips[i];
    if (!cl) return mp_erro("Não achei o clipe da música na A" + (trilha + 1));
    var nivel = null;
    for (var c = 0; c < cl.components.numItems && !nivel; c++) {
      var comp = cl.components[c];
      for (var k = 0; k < comp.properties.numItems; k++) if (/(n[ií]vel|level)/i.test(String(comp.properties[k].displayName))) { nivel = comp.properties[k]; break; }
    }
    if (!nivel) return mp_erro("Não achei o Nível do volume no clipe da música");
    var ch = eval("(" + chavesJson + ")"), ini = cl.start.seconds, entrada = cl.inPoint.seconds, n = 0;
    var valor = function (db) { return Math.pow(10, (db - 15) / 20); };   // escala interna do Premiere (0 dB = 0.1778)
    nivel.setTimeVarying(true);
    for (var j = 0; j < ch.length; j++) { mp_chave(nivel, entrada + (ch[j].t - ini), valor(ch[j].db)); n++; }
    return mp_ok({ chaves: n });
  } catch (e) { return mp_erro(e); }
}

// Quais trilhas de áudio estão vazias (pra música não cair em cima dos SFX ou da voz)
function mp_trilhasAudio() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var l = [];
    for (var i = 0; i < s.audioTracks.numTracks; i++) l.push({ i: i, vazia: s.audioTracks[i].clips.numItems === 0 });
    return mp_ok({ trilhas: l });
  } catch (e) { return mp_erro(e); }
}

// Insere uma música/SFX na posição da agulha, numa trilha de áudio
function mp_inserirAudio(caminho, trilha, nomeBin) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    if (trilha >= s.audioTracks.numTracks) return mp_erro("A sequência só tem " + s.audioTracks.numTracks + " trilhas de áudio. Crie a A" + (trilha + 1) + ".");
    var bin = mp_bin(nomeBin || "Música e SFX");
    var item = mp_achaNaBin(bin, caminho);
    if (!item) { app.project.importFiles([caminho], true, bin, false); item = mp_achaNaBin(bin, caminho); }
    if (!item) return mp_erro("O Premiere não importou: " + caminho);
    var agulha = s.getPlayerPosition();
    s.audioTracks[trilha].overwriteClip(item, agulha);
    return mp_ok({ trilha: trilha + 1, t: agulha.seconds });
  } catch (e) { return mp_erro(e); }
}

// trechos que já têm selo ou animação do Feital Pop por cima (pra não empilhar outra animação ali)
function mp_sobreposicoes() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var out = [];
    for (var t = 1; t < s.videoTracks.numTracks; t++) for (var k = 0; k < s.videoTracks[t].clips.numItems; k++) {
      var c = s.videoTracks[t].clips[k], m = ""; try { m = c.projectItem.getMediaPath(); } catch (e1) {}
      if (/[\\\/](selos|animacoes)[\\\/]/i.test(m)) out.push([c.start.seconds, c.end.seconds]);
    }
    return mp_ok({ trechos: out });
  } catch (e) { return mp_erro(e); }
}

// ================= encaixar avatar (vídeos do HeyGen de volta na timeline) =================
// listaJson = [{arq, de, ate, t, nome, escala}] (de/ate = tempo dentro do vídeo; t = tempo na sequência).
// Cada item vira um subclipe só de vídeo (bin "Avatar (encaixado)") posto em t na trilha de vídeo "trilha" (0 = V1).
// Onde a trilha já tem clipe, pula (salvo "forcar"): nunca apaga nada sem você pedir.
function mp_encaixarAvatar(listaJson, trilha, forcar) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    if (trilha >= s.videoTracks.numTracks) return mp_erro("A sequência só tem " + s.videoTracks.numTracks + " trilha(s) de vídeo.");
    var l = eval("(" + listaJson + ")"), bin = mp_bin("Avatar (encaixado)"), tr = s.videoTracks[trilha], feitos = 0, erros = [], fps = 30;
    try { fps = 1 / s.getSettings().videoFrameRate.seconds; } catch (e0) {}
    var TK = 254016000000, tempoQ = function (x) { var t = new Time(); t.ticks = String(Math.round(Math.round(x * fps) / fps * TK)); return t; };
    for (var i = 0; i < l.length; i++) {
      var L = l[i], t0 = Math.round(L.t * fps) / fps, t1 = Math.round((L.t + L.ate - L.de) * fps) / fps, rot = L.nome;
      var ocupado = false;
      for (var k = 0; k < tr.clips.numItems; k++) { var c = tr.clips[k]; if (c.start.seconds < t1 - 0.01 && c.end.seconds > t0 + 0.01) ocupado = true; }
      if (ocupado && !forcar) { erros.push(rot + ": a V" + (trilha + 1) + " já tem clipe nesse trecho, deixei como estava"); continue; }
      try {
        var item = mp_achaNaBin(bin, L.arq);
        if (!item) { app.project.importFiles([L.arq], true, bin, false); item = mp_achaNaBin(bin, L.arq); }
        if (!item) { erros.push(rot + ": o Premiere não importou " + L.arq); continue; }
        var sub = item.createSubClip(rot, mp_tempo(L.de + 0.001), mp_tempo(L.de + (t1 - t0) + 0.001), 0, 1, 0);   // só vídeo: a voz continua a da A1
        try { sub.moveBin(bin); } catch (e1) {}
        tr.overwriteClip(sub, tempoQ(t0));
        var cl = null; for (var z = 0; z < tr.clips.numItems; z++) if (Math.abs(tr.clips[z].start.seconds - t0) < 0.02) cl = tr.clips[z];
        if (!cl) { erros.push(rot + ": não entrou na timeline"); continue; }
        if (Math.abs(cl.end.seconds - t1) > 0.001) { try { cl.end = tempoQ(t1); } catch (e2) {} }
        if (L.escala) mp_poeEscala(cl, L.escala);
        feitos++;
      } catch (e3) { erros.push(rot + ": " + e3); }
    }
    return mp_ok({ feitos: feitos, erros: erros });
  } catch (e) { return mp_erro(e); }
}

// ================= exportar versões (H1/H2 + corpo) =================
// Pedaços da sequência ativa: blocos de conteúdo separados por espaço vazio (modo "espacos")
// ou começando em cada marcador (modo "marcadores"). Considera só as trilhas de vídeo.
function mp_pedacosExport(modo, folgaMin) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var iv = [];
    for (var t = 0; t < s.videoTracks.numTracks; t++) { var tr = s.videoTracks[t]; for (var k = 0; k < tr.clips.numItems; k++) iv.push([tr.clips[k].start.seconds, tr.clips[k].end.seconds]); }
    if (!iv.length) return mp_erro("A sequência não tem clipes de vídeo.");
    iv.sort(function (a, b) { return a[0] - b[0]; });
    var blocos = [];
    for (var i = 0; i < iv.length; i++) {
      var u = blocos[blocos.length - 1];
      if (u && iv[i][0] <= u[1] + (folgaMin || 0.3)) { if (iv[i][1] > u[1]) u[1] = iv[i][1]; }
      else blocos.push([iv[i][0], iv[i][1]]);
    }
    if (modo === "marcadores") {
      var ms = s.markers, marcas = [];
      if (ms && ms.numMarkers > 0) { var m = ms.getFirstMarker(); while (m) { marcas.push({ t: m.start.seconds, nome: m.name || "" }); m = ms.getNextMarker(m); } }
      if (!marcas.length) return mp_erro("A sequência não tem marcadores. Ponha um marcador (M) no começo de cada pedaço.");
      marcas.sort(function (a, b) { return a.t - b.t; });
      var fimTudo = blocos[blocos.length - 1][1], out = [];
      for (var j = 0; j < marcas.length; j++) {
        var ini = marcas[j].t, lim = j + 1 < marcas.length ? marcas[j + 1].t : fimTudo, fim = ini;
        for (var b = 0; b < iv.length; b++) if (iv[b][0] < lim && iv[b][1] > ini) fim = Math.max(fim, Math.min(lim, iv[b][1]));
        if (fim > ini + 0.05) out.push({ ini: ini, fim: fim, nome: marcas[j].nome });
      }
      return mp_ok({ pedacos: out, fps: 1 / s.getSettings().videoFrameRate.seconds });
    }
    var lista = []; for (var c = 0; c < blocos.length; c++) lista.push({ ini: blocos[c][0], fim: blocos[c][1], nome: "" });
    return mp_ok({ pedacos: lista, fps: 1 / s.getSettings().videoFrameRate.seconds });
  } catch (e) { return mp_erro(e); }
}

function mp_seqPorNome(nome) {
  for (var i = 0; i < app.project.sequences.numSequences; i++) if (app.project.sequences[i].name === nome) return app.project.sequences[i];
  return null;
}
function mp_seqPorId(id) {
  for (var i = 0; i < app.project.sequences.numSequences; i++) if (app.project.sequences[i].sequenceID === id) return app.project.sequences[i];
  return null;
}
function mp_limparSeq(seq) {
  var grupos = [seq.videoTracks, seq.audioTracks];
  for (var g = 0; g < 2; g++) for (var t = 0; t < grupos[g].numTracks; t++) { var tr = grupos[g][t]; for (var k = tr.clips.numItems - 1; k >= 0; k--) { try { tr.clips[k].remove(0, 0); } catch (e) {} } }
}

// versoesJson = [{nome, partes:[[ini,fim], ...]}] em tempo da sequência ativa.
// Cria uma sequência por versão (na bin "Versões (MeuPainel)") com os trechos aninhados em ordem.
// Se já existe uma sequência com o mesmo nome criada pelo painel, ela é refeita.
function mp_montarVersoes(versoesJson) {
  try {
    var src = mp_seq(); if (!src) return mp_erro("Nenhuma sequência aberta.");
    var srcId = src.sequenceID, srcItem = src.projectItem;
    if (!srcItem) return mp_erro("Não achei a sequência no painel Projeto.");
    var vs = eval("(" + versoesJson + ")"), bin = mp_bin("Versões (Feital Studio)"), feitas = [], erros = [], guardadas = [];
    for (var v = 0; v < vs.length; v++) {
      var V = vs[v];
      try {
        var velha = mp_seqPorNome(V.nome);
        if (velha && velha.sequenceID !== srcId) { var g = mp_nomeLivre(V.nome, "anterior"); velha.name = g; guardadas.push(g); }   // nunca apaga: pode ter edição sua nela
        var antes = {}; for (var a = 0; a < app.project.sequences.numSequences; a++) antes[app.project.sequences[a].sequenceID] = true;
        var ns = app.project.createNewSequenceFromClips(V.nome, [srcItem], bin);
        if (!ns || !ns.videoTracks) { ns = null; for (var b = 0; b < app.project.sequences.numSequences; b++) if (!antes[app.project.sequences[b].sequenceID]) ns = app.project.sequences[b]; }
        if (!ns) { erros.push(V.nome + ": não consegui criar a sequência"); continue; }
        try { ns.name = V.nome; } catch (e2) {}
        mp_limparSeq(ns);
        var cursor = mp_tempo(0), dest = ns.videoTracks[0], total = 0;
        for (var p = 0; p < V.partes.length; p++) {
          var ini = V.partes[p][0], fim = V.partes[p][1], quer = fim - ini;
          srcItem.setInPoint(ini, 4); srcItem.setOutPoint(fim, 4);
          dest.overwriteClip(srcItem, cursor);
          var cl = null; for (var k = 0; k < dest.clips.numItems; k++) if (Math.abs(dest.clips[k].start.seconds - cursor.seconds) < 0.02) cl = dest.clips[k];
          if (!cl) { erros.push(V.nome + ": parte " + (p + 1) + " não entrou"); continue; }
          if (Math.abs((cl.end.seconds - cl.start.seconds) - quer) > 0.05) erros.push(V.nome + ": parte " + (p + 1) + " ficou com " + (cl.end.seconds - cl.start.seconds).toFixed(2) + " s em vez de " + quer.toFixed(2) + " s");
          cursor = cl.end; total = cl.end.seconds;
        }
        try { srcItem.clearInPoint(); srcItem.clearOutPoint(); } catch (e3) {}
        feitas.push({ nome: V.nome, id: ns.sequenceID, duracao: total });
      } catch (e4) { erros.push(V.nome + ": " + e4); try { srcItem.clearInPoint(); srcItem.clearOutPoint(); } catch (e5) {} }
    }
    try { app.project.openSequence(srcId); } catch (e6) {}
    return mp_ok({ feitas: feitas, erros: erros, guardadas: guardadas });
  } catch (e) { return mp_erro(e); }
}

// Manda as sequências pro Media Encoder. listaJson = [{id, nome}]; pasta = destino; preset = .epr
function mp_extensaoExport(preset) {
  try { var s = mp_seq(); return mp_ok({ ext: s ? s.getExportFileExtension(preset) : "mp4" }); } catch (e) { return mp_ok({ ext: "mp4" }); }
}
function mp_exportarVersoes(listaJson, pasta, preset, iniciar, direto) {
  try {
    var l = eval("(" + listaJson + ")"), ok = 0, erros = [], diretos = 0, falhas = [];
    try { app.encoder.launchEncoder(); } catch (e0) { erros.push("Não consegui abrir o Media Encoder: " + e0); }
    var ENTIRE = 0; try { if (app.encoder.ENCODE_ENTIRE !== undefined) ENTIRE = app.encoder.ENCODE_ENTIRE; } catch (e9) {}
    for (var i = 0; i < l.length; i++) {
      var s = mp_seqPorId(l[i].id) || mp_seqPorNome(l[i].nome);
      if (!s) { erros.push(l[i].nome + ": sequência não encontrada"); continue; }
      // o Media Encoder pode ainda estar abrindo: tenta algumas vezes
      var foi = false, ultimo = "";
      for (var t = 0; t < (i === 0 ? 8 : 2) && !foi; t++) {
        try { var job = app.encoder.encodeSequence(s, l[i].saida, preset, ENTIRE, 1); foi = job !== false && job !== 0 && job !== "0"; if (!foi) ultimo = "a fila não aceitou"; }
        catch (e1) { ultimo = String(e1); }
        if (!foi) $.sleep(1500);
      }
      if (foi) { ok++; continue; }
      falhas.push({ s: s, l: l[i], erro: ultimo });
    }
    if (iniciar && ok) { try { app.encoder.startBatch(); } catch (e2) { erros.push("Não consegui iniciar a fila: " + e2); } }
    // plano B: exporta direto pelo Premiere (o Premiere fica ocupado até terminar)
    for (var f = 0; f < falhas.length; f++) {
      var F = falhas[f];
      if (!direto) { erros.push(F.l.nome + ": o Media Encoder recusou (" + F.erro + ")"); continue; }
      try { F.s.exportAsMediaDirect(F.l.saida, preset, ENTIRE); diretos++; }
      catch (e3) { erros.push(F.l.nome + ": o Media Encoder recusou (" + F.erro + ") e a exportação direta também falhou (" + e3 + ")"); }
    }
    return mp_ok({ enviados: ok, diretos: diretos, recusados: falhas.length, erros: erros });
  } catch (e) { return mp_erro(e); }
}

// ================= trechos do avatar: pinta rosa/verde =================
// trechosJson = [{ini, fim}] (tempo da sequência, já em quadros). Cada trecho vira um subclipe próprio (rosa) na V1 e na A1;
// o resto da V1/A1 fica verde. corSim/corNao = índice do rótulo (6 = Rosa, 5 = Floresta).
function mp_pintarTrechos(trechosJson, corSim, corNao) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var trs = eval("(" + trechosJson + ")"), bin = mp_bin("Avatar (trechos)"), feitos = 0, erros = [], n = 0;
    var tracks = [];
    if (s.videoTracks.numTracks && s.videoTracks[0].clips.numItems) tracks.push({ tr: s.videoTracks[0], video: true });
    if (s.audioTracks.numTracks && s.audioTracks[0].clips.numItems) tracks.push({ tr: s.audioTracks[0], video: false });
    if (!tracks.length) return mp_erro("A V1 e a A1 estão vazias.");
    if (corNao >= 0) for (var a = 0; a < tracks.length; a++) for (var k = 0; k < tracks[a].tr.clips.numItems; k++) { try { tracks[a].tr.clips[k].projectItem.setColorLabel(corNao); } catch (e0) {} }
    for (var i = 0; i < trs.length; i++) {
      n++;
      for (var b = 0; b < tracks.length; b++) {
        var T = tracks[b], partes = [];
        for (var c = 0; c < T.tr.clips.numItems; c++) {
          var cl = T.tr.clips[c], x = Math.max(trs[i].ini, cl.start.seconds), y = Math.min(trs[i].fim, cl.end.seconds);
          if (y - x > 0.05) partes.push({ dur: y - x, pi: cl.projectItem,   // 1 quadro não: o Premiere ignora o tamanho e insere a mídia inteira
            mi: cl.inPoint.seconds + (x - cl.start.seconds), mf: cl.inPoint.seconds + (y - cl.start.seconds), x: x, nome: cl.name });
        }
        for (var p = 0; p < partes.length; p++) {
          var P = partes[p];
          try {
            var sub = P.pi.createSubClip("avatar " + n + (partes.length > 1 ? "." + (p + 1) : "") + " - " + P.nome, mp_tempo(P.mi + 0.001), mp_tempo(P.mf + 0.001), 0, T.video ? 1 : 0, T.video ? 0 : 1);   // +1 ms: sem isso o arredondamento pra baixo come 1 quadro
            try { sub.moveBin(bin); } catch (e1) {}
            try { sub.setColorLabel(corSim); } catch (e2) {}
            T.tr.overwriteClip(sub, mp_tempo(P.x)); feitos++;
            // confere o tamanho que entrou de verdade
            for (var z = 0; z < T.tr.clips.numItems; z++) { var cz = T.tr.clips[z]; if (Math.abs(cz.start.seconds - P.x) < 0.01) { if (Math.abs(cz.end.seconds - cz.start.seconds - P.dur) > 0.1) erros.push((T.video ? "V1 " : "A1 ") + P.x.toFixed(2) + "s: o pedaço entrou com tamanho errado. Desfaça com Ctrl+Z e me avise"); break; } }
          } catch (e3) { erros.push((T.video ? "V1 " : "A1 ") + P.x.toFixed(2) + "s: " + e3); }
        }
      }
    }
    return mp_ok({ trechos: trs.length, pedacos: feitos, erros: erros });
  } catch (e) { return mp_erro(e); }
}

// Clipes com o rótulo de cor "cor" numa trilha (tipo "a" = áudio, "v" = vídeo; idx 0 = A1/V1) + todos os clipes (pra separar os criativos)
function mp_clipesDaCor(cor, tipo, idx) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    tipo = tipo || "a"; idx = idx || 0;
    var grupo = tipo === "v" ? s.videoTracks : s.audioTracks, fonte = (tipo === "v" ? "V" : "A") + (idx + 1);
    if (idx >= grupo.numTracks) return mp_erro("A sequência não tem a " + fonte + ".");
    var tr = grupo[idx];
    if (!tr.clips.numItems) return mp_erro("A " + fonte + " está vazia.");
    var da = [], todos = [];
    for (var i = 0; i < tr.clips.numItems; i++) {
      var c = tr.clips[i], pi = c.projectItem, cam = "", rot = -1;
      try { cam = pi ? pi.getMediaPath() : ""; } catch (e1) {}
      try { if (typeof c.getColorLabel === "function") rot = c.getColorLabel(); } catch (e3) { rot = -1; }
      if (!(rot >= 0)) { try { rot = pi ? pi.getColorLabel() : -1; } catch (e2) {} }
      var x = { nome: c.name, midia: cam, entrada: c.inPoint.seconds, saida: c.outPoint.seconds, inicio: c.start.seconds, fim: c.end.seconds, rot: rot };
      todos.push(x);
      if (rot === cor) da.push(x);
    }
    return mp_ok({ fonte: fonte, clipes: da, todos: todos });
  } catch (e) { return mp_erro(e); }
}

// Exporta UMA versão. modo: "abrir" (só abre o Media Encoder), "iniciar" (começa a fila),
// "fila" (manda pro Media Encoder; tenta "tentativas" vezes), "direto" (exporta pelo Premiere e confere o arquivo).
function mp_exportarUma(id, nome, saida, preset, modo, tentativas) {
  try {
    if (modo === "abrir") { app.encoder.launchEncoder(); return mp_ok({}); }
    if (modo === "iniciar") { app.encoder.startBatch(); return mp_ok({}); }
    var s = mp_seqPorId(id) || mp_seqPorNome(nome);
    if (!s) return mp_ok({ foi: false, erro: "sequência não encontrada" });
    var ENTIRE = 0; try { if (app.encoder.ENCODE_ENTIRE !== undefined) ENTIRE = app.encoder.ENCODE_ENTIRE; } catch (e9) {}
    if (modo === "fila") {
      var ultimo = "";
      for (var t = 0; t < (tentativas || 1); t++) {
        try {
          var job = app.encoder.encodeSequence(s, saida, preset, ENTIRE, 1);
          if (job !== false && job !== 0 && job !== "0" && job !== undefined && job !== null) return mp_ok({ foi: true, job: String(job) });
          ultimo = "a fila não aceitou (resposta: " + job + ")";
        } catch (e1) { ultimo = String(e1); }
        $.sleep(1500);
      }
      return mp_ok({ foi: false, erro: ultimo });
    }
    // direto pelo Premiere: a função não avisa quando falha, então confere se o arquivo apareceu
    var ini = new Date().getTime(), ret = "";
    try { ret = s.exportAsMediaDirect(saida, preset, ENTIRE); } catch (e2) { return mp_ok({ foi: false, erro: String(e2) }); }
    var f = new File(saida), seg = (new Date().getTime() - ini) / 1000;
    if (!f.exists || f.length <= 0) return mp_ok({ foi: false, erro: "o Premiere não gerou o arquivo (resposta: " + ret + ")", segundos: seg });
    return mp_ok({ foi: true, tamanho: f.length, segundos: seg, ret: String(ret) });
  } catch (e) { return mp_erro(e); }
}

// Troca a mídia de todos os itens do projeto que apontam pra "velho" (o áudio nivelado entra no lugar, os cortes continuam iguais)
function mp_trocarMidia(velho, novo) {
  try {
    var alvo = mp_normal(velho), trocados = 0, falhas = 0;
    var anda = function (pasta) {
      for (var i = 0; i < pasta.children.numItems; i++) {
        var it = pasta.children[i];
        if (it.type === ProjectItemType.BIN) { anda(it); continue; }
        var mp = ""; try { mp = it.getMediaPath(); } catch (e) {}
        if (mp && mp_normal(mp) === alvo) {
          try { if (it.canChangeMediaPath()) { it.changeMediaPath(novo, true); trocados++; } else falhas++; } catch (e2) { falhas++; }
        }
      }
    };
    anda(app.project.rootItem);
    return mp_ok({ trocados: trocados, falhas: falhas });
  } catch (e) { return mp_erro(e); }
}
// Ganho FIXO (sem pontos) no Nível do volume de todos os clipes da A1. db no máximo +6 (limite do Premiere).
function mp_nivelClipes(trilha, db) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var tr = s.audioTracks[trilha], n = 0, v = Math.pow(10, (db - 15) / 20);
    for (var i = 0; i < tr.clips.numItems; i++) {
      var cl = tr.clips[i], nivel = null;
      for (var c = 0; c < cl.components.numItems && !nivel; c++) { var comp = cl.components[c]; for (var k = 0; k < comp.properties.numItems; k++) if (/(n[ií]vel|level)/i.test(String(comp.properties[k].displayName))) { nivel = comp.properties[k]; break; } }
      if (!nivel) continue;
      try { nivel.setTimeVarying(false); nivel.setValue(v, 1); n++; } catch (e1) {}
    }
    return mp_ok({ clipes: n });
  } catch (e) { return mp_erro(e); }
}

// Trechos selecionados na timeline (na A1/V1), em tempo da sequência: [{ini, fim}]
function mp_selecaoTrechos() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var sel = s.getSelection(), iv = [];
    for (var i = 0; i < sel.length; i++) { var t = sel[i]; try { if (t.start && t.end) iv.push({ ini: t.start.seconds, fim: t.end.seconds }); } catch (e1) {} }
    iv.sort(function (a, b) { return a.ini - b.ini; });
    var jun = [];
    for (var k = 0; k < iv.length; k++) { var u = jun[jun.length - 1]; if (u && iv[k].ini <= u.fim + 0.02) { if (iv[k].fim > u.fim) u.fim = iv[k].fim; } else jun.push({ ini: iv[k].ini, fim: iv[k].fim }); }
    return mp_ok({ trechos: jun, clipes: sel.length });
  } catch (e) { return mp_erro(e); }
}

// Salva o projeto (Ctrl+S) pra o painel ler as cores dos clipes da timeline no .prproj
function mp_salvarParaLer() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    if (!app.project.path) return mp_ok({ projeto: "" });
    try { app.project.save(); } catch (e1) {}
    return mp_ok({ projeto: app.project.path, seqId: s.sequenceID, seqNome: s.name });
  } catch (e) { return mp_erro(e); }
}

// ===== Transições (deslize, zoom in/out, glitch) nos clipes dos dois lados de um corte =====
// Tudo por efeitos do próprio Premiere com quadros-chave só perto do corte (o Movimento fica livre).

// clipe da trilha de vídeo que cobre o tempo t (ignora legendas e luzes)
function mp_trEhExtra(cl) {
  var n = String(cl.name || "");
  if (/^legenda-|^selo-|light leak|feital-luz|feital-flash/i.test(n)) return true;
  var c = ""; try { c = cl.projectItem ? cl.projectItem.getMediaPath() : ""; } catch (e) {}
  return /meupainel-legendas|feital-luz|feital-flash|meupainel[\\\/]selos/i.test(c);
}
// o rosto do avatar está à vista em [a, b]? (a imagem de cima não é b-roll nem animação em algum momento do trecho)
// trechosJson = [[a, b], ...] → [true/false, ...]. Serve pra animação não cair em cima do rosto.
function mp_avatarAVista(trechosJson) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var L = eval("(" + trechosJson + ")"), out = [];
    var ehCobertura = function (cl) {
      var tp = "", m = ""; try { tp = String(cl.projectItem.treePath || ""); } catch (e1) {} try { m = cl.projectItem.getMediaPath(); } catch (e2) {}
      return /[\\\/]B-roll/i.test(tp) || /[\\\/](selos|animacoes)[\\\/]/i.test(m);
    };
    for (var k = 0; k < L.length; k++) {
      var a = L[k][0], b = L[k][1], viu = false;
      for (var q = 0; q < 6 && !viu; q++) {
        var t = a + (b - a) * (q + 0.5) / 6, topo = null;
        for (var v = s.videoTracks.numTracks - 1; v >= 0 && !topo; v--) {
          var tr = s.videoTracks[v];
          for (var i = 0; i < tr.clips.numItems; i++) { var cl = tr.clips[i]; if (cl.start.seconds <= t + 0.001 && cl.end.seconds > t + 0.001 && !mp_trEhExtra(cl) && !/[\\\/](selos|animacoes)[\\\/]/i.test((function () { try { return cl.projectItem.getMediaPath(); } catch (e) { return ""; } })())) { topo = cl; break; } }
        }
        if (topo && !ehCobertura(topo)) viu = true;
      }
      out.push(viu);
    }
    return mp_ok({ aVista: out });
  } catch (e) { return mp_erro(e); }
}
// clipe visível em t: o de cima (sem contar legenda/luz). Devolve {tr, idx}
function mp_trVisivel(s, t) {
  for (var v = s.videoTracks.numTracks - 1; v >= 0; v--) {
    var tr = s.videoTracks[v];
    for (var i = 0; i < tr.clips.numItems; i++) {
      var cl = tr.clips[i];
      if (cl.start.seconds <= t + 0.001 && cl.end.seconds > t + 0.001) { if (mp_trEhExtra(cl)) break; return { tr: v, idx: i }; }
    }
  }
  return null;
}
function mp_trClipe(r) { return app.project.activeSequence.videoTracks[r.tr].clips[r.idx]; }
// componente (efeito) do clipe pelo matchName; põe pelo QE se não tiver
function mp_trFx(r, match, nomePT) {
  var cl = mp_trClipe(r);
  var igual = function (m) { return m === match || (match === "AE.ADBE Geometry" && /geometry/i.test(m)); };
  for (var c = cl.components.numItems - 1; c >= 0; c--) if (igual(cl.components[c].matchName)) return cl.components[c];
  var fx = qe.project.getVideoEffectByName(nomePT);
  if (!fx) throw "não achei o efeito " + nomePT;
  var q = mp_qeClipe(qe.project.getActiveSequence().getVideoTrackAt(r.tr), cl);
  if (!q) throw "não achei o clipe no QE";
  q.addVideoEffect(fx);
  cl = mp_trClipe(r);
  for (var c2 = cl.components.numItems - 1; c2 >= 0; c2--) if (igual(cl.components[c2].matchName)) return cl.components[c2];
  throw "o efeito " + nomePT + " não apareceu no clipe";
}
function mp_trProp(comp, re, padrao) {
  for (var k = 0; k < comp.properties.numItems; k++) if (re.test(String(comp.properties[k].displayName || ""))) return comp.properties[k];
  return comp.properties[padrao];
}
// põe chaves [[t, valor], ...] (t em tempo da sequência) sem apagar as que já existem fora desse trecho
function mp_trChaves(r, p, chaves, neutro) {
  var cl = mp_trClipe(r), loc = function (t) { return cl.inPoint.seconds + (t - cl.start.seconds); };
  if (!p.isTimeVarying()) { p.setTimeVarying(true); }
  for (var k = 0; k < chaves.length; k++) {
    var t = Math.max(cl.start.seconds, Math.min(cl.end.seconds - 0.001, chaves[k][0]));
    mp_chave(p, loc(t), chaves[k][1]);
  }
}
// chaves numa curva: "in" acelera até o corte (saída), "out" sai rápido do corte e freia (entrada). v0/v1 número ou [x, y]
function mp_trCurva(a, b, v0, v1, modo, n) {
  n = n || 6; var out = [];
  for (var i = 0; i <= n; i++) {
    var u = i / n, e = modo === "in" ? u * u * u : 1 - Math.pow(1 - u, 3), v;
    if (v0 instanceof Array) { v = []; for (var j = 0; j < v0.length; j++) v.push(v0[j] + (v1[j] - v0[j]) * e); } else v = v0 + (v1 - v0) * e;
    out.push([a + (b - a) * u, v]);
  }
  return out;
}
// tipo: "deslize", "zoomin", "zoomout", "glitch". lado: "sai" (fim do clipe) ou "entra" (começo). d = duração de cada metade (s)
function mp_trLado(r, tipo, lado, t, d) {
  var sai = lado === "sai", a = sai ? t - d : t, b = sai ? t : t + d, meio = sai ? t - d * 0.45 : t + d * 0.45;
  if (tipo === "deslize") {
    var off = mp_trFx(r, "AE.ADBE Offset", "Deslocamento"), c = mp_trProp(off, /centro|center/i, 0);
    var bl = mp_trFx(r, "AE.ADBE Motion Blur", "Desfoque direcional");
    var dir = mp_trProp(bl, /dire/i, 0), dist = mp_trProp(bl, /dist/i, 1);
    try { dir.setValue(90, 1); } catch (e0) {}
    // o conteúdo corre pra esquerda e dá a volta (sem borda preta)
    if (sai) mp_trChaves(r, c, mp_trCurva(a, b, [0.5, 0.5], [-0.5, 0.5], "in"));
    else mp_trChaves(r, c, mp_trCurva(a, b, [1.5, 0.5], [0.5, 0.5], "out"));
    if (sai) mp_trChaves(r, dist, mp_trCurva(a, b, 0, 180, "in")); else mp_trChaves(r, dist, mp_trCurva(a, b, 180, 0, "out"));
  } else if (tipo === "zoomin" || tipo === "zoomout") {
    var tf = mp_trFx(r, "AE.ADBE Geometry", "Transformar");
    var esc = mp_trProp(tf, /^(escala|scale|dimensionar altura|scale height)$/i, 3), uni = mp_trProp(tf, /uniform/i, 2);
    try { if (!uni.getValue()) uni.setValue(true, 1); } catch (e1) {}
    var comp = mp_trProp(tf, /composi/i, 9), obt = mp_trProp(tf, /obturador|shutter angle/i, 10);
    try { comp.setValue(false, 1); obt.setValue(300, 1); } catch (e2) {}
    var cl2 = mp_trClipe(r), base = 100;
    try { base = esc.isTimeVarying() ? esc.getValueAtTime(mp_t(cl2.inPoint.seconds + ((sai ? a : b) - cl2.start.seconds))) : esc.getValue(); } catch (e3) {}
    if (tipo === "zoomin") {
      if (sai) mp_trChaves(r, esc, mp_trCurva(a, b, base, base * 1.9, "in"));
      else mp_trChaves(r, esc, mp_trCurva(a, b, base * 1.45, base, "out"));
    } else {
      if (sai) mp_trChaves(r, esc, mp_trCurva(a, b, base, base * 1.25, "in"));
      else mp_trChaves(r, esc, mp_trCurva(a, b, base * 2.2, base, "out"));
    }
  } else if (tipo === "glitch") {
    var g = mp_trFx(r, "AE.Mettle SkyBox Digital Glitch", "Anomalia digital para VR"), amp = mp_trProp(g, /amplitude/i, 7);
    // mais forte que o padrão: distorção ligada, cor e deslocamento no máximo
    var ajusta = [[/^distor..o$/i, true], [/distor..o de cor/i, 100], [/geom.trica em x/i, 100], [/complexidade/i, 70], [/taxa de distor/i, 100]];
    for (var j = 0; j < ajusta.length; j++) { try { mp_trProp(g, ajusta[j][0], -1).setValue(ajusta[j][1], 1); } catch (e4) {} }
    if (sai) mp_trChaves(r, amp, [[a, 0], [t - d * 0.55, 0], [t - 0.04, 100]]);
    else mp_trChaves(r, amp, [[t, 100], [t + d * 0.55, 0], [b, 0]]);
  }
}
// pontosJson = [{t, tipo, d}]  (t = momento do corte em segundos da sequência)
function mp_transicoes(pontosJson) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    app.enableQE();
    var pts = eval("(" + pontosJson + ")"), feitos = 0, erros = [];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], d = p.d || 0.25;
      // encaixa no corte de vídeo mais próximo (até 0,12 s), caso a fala e o vídeo não terminem no mesmo quadro
      var melhor = p.t, dist = 0.12;
      for (var v = 0; v < s.videoTracks.numTracks; v++) for (var c = 0; c < s.videoTracks[v].clips.numItems; c++) {
        var cl = s.videoTracks[v].clips[c]; if (mp_trEhExtra(cl)) continue;
        var bordas = [cl.start.seconds, cl.end.seconds];
        for (var b = 0; b < 2; b++) if (Math.abs(bordas[b] - p.t) < dist) { dist = Math.abs(bordas[b] - p.t); melhor = bordas[b]; }
      }
      p.t = melhor;
      var antes = mp_trVisivel(s, p.t - 0.05), depois = mp_trVisivel(s, p.t + 0.02);
      if (!antes && !depois) { erros.push(p.t.toFixed(2) + " s: nada visível dos dois lados"); continue; }
      try {
        if (antes && !(depois && antes.tr === depois.tr && antes.idx === depois.idx)) mp_trLado(antes, p.tipo, "sai", p.t, d);
        if (depois && !(antes && antes.tr === depois.tr && antes.idx === depois.idx)) mp_trLado(depois, p.tipo, "entra", p.t, d);
        feitos++;
      } catch (e1) { erros.push(p.t.toFixed(2) + " s (" + p.tipo + "): " + e1); }
    }
    return mp_ok({ feitos: feitos, erros: erros });
  } catch (e) { return mp_erro(e); }
}

// Trilha de vídeo vazia no topo (pra luz da transição ficar por cima de tudo). Cria uma se a de cima estiver ocupada.
function mp_trilhaTopo() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var n = s.videoTracks.numTracks;
    if (s.videoTracks[n - 1].clips.numItems === 0) return mp_ok({ trilha: n, criada: false });
    try { app.enableQE(); qe.project.getActiveSequence().addTracks(1, n, 0); } catch (e1) {}
    s = mp_seq();
    if (s.videoTracks.numTracks > n) return mp_ok({ trilha: s.videoTracks.numTracks, criada: true });
    return mp_erro("Não consegui criar uma trilha de vídeo no topo. Crie uma e rode de novo.");
  } catch (e) { return mp_erro(e); }
}

// Arquivos (vídeo/imagem) que já estão nas trilhas de vídeo da sequência aberta
function mp_midiasNaSequencia() {
  try {
    var s = mp_seq(); if (!s) return mp_ok({ midias: [], nome: "" });
    var l = [], visto = {};
    for (var v = 0; v < s.videoTracks.numTracks; v++) for (var i = 0; i < s.videoTracks[v].clips.numItems; i++) {
      var c = ""; try { var pi = s.videoTracks[v].clips[i].projectItem; c = pi ? pi.getMediaPath() : ""; } catch (e1) {}
      if (c && !visto[c]) { visto[c] = 1; l.push(c); }
    }
    return mp_ok({ midias: l, nome: s.name });
  } catch (e) { return mp_erro(e); }
}

// Mídias usadas nas OUTRAS sequências do projeto (variações do bloco: C175 H1, H2, corpo...).
// Pula a sequência aberta e as que têm o mesmo nome-base dela (rodadas anteriores do mesmo vídeo: "X (cortada 3)").
function mp_baseSeq(n) { var b = String(n || ""), a; do { a = b; b = b.replace(/\s*\((cortada|c[oó]pia|copy)[^)]*\)\s*$/i, ""); } while (b !== a); return b.toLowerCase(); }
function mp_midiasDoBloco() {
  try {
    var at = mp_seq(), base = at ? mp_baseSeq(at.name) : "", out = {}, nseq = 0;
    for (var k = 0; k < app.project.sequences.numSequences; k++) {
      var s = app.project.sequences[k]; if (!s || (at && s.sequenceID === at.sequenceID) || mp_baseSeq(s.name) === base) continue;
      var tem = false;
      for (var v = 1; v < s.videoTracks.numTracks; v++) for (var i = 0; i < s.videoTracks[v].clips.numItems; i++) {   // V2 pra cima = b-roll
        var c = ""; try { var pi = s.videoTracks[v].clips[i].projectItem; c = pi ? pi.getMediaPath() : ""; } catch (e1) {}
        if (!c || /\.(png|jpe?g|psd|ai|mogrt|aegraphic)$/i.test(c)) continue;
        if (!out[c]) out[c] = []; if (out[c].length < 3 && out[c][out[c].length - 1] !== s.name) out[c].push(s.name); tem = true;
      }
      if (tem) nseq++;
    }
    return mp_ok({ midias: out, nseq: nseq });
  } catch (e) { return mp_erro(e); }
}

// ===== 🔎 Revisor: lê a timeline inteira e marca sugestões com marcadores =====
// Mapa da sequência: todos os clipes de vídeo e áudio (com rótulo, efeitos e se é legenda/luz) + marcadores
function mp_mapaTimeline() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var fps = 30; try { fps = 1 / s.getSettings().videoFrameRate.seconds; } catch (e1) {}
    var V = [], A = [], M = [];
    for (var v = 0; v < s.videoTracks.numTracks; v++) {
      var tr = s.videoTracks[v];
      for (var i = 0; i < tr.clips.numItems; i++) {
        var cl = tr.clips[i], cam = "", rot = -1, fx = [], escAnim = false, escala = 100, fxIni = [], fxFim = [];
        try { cam = cl.projectItem ? cl.projectItem.getMediaPath() : ""; } catch (e2) {}
        try { if (typeof cl.getColorLabel === "function") rot = cl.getColorLabel(); } catch (e3) {}
        if (!(rot >= 0)) { try { rot = cl.projectItem ? cl.projectItem.getColorLabel() : -1; } catch (e4) {} }
        try {
          for (var k = 0; k < cl.components.numItems; k++) {
            var m = String(cl.components[k].matchName || "");
            if (m === "AE.ADBE Motion") { try { escAnim = cl.components[k].properties[1].isTimeVarying(); if (!escAnim) escala = cl.components[k].properties[1].getValue(); } catch (e5) {} }
            else if (m !== "AE.ADBE Opacity") {
              fx.push(m);
              // efeito de transição: tem chave perto do começo e/ou do fim do clipe?
              if (/Offset|Motion Blur|Glitch/i.test(m)) {
                var cp = cl.components[k], ini0 = cl.inPoint.seconds, fim0 = cl.outPoint.seconds, nI = false, nF = false;
                for (var pp = 0; pp < cp.properties.numItems; pp++) {
                  try { if (!cp.properties[pp].isTimeVarying()) continue; var ks = cp.properties[pp].getKeys() || [];
                    for (var kk = 0; kk < ks.length; kk++) { var kt = ks[kk].seconds != null ? ks[kk].seconds : ks[kk]; if (kt <= ini0 + 0.7) nI = true; if (kt >= fim0 - 0.7) nF = true; } } catch (e7) {}
                }
                if (nI) fxIni.push(m); if (nF) fxFim.push(m);
              }
            }
          }
        } catch (e6) {}
        V.push({ tr: v, i: i, nome: String(cl.name || ""), midia: cam, ini: cl.start.seconds, fim: cl.end.seconds, ent: cl.inPoint.seconds, sai: cl.outPoint.seconds, rot: rot, extra: mp_trEhExtra(cl), fx: fx, fxIni: fxIni, fxFim: fxFim, escAnim: escAnim, escala: escala });
      }
    }
    for (var a = 0; a < s.audioTracks.numTracks; a++) {
      var ta = s.audioTracks[a];
      for (var j = 0; j < ta.clips.numItems; j++) {
        var ca = ta.clips[j], cam2 = "";
        try { cam2 = ca.projectItem ? ca.projectItem.getMediaPath() : ""; } catch (e7) {}
        A.push({ tr: a, nome: String(ca.name || ""), midia: cam2, ini: ca.start.seconds, fim: ca.end.seconds });
      }
    }
    try {
      var ms = s.markers;
      if (ms && ms.numMarkers > 0) { var mk = ms.getFirstMarker(); while (mk) { M.push({ t: mk.start.seconds, nome: String(mk.name || "") }); mk = ms.getNextMarker(mk); } }
    } catch (e8) {}
    var dur = 0; try { dur = parseFloat(s.end) / 254016000000; } catch (e9) {}
    return mp_ok({ nome: s.name, fps: fps, duracao: dur, largura: s.frameSizeHorizontal, altura: s.frameSizeVertical, video: V, audio: A, marcadores: M, nV: s.videoTracks.numTracks, nA: s.audioTracks.numTracks });
  } catch (e) { return mp_erro(e); }
}

// "Impressão digital" barata da timeline (pra reanalisar sozinho só quando algo mudou)
function mp_assinaturaTimeline() {
  try {
    var s = mp_seq(); if (!s) return mp_ok({ ass: "" });
    var p = [s.sequenceID];
    var grupos = [s.videoTracks, s.audioTracks];
    for (var g = 0; g < 2; g++) for (var t = 0; t < grupos[g].numTracks; t++) {
      var tr = grupos[g][t], n = tr.clips.numItems, soma = 0;
      for (var i = 0; i < n; i++) soma += tr.clips[i].start.seconds * 3 + tr.clips[i].end.seconds;
      p.push(n + ":" + soma.toFixed(3));
    }
    return mp_ok({ ass: p.join("|") });
  } catch (e) { return mp_erro(e); }
}

// tira os marcadores que o Revisor pôs (nome começa com "Revisor")
function mp_limparRevisor() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var ms = s.markers, apagar = [];
    if (ms && ms.numMarkers > 0) { var m = ms.getFirstMarker(); while (m) { if (/^Revisor/.test(String(m.name || ""))) apagar.push(m); m = ms.getNextMarker(m); } }
    for (var i = 0; i < apagar.length; i++) { try { ms.deleteMarker(apagar[i]); } catch (e1) {} }
    return mp_ok({ tirados: apagar.length });
  } catch (e) { return mp_erro(e); }
}

// listaJson = [{t, dur, nome, coment, cor}]  cor: 0 verde, 1 vermelho, 2 roxo, 3 laranja, 4 amarelo, 5 branco, 6 azul, 7 ciano
function mp_marcarRevisor(listaJson) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var tirados = eval("(" + mp_limparRevisor() + ")").tirados || 0;
    var l = eval("(" + listaJson + ")"), feitos = 0, erros = [];
    for (var i = 0; i < l.length; i++) {
      try {
        var m = s.markers.createMarker(l[i].t);
        m.name = "Revisor · " + l[i].nome;
        m.comments = l[i].coment || "";
        if (l[i].dur > 0) { try { m.end = l[i].t + l[i].dur; } catch (e1) {} }
        try { m.setColorByIndex(l[i].cor, 0); } catch (e2) { try { m.setColorByIndex(l[i].cor); } catch (e3) {} }
        feitos++;
      } catch (e4) { erros.push(l[i].t.toFixed(2) + " s: " + e4); }
    }
    return mp_ok({ feitos: feitos, tirados: tirados, erros: erros });
  } catch (e) { return mp_erro(e); }
}

// Punch-in pontual (Revisor): no clipe visível em t, a escala do Transformar pula pra base*m em t e volta à base em "ate".
// Não apaga chaves que já existem (transições, outros zooms). pontosJson = [{t, ate, m}]
function mp_zoomPontos(pontosJson) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    app.enableQE();
    var pts = eval("(" + pontosJson + ")"), feitos = 0, erros = [];
    var fps = 30; try { fps = 1 / s.getSettings().videoFrameRate.seconds; } catch (e0) {}
    var q = 1 / fps;
    for (var i = 0; i < pts.length; i++) {
      var P = pts[i];
      try {
        var r = mp_trVisivel(s, P.t + 0.02); if (!r) { erros.push(P.t.toFixed(2) + " s: nada visível"); continue; }
        var cl = mp_trClipe(r);
        var p = mp_transfDe(cl, qe.project.getActiveSequence().getVideoTrackAt(r.tr), true, r.tr, r.idx);
        cl = mp_trClipe(r);
        var loc = function (t) { return cl.inPoint.seconds + (t - cl.start.seconds); };
        var a = Math.max(cl.start.seconds + q, P.t), b = Math.min(cl.end.seconds - q, P.ate);
        if (b - a < 0.3) { erros.push(P.t.toFixed(2) + " s: trecho curto demais no clipe"); continue; }
        var base = 100;
        try { base = p.isTimeVarying() ? p.getValueAtTime(mp_t(loc(a - q))) : p.getValue(); } catch (e1) {}
        if (!p.isTimeVarying()) p.setTimeVarying(true);
        mp_chave(p, loc(a - q), base); mp_chave(p, loc(a), base * P.m);
        if (P.ate < cl.end.seconds - q) { mp_chave(p, loc(b - q), base * P.m); mp_chave(p, loc(b), base); }
        else mp_chave(p, loc(b), base * P.m);   // vai até o fim do clipe: segura o zoom (sem piscar 1 quadro na base)
        feitos++;
      } catch (e2) { erros.push(P.t.toFixed(2) + " s: " + e2); }
    }
    return mp_ok({ feitos: feitos, erros: erros });
  } catch (e) { return mp_erro(e); }
}

// Cópia de segurança da sequência ativa antes do Revisor aplicar (a ativa continua sendo a original)
function mp_copiaSeguranca() {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var antes = {}; for (var i = 0; i < app.project.sequences.numSequences; i++) antes[app.project.sequences[i].sequenceID] = 1;
    s.clone();
    var nova = null;
    for (var j = 0; j < app.project.sequences.numSequences; j++) { var q = app.project.sequences[j]; if (!antes[q.sequenceID]) nova = q; }
    if (!nova) return mp_erro("O Premiere não criou a cópia da sequência.");
    var d = new Date(), hh = ("0" + d.getHours()).slice(-2) + "h" + ("0" + d.getMinutes()).slice(-2);
    try { nova.name = s.name + " (antes do Revisor " + hh + ")"; } catch (e1) {}
    try { app.project.openSequence(s.sequenceID); } catch (e2) {}
    return mp_ok({ nome: nova.name });
  } catch (e) { return mp_erro(e); }
}

// abre na timeline uma sequência do projeto pelo nome (a cópia "antes do Revisor")
function mp_abrirSeqNome(nome) {
  try {
    var q = mp_seqPorNome(nome); if (!q) return mp_erro("Não achei a sequência \"" + nome + "\" no projeto.");
    app.project.openSequence(q.sequenceID); return mp_ok({ nome: q.name });
  } catch (e) { return mp_erro(e); }
}

// ---------- 🪄 etapas do Montar: ponto de volta ----------
var MP_BIN_ETAPAS = "Montar (cópias das etapas)";
// "X (cortada)" + "cópia antes do b-roll" → "X (cortada) (cópia antes do b-roll)", com número se já existir
function mp_nomeLivre(base, rotulo) {
  var n = base + " (" + rotulo + ")", k = 2; while (mp_seqPorNome(n)) { n = base + " (" + rotulo + " " + k + ")"; k++; } return n;
}
function mp_abrirSeq(id, nome) {
  try {
    var s = mp_seqPorId(id) || mp_seqPorNome(nome); if (!s) return mp_erro("Não achei a sequência \"" + nome + "\" neste projeto.");
    app.project.openSequence(s.sequenceID); app.project.activeSequence = s;
    return mp_ok({ nome: s.name, id: s.sequenceID });
  } catch (e) { return mp_erro(e); }
}
// cópia da sequência aberta; a aberta continua sendo a mesma
function mp_pontoEtapa(rotulo) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var antes = {}, nova = null, i; for (i = 0; i < app.project.sequences.numSequences; i++) antes[app.project.sequences[i].sequenceID] = 1;
    s.clone();
    for (i = 0; i < app.project.sequences.numSequences; i++) if (!antes[app.project.sequences[i].sequenceID]) nova = app.project.sequences[i];
    if (!nova) return mp_erro("O Premiere não criou a cópia da sequência.");
    nova.name = mp_nomeLivre(s.name, rotulo);
    try { nova.projectItem.moveBin(mp_bin(MP_BIN_ETAPAS)); } catch (e1) {}
    try { nova.close(); } catch (e2) {}   // a cópia fica só no bin, sem abrir aba na timeline
    app.project.openSequence(s.sequenceID); app.project.activeSequence = s;
    return mp_ok({ nome: nova.name, id: nova.sequenceID });
  } catch (e) { return mp_erro(e); }
}
function mp_binDe(item, bin) {
  for (var i = 0; i < bin.children.numItems; i++) {
    var f = bin.children[i]; if (f.nodeId === item.nodeId) return bin;
    if (f.type === ProjectItemType.BIN) { var r = mp_binDe(item, f); if (r) return r; }
  }
  return null;
}
// troca: a cópia guardada assume o nome e o lugar da atual; a atual vira "descartada" (nada é apagado)
function mp_voltarEtapa(idAtual, idCopia, rotulo) {
  try {
    var a = mp_seqPorId(idAtual), c = mp_seqPorId(idCopia);
    if (!a) return mp_erro("Não achei a sequência da montagem.");
    if (!c) return mp_erro("A cópia guardada não está mais no projeto. Sem ela não dá pra refazer esta etapa.");
    var nome = a.name, lugar = null; try { lugar = mp_binDe(a.projectItem, app.project.rootItem); } catch (e1) {}
    a.name = mp_nomeLivre(nome, rotulo); c.name = nome;
    try { c.projectItem.moveBin(lugar || app.project.rootItem); a.projectItem.moveBin(mp_bin(MP_BIN_ETAPAS)); } catch (e2) {}
    app.project.openSequence(c.sequenceID); try { a.close(); } catch (e3) {}
    app.project.openSequence(c.sequenceID); app.project.activeSequence = c;
    return mp_ok({ nome: c.name, id: c.sequenceID, descartada: a.name, idDescartada: a.sequenceID });
  } catch (e) { return mp_erro(e); }
}
// apaga só as cópias da lista, e só as que ainda têm nome de cópia
function mp_apagarCopias(idsJson, manter) {
  try {
    var ids = eval("(" + idsJson + ")"), n = 0;
    for (var i = 0; i < ids.length; i++) {
      var s = mp_seqPorId(ids[i]); if (!s || s.sequenceID === manter || !/\(cópia (antes|descartada) d/.test(s.name)) continue;
      if (app.project.deleteSequence(s)) n++;
    }
    return mp_ok({ apagadas: n });
  } catch (e) { return mp_erro(e); }
}

// ---------- 🎥 câmera no rosto ----------
// clipes alvo: os selecionados (vídeo, sem legenda/selo); sem seleção, os da V1
function mp_clipesCamera(soV1) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var st = s.getSettings(), fps = 30; try { fps = 1 / st.videoFrameRate.seconds; } catch (e0) {}
    var out = [], sel = false, info = function (cl, v) {
      var vel = 1; try { vel = cl.getSpeed(); } catch (e1) {}
      var m = ""; try { m = cl.projectItem ? cl.projectItem.getMediaPath() : ""; } catch (e2) {}
      // Movimento do clipe (a câmera trabalha em cima dele, no Transformar)
      var mov = null;
      for (var c = 0; c < cl.components.numItems; c++) if (cl.components[c].matchName === "AE.ADBE Motion") {
        var P = cl.components[c].properties[0], E = cl.components[c].properties[1];
        try { mov = { s: E.isTimeVarying() ? null : E.getValue(), x: P.isTimeVarying() ? null : P.getValue()[0], y: P.isTimeVarying() ? null : P.getValue()[1], chaves: P.isTimeVarying() || E.isTimeVarying() }; } catch (e3) {}
      }
      return { tr: v, ini: cl.start.seconds, fim: cl.end.seconds, entrada: cl.inPoint.seconds, vel: vel || 1, midia: m, nome: cl.name, mov: mov };
    };
    for (var v = 0; v < s.videoTracks.numTracks; v++) {
      var tr = s.videoTracks[v];
      if (!soV1) for (var i = 0; i < tr.clips.numItems; i++) { var cl = tr.clips[i]; if (cl.isSelected() && !mp_trEhExtra(cl)) { out.push(info(cl, v)); sel = true; } }
    }
    if (!sel && s.videoTracks.numTracks) { var t0 = s.videoTracks[0]; for (var k = 0; k < t0.clips.numItems; k++) if (!mp_trEhExtra(t0.clips[k])) out.push(info(t0.clips[k], 0)); }
    return mp_ok({ clipes: out, selecao: sel, largura: st.videoFrameWidth, altura: st.videoFrameHeight, fps: fps });
  } catch (e) { return mp_erro(e); }
}
// Transformar da câmera: o que já tem Posição animada (câmera anterior) ou um sem nenhuma animação; senão põe um novo.
// (o punch-in do Revisor usa outro Transformar: ver mp_transfDe)
function mp_transfCamera(cl, tr, idx, criar) {
  var achou = null, livre = null;
  for (var c = 0; c < cl.components.numItems; c++) if (mp_ehTransf(cl.components[c])) {
    var pr = cl.components[c].properties;
    if (pr[1].isTimeVarying()) { achou = cl.components[c]; break; }
    if (!livre && !pr[1].isTimeVarying() && !pr[3].isTimeVarying()) livre = cl.components[c];
  }
  if (achou || livre || !criar) return achou || livre;
  var fx = null, nomes = ["Transformar", "Transform"];
  for (var n = 0; n < nomes.length && !fx; n++) { try { fx = qe.project.getVideoEffectByName(nomes[n]); } catch (e) {} }
  if (!fx) throw "não achei o efeito Transformar no Premiere";
  var q = mp_qeClipe(qe.project.getActiveSequence().getVideoTrackAt(tr), cl); if (!q) throw "não achei o clipe pra pôr o efeito";
  q.addVideoEffect(fx);
  cl = mp_clipeFresco(tr, idx);
  for (var d = cl.components.numItems - 1; d >= 0; d--) if (mp_ehTransf(cl.components[d])) return cl.components[d];
  throw "o Transformar entrou, mas não consegui ler ele";
}
// listaJson = [{tr, ini, chaves:[{t, x, y, s}], movEscala?}] (t = tempo da mídia; x,y = Posição do Transformar; s = Escala %)
// ou {tr, ini, tirar:true}. movEscala: põe o Movimento parado nessa escala (quando ele estava animado ou não cobria a tela).
function mp_cameraRosto(listaJson) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    app.enableQE();
    var l = eval("(" + listaJson + ")"), feitos = 0, nch = 0, erros = [];
    for (var i = 0; i < l.length; i++) {
      var L = l[i], tr = s.videoTracks[L.tr], cl = null, idx = -1;
      for (var k = 0; k < tr.clips.numItems; k++) if (Math.abs(tr.clips[k].start.seconds - L.ini) < 0.02) { cl = tr.clips[k]; idx = k; break; }
      if (!cl) { erros.push(L.ini.toFixed(2) + " s: clipe não encontrado"); continue; }
      try {
        if (L.movEscala) {
          for (var c = 0; c < cl.components.numItems; c++) if (cl.components[c].matchName === "AE.ADBE Motion") {
            var mp = cl.components[c].properties[0], me = cl.components[c].properties[1];
            if (mp.isTimeVarying()) mp.setTimeVarying(false); if (me.isTimeVarying()) me.setTimeVarying(false);
            mp.setValue([0.5, 0.5], 1); me.setValue(L.movEscala, 1);
          }
        }
        var tf = mp_transfCamera(cl, L.tr, idx, !L.tirar);
        if (!tf) { if (L.tirar) feitos++; continue; }
        var pos = tf.properties[1], esc = tf.properties[3];
        try { if (!tf.properties[2].getValue()) tf.properties[2].setValue(true, 1); } catch (e3) {}
        if (pos.isTimeVarying()) pos.setTimeVarying(false);
        if (esc.isTimeVarying()) esc.setTimeVarying(false);
        if (L.tirar) { pos.setValue([0.5, 0.5], 1); esc.setValue(100, 1); feitos++; continue; }
        var ch = L.chaves;
        pos.setValue([ch[0].x, ch[0].y], 1); esc.setValue(ch[0].s, 1);
        pos.setTimeVarying(true); esc.setTimeVarying(true);
        for (var j = 0; j < ch.length; j++) {
          var t = mp_t(ch[j].t), ult = j === ch.length - 1 ? 1 : 0;
          pos.addKey(t); pos.setValueAtKey(t, [ch[j].x, ch[j].y], ult);
          esc.addKey(t); esc.setValueAtKey(t, ch[j].s, ult);
          nch++;
        }
        feitos++;
      } catch (e2) { erros.push(L.ini.toFixed(2) + " s: " + e2); }
    }
    return mp_ok({ feitos: feitos, chaves: nch, erros: erros });
  } catch (e) { return mp_erro(e); }
}

// Tira clipes de vídeo (sem puxar o resto). listaJson = [{tr, ini}]
function mp_tirarClipes(listaJson) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var l = eval("(" + listaJson + ")"), feitos = 0, erros = [];
    for (var i = 0; i < l.length; i++) {
      var tr = s.videoTracks[l[i].tr], achou = false;
      for (var k = 0; k < tr.clips.numItems; k++) if (Math.abs(tr.clips[k].start.seconds - l[i].ini) < 0.02) { tr.clips[k].remove(false, false); feitos++; achou = true; break; }
      if (!achou) erros.push(l[i].ini.toFixed(2) + " s: clipe não encontrado na V" + (l[i].tr + 1));
    }
    return mp_ok({ feitos: feitos, erros: erros });
  } catch (e) { return mp_erro(e); }
}
// Escala do Movimento (pra o b-roll preencher o quadro). Não mexe se a escala já tiver quadros-chave.
function mp_poeEscala(cl, escala) {
  for (var c = 0; c < cl.components.numItems; c++) if (cl.components[c].matchName === "AE.ADBE Motion") {
    var p = cl.components[c].properties[1];
    if (p.isTimeVarying()) return false;
    p.setValue(escala, 1); return true;
  }
  return false;
}
// listaJson = [{tr, ini, escala}] (ini = início do clipe na sequência)
function mp_escalaClipes(listaJson) {
  try {
    var s = mp_seq(); if (!s) return mp_erro("Nenhuma sequência aberta.");
    var l = eval("(" + listaJson + ")"), feitos = 0, erros = [];
    for (var i = 0; i < l.length; i++) {
      var tr = s.videoTracks[l[i].tr], achou = false;
      for (var k = 0; k < tr.clips.numItems; k++) if (Math.abs(tr.clips[k].start.seconds - l[i].ini) < 0.02) {
        achou = true; if (mp_poeEscala(tr.clips[k], l[i].escala)) feitos++; else erros.push(l[i].ini.toFixed(2) + " s: a escala tem quadros-chave, não mexi");
        break;
      }
      if (!achou) erros.push(l[i].ini.toFixed(2) + " s: clipe não encontrado na V" + (l[i].tr + 1));
    }
    return mp_ok({ feitos: feitos, erros: erros });
  } catch (e) { return mp_erro(e); }
}
