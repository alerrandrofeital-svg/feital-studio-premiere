// nucleo/material.js — 📁 material deste bloco: casa os arquivos de uma pasta com as frases da narração
// Três sinais, calibrados com a VSL Neurocere (23 arquivos do Flow, 246 frases): a imagem (SigLIP), o Qwen dizendo em que frases
// o arquivo entra (copiando a frase) e o Qwen dizendo que arquivo serve pra frase. Um só erra muito; quando dois concordam, quase sempre está certo.
const fs = require("fs"), path = require("path");
const { normalizar } = require("./base.js");
const { ollamaGerar, ollamaChat } = require("./broll.js");
const CORTE_AUTO = 7, CORTE_TALVEZ = 4.5, CORTE_GARANTE = 1, CORTE_AVATAR = 7;   // por cima do avatar: só material que combina muito   // a partir daqui entra sozinho / aparece como sugestão
const CORTE_REPETE = 10, LONGE = 15;             // pra repetir no mesmo vídeo: nota bem alta e pelo menos 15 s da outra vez
const URL_IA = "http://127.0.0.1:11434";

// "F27 arroz queimando_202608162101.mp4" → "arroz queimando": só o que ajuda a entender a cena
function nomeLimpo(arq) {
  const n = path.basename(String(arq).replace(/\\/g, "/")).replace(/\.[^.]+$/, "").replace(/[_\-.]+/g, " ")
    .replace(/\b\d{6,}\b/g, " ").replace(/\b(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{5,}\b/gi, " ").replace(/^\s*[a-z]{1,2}\d{1,3}\b/i, " ")
    .replace(/\b(video|img|image|imagem|veo|flow|final|copia|copy|cena|clip|take|uhd|hd|\d+fps|\d{3,4}x?\d*|\(\d+\))\b/gi, " ").replace(/\(\s*\d*\s*\)/g, " ").replace(/\s+/g, " ").trim();
  return /[a-zà-ú]{3}/i.test(n) ? n : "";
}
const chaveMat = (i) => ["v2", String(i.caminho).toLowerCase(), i.tamanho, i.mtime].join("|");   // v2 = descrição com o nome do arquivo de pista
// descrição de cada arquivo pelo modelo de visão local (guardada: só o arquivo novo é descrito)
async function descreveMaterial(itens, { cache, url = URL_IA, modelo = "qwen3-vl:8b", chat = ollamaChat } = {}, aviso) {
  let g = {}; try { g = JSON.parse(fs.readFileSync(cache, "utf8")); } catch (e) {}
  const faltam = itens.filter((i) => !g[chaveMat(i)]); let feitos = 0;
  for (const i of faltam) {
    const m = i.miniaturas || [], fotos = (m.length > 3 ? [m[0], m[Math.floor(m.length / 2)], m[m.length - 1]] : m).map((x) => fs.readFileSync(x).toString("base64"));
    // o nome do arquivo de pista: sem ele, "próstata inchada" virava "intestino" e "chá de cravo" virava "ovos cozidos"
    const nm = nomeLimpo(i.caminho);
    const p = "Descreva em português, em UMA frase curta (até 20 palavras), o que se vê: quem, fazendo o quê, com qual objeto, onde e com que emoção." + (fotos.length > 1 ? " São " + fotos.length + " momentos do mesmo vídeo, em ordem." : "") +
      (nm ? " O arquivo se chama \"" + nm + "\": use o nome pra reconhecer o órgão, o ingrediente ou a receita (ex.: próstata, e não rim), mas descreva só o que aparece." : "");
    // a resposta já começa escrita: sem isso o modelo gasta tudo "pensando" e devolve vazio
    const t = await chat(url, { model: modelo, stream: false, keep_alive: "1m", options: { temperature: 0, num_predict: 90 }, messages: [{ role: "user", content: p, images: fotos }, { role: "assistant", content: "<think>\n\n</think>\n\nA cena mostra" }] });
    const d = String(t).replace(/\s+/g, " ").trim(); if (d) g[chaveMat(i)] = d;
    feitos++; aviso && aviso(feitos, faltam.length);
  }
  if (feitos && cache) { const ks = Object.keys(g); for (const k of ks.slice(0, Math.max(0, ks.length - 3000))) delete g[k]; fs.mkdirSync(path.dirname(cache), { recursive: true }); fs.writeFileSync(cache, JSON.stringify(g)); }
  return itens.map((i) => g[chaveMat(i)] || "");
}
// 🦴 parte do corpo: b-roll de joelho num roteiro de próstata (e vice-versa) não entra, a não ser que a frase cite essa parte
const PARTES_CORPO = [
  ["prostata", /prostat|bexiga|urin|xixi|regiao intima|prostate|bladder|urinat/],
  ["joelho", /joelh|articula|cartilag|menisco|knee|joint/],
  ["coluna", /coluna|lombar|vertebr|hernia de disco|ciatic|spine|back pain/],
  ["rim", /\brins?\b|renal|kidney/],
  ["figado", /figado|hepat|liver/],
  ["intestino", /intestin|prisao de ventre|digest|\bgut\b|bowel|colon/],
  ["cerebro", /cerebr|memoria|neuron|demencia|alzheimer|brain/],
  ["coracao", /coraca|cardiac|infarto|heart/],
  ["pulmao", /pulmao|pulmoes|respira|lung/],
  ["pele", /\bpele\b|ruga|acne|skin|wrinkle/],
];
const partesDe = (t) => { const s = normalizar(String(t || "")).replace(/[_\-.]+/g, " "); return new Set(PARTES_CORPO.filter(([, re]) => re.test(s)).map(([p]) => p)); };
// o tema do roteiro: as partes do corpo citadas em pelo menos 2 frases (ou a única citada)
function temaCorpo(frases) {
  const n = new Map(); for (const f of frases || []) for (const p of partesDe(f)) n.set(p, (n.get(p) || 0) + 1);
  const fortes = [...n].filter(([, c]) => c >= 2).map(([p]) => p);
  return new Set(fortes.length ? fortes : n.size === 1 ? [...n.keys()] : []);
}
function foraDoTema(itemTexto, frase, tema) {
  const ip = partesDe(itemTexto); if (!ip.size || !tema || !tema.size) return false;
  const fp = partesDe(frase);
  for (const p of ip) if (fp.has(p) || tema.has(p)) return false;
  return true;
}
const pares = (t) => { const p = normalizar(t).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean); return new Set(p.slice(1).map((w, k) => p[k] + " " + w)); };
// qual frase do roteiro o modelo copiou? (-1 = nenhuma parecida o bastante)
function achaFrase(copia, frases) {
  const a = pares(copia); if (!a.size) return -1;
  let best = 0.34, k = -1;
  frases.forEach((f, i) => { const b = pares(f); let n = 0; for (const x of a) if (b.has(x)) n++; if (n / a.size >= best && (k < 0 || n / a.size > best)) { best = n / a.size; k = i; } });
  return k;
}
const ID = (j) => (j >= 26 ? String.fromCharCode(64 + Math.floor(j / 26)) : "") + String.fromCharCode(65 + (j % 26));
// notas do Qwen, nos dois sentidos. Devolve { mat, fra }: [frase][item] de 0 a 10
// pulaFrase(k) = não pergunta "que arquivo serve pra esta frase" (frases do avatar: só o arquivo escolhendo a frase, que é mais barato)
async function notasDoQwen(frases, descs, { url = URL_IA, modelo = "qwen3:8b", gera = ollamaGerar, pulaFrase = () => false } = {}, aviso) {
  const zero = () => frases.map(() => new Array(descs.length).fill(0)), mat = zero(), fra = zero(), total = descs.length + frases.length;
  const pede = async (prompt, n) => JSON.parse(await gera(url, { model: modelo, prompt, think: false, stream: false, format: "json", keep_alive: "5m", options: { temperature: 0, num_ctx: 8192, num_predict: n } }));
  const nota = (v) => Math.max(0, Math.min(10, +v || 0));
  let falhas = 0, feitos = 0;
  const tenta = async (fn) => { try { await fn(); } catch (e) { if (++falhas > 3 && falhas > feitos / 2) throw e; } feitos++; aviso && feitos % 10 === 0 && aviso(feitos, total); };
  for (let j = 0; j < descs.length; j++) await tenta(async () => {
    // roteiro comprido: só as 90 frases em volta não ajudariam (não se sabe onde entra), então vai em fatias
    for (let a = 0; a < frases.length; a += 80) {
      const r = await pede(`Roteiro narrado de um vídeo, um trecho por linha:\n${frases.slice(a, a + 80).map((f) => "- " + f).join("\n")}\n\nEm quais trechos esta imagem entra melhor?\nImagem ${descs[j]}\n\nEscolha até 3 trechos, do melhor para o pior: de preferência onde a fala cita a mesma coisa, ação ou situação; senão, onde a imagem é um exemplo claro do que é dito. Copie o trecho exatamente como está no roteiro. Nota de 0 a 10 (10 = a imagem mostra o que é dito; 6 = exemplo claro; 3 = só o mesmo assunto). Se nenhum serve, lista vazia.\nResponda só JSON: {"trechos":[{"copia":"trecho copiado","nota":número}]}`, 260);
      for (const y of r.trechos || []) { const k = achaFrase(y.copia || "", frases); if (k >= 0) mat[k][j] = Math.max(mat[k][j], nota(y.nota)); }
    }
  });
  const ids = descs.map((_, j) => ID(j)), lista = descs.map((d, j) => ids[j] + ": " + d).join("\n");
  if (descs.length <= 60) for (let k = 0; k < frases.length; k++) if (!pulaFrase(k)) await tenta(async () => {
    const r = await pede(`Material gravado para um vídeo narrado:\n${lista}\n\nContexto da narração: "...${frases[k - 1] || ""} [[${frases[k]}]] ${frases[k + 1] || ""}..."\n\nQual material ilustra melhor SÓ a fala entre [[ ]]? Vale cena literal, exemplo ou metáfora clara. Dê nota de 0 a 10 (10 = mostra exatamente o que é dito; 6 = exemplo claro; 3 = só o mesmo assunto; 0 = nada a ver). Liste até 3, só os de nota 4 ou mais.\nSe nenhum serve, lista vazia (é o mais comum).\nResponda só JSON: {"m":[{"id":"letra do material","nota":número}]}`, 120);
    for (const y of r.m || []) { const j = ids.indexOf(String(y.id || "").trim().toUpperCase()); if (j >= 0 && nota(y.nota) >= 4) fra[k][j] = Math.max(fra[k][j], nota(y.nota)); }
  });
  return { mat, fra: semCoringa(fra) };
}
// o arquivo que o Qwen cita em quase toda frase não diz nada: desconta o quanto ele aparece
function semCoringa(m) {
  const n = m.length; if (n < 6) return m;
  const desc = (m[0] || []).map((_, j) => { const q = m.filter((l) => l[j] > 0).length / n; return q > 0.15 ? Math.max(0, 1 - (q - 0.15) * 3) : 1; });
  return m.map((l) => l.map((v, j) => +(v * desc[j]).toFixed(2)));
}
// o nome do arquivo ("Son taking keys from father") contra a frase ("os filhos tiraram a chave do carro"), pelo vetor de texto multilíngue.
// Vale o quanto a frase se destaca das outras PRA AQUELE arquivo (nome genérico, tipo "Elderly man at table", fica perto de tudo e não ganha nada).
// Calibrado no C116 (49 arquivos feitos pro roteiro): dos casos óbvios, de 6 certos e 24 errados foi pra 16 certos e 3 errados.
function notaDoNome(vn, vf, { peso = 4, z0 = 1.5 } = {}) {
  const S = vf.map((b) => vn.map((a) => (a && b ? a.reduce((s, x, i) => s + x * b[i], 0) : 0))), out = S.map((l) => l.map(() => 0));
  vn.forEach((a, j) => {
    if (!a || S.length < 4) return;
    const c = S.map((l) => l[j]), m = c.reduce((x, y) => x + y, 0) / c.length, sd = Math.sqrt(c.reduce((x, y) => x + (y - m) ** 2, 0) / c.length) || 1;
    S.forEach((l, k) => { out[k][j] = +(peso * Math.max(0, (l[j] - m) / sd - z0)).toFixed(2); });
  });
  return out;
}
const juntaNotas = (img, mat, fra, nome = []) => img.map((l, k) => l.map((v, j) => +(Math.max(-3, Math.min(8, v)) + 0.5 * ((mat[k] || [])[j] || 0) + 0.6 * ((fra[k] || [])[j] || 0) + ((nome[k] || [])[j] || 0)).toFixed(2)));
// cada arquivo entra uma vez só em cada criativo, na frase em que a nota é maior. pode(k, j) = cabe (duração, já usado...)
// grupo(k) = de qual criativo é a frase; outros = o arquivo pode voltar em outro criativo; fixos = o que você já escolheu à mão
// repete = { corte, longe(a, b) }: volta no mesmo criativo só com nota alta e longe da outra vez, e só depois que todos tiveram a sua chance
// garante = nota mínima pra um arquivo que ficou de fora entrar mesmo assim, na frase livre em que combina mais (o material foi feito pra este vídeo)
function casaMaterial(notas, { corte = CORTE_AUTO, pode = () => true, grupo = () => 0, outros = false, repete = null, fixos = [], garante = null } = {}) {
  const c = []; notas.forEach((l, k) => l.forEach((n, j) => { if (n >= corte && pode(k, j)) c.push({ k, j, nota: n }); }));
  c.sort((a, b) => b.nota - a.nota);
  const fk = new Set(), usos = new Map(), out = [], poe = (x) => { fk.add(x.k); usos.set(x.j, [...(usos.get(x.j) || []), x.k]); };
  fixos.forEach(poe);
  for (const denovo of repete ? [false, true] : [false]) for (const x of c) {
    if (fk.has(x.k) || (denovo && x.nota < repete.corte)) continue;
    const u = usos.get(x.j) || [], aqui = u.filter((k) => grupo(k) === grupo(x.k));
    if ((aqui.length < u.length && !outros) || (aqui.length && !(denovo && aqui.every((k) => repete.longe(k, x.k))))) continue;
    poe(x); out.push(x);
  }
  if (garante != null) {
    // quem ficou de fora: cada um na sua melhor frase livre; os mais certos escolhem primeiro
    const resto = []; notas.forEach((l, k) => l.forEach((n, j) => { if (!usos.has(j) && !fk.has(k) && n >= garante && pode(k, j)) resto.push({ k, j, nota: n, garantido: true }); }));
    resto.sort((a, b) => b.nota - a.nota);
    for (const x of resto) if (!usos.has(x.j) && !fk.has(x.k)) { poe(x); out.push(x); }
  }
  return out.sort((a, b) => a.k - b.k);
}
// com "1 a cada N": o material do bloco sempre entra; o b-roll da biblioteca perto dele dá lugar
function marcaFrequencia(n, freq, doBloco, pode = () => true) {
  const on = new Array(n).fill(false); for (const k of doBloco) on[k] = true;
  let ult = -freq;
  for (let k = 0; k < n; k++) {
    if (on[k]) { ult = k; continue; }
    const perto = on.slice(k + 1, k + freq).some(Boolean);
    if (k - ult >= freq && !perto && pode(k)) { on[k] = true; ult = k; }
  }
  return on;
}
module.exports = { PARTES_CORPO, partesDe, temaCorpo, foraDoTema, notaDoNome, CORTE_AVATAR, CORTE_GARANTE, CORTE_REPETE, LONGE, CORTE_AUTO, CORTE_TALVEZ, nomeLimpo, descreveMaterial, achaFrase, notasDoQwen, semCoringa, juntaNotas, casaMaterial, marcaFrequencia };
