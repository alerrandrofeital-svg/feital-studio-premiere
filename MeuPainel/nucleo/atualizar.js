// nucleo/atualizar.js — "Verificar atualização": pergunta ao GitHub qual é a versão mais nova e baixa o instalador.
// Pedido público (sem conta, chave ou dado de quem usa): só a página de releases do repositório.
const https = require("https"), fs = require("fs");
const REPO = "alerrandrofeital-svg/feital-studio-premiere";
const AGENTE = "FeitalStudio-painel";

// "1.4.10" > "1.4.9"; aceita "v1.4.1"
function versaoMaior(a, b) {
  const p = (v) => String(v || "").replace(/^v/i, "").split(".").map((x) => parseInt(x, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}
// da release do GitHub: versão, notas e o instalador do painel (não o pacote de IA)
const EXE_PAINEL = /^Setup[ .]Feital[ .]Studio[ .][\d.]+\.exe$/i;
const EXE_IA = /^Setup[ .]Feital[ .]Studio[ .]IA[ .][\d.]+\.exe$/i;
function leRelease(r, padrao = EXE_PAINEL) {
  const exe = (r.assets || []).find((a) => padrao.test(a.name));
  return { versao: String(r.tag_name || "").replace(/^v/i, ""), titulo: r.name || "", notas: r.body || "", pagina: r.html_url || "",
    exe: exe ? { nome: exe.name, url: exe.browser_download_url, tamanho: exe.size } : null };
}
// GET com redirecionamento (o arquivo da release mora em outro endereço)
function pede(url, { json = false, destino = null, progresso = null, voltas = 5 } = {}) {
  return new Promise((ok, falha) => {
    const req = https.get(url, { headers: { "User-Agent": AGENTE, Accept: json ? "application/vnd.github+json" : "application/octet-stream" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume(); if (!voltas) return falha(new Error("redirecionou demais"));
        return pede(new URL(res.headers.location, url).href, { json, destino, progresso, voltas: voltas - 1 }).then(ok, falha);
      }
      if (res.statusCode !== 200) { res.resume(); return falha(new Error("o site respondeu " + res.statusCode)); }
      if (destino) {
        const total = parseInt(res.headers["content-length"], 10) || 0, tmp = destino + ".baixando"; let feito = 0;
        const out = fs.createWriteStream(tmp);
        res.on("data", (c) => { feito += c.length; if (progresso) progresso(feito, total); });
        res.pipe(out);
        out.on("finish", () => out.close(() => { try { if (total && fs.statSync(tmp).size !== total) throw new Error("o download veio incompleto"); fs.renameSync(tmp, destino); ok(destino); } catch (e) { falha(e); } }));
        out.on("error", falha); res.on("error", falha);
        return;
      }
      let txt = ""; res.setEncoding("utf8"); res.on("data", (c) => (txt += c));
      res.on("end", () => { try { ok(json ? JSON.parse(txt) : txt); } catch (e) { falha(e); } });
    });
    req.setTimeout(30000, () => req.destroy(new Error("sem resposta do site (internet?)")));
    req.on("error", falha);
  });
}
// sem nada = o painel; com repo e padrão do nome = outro app (Feital Voz)
const ultimaVersao = async (repo = REPO, padrao = EXE_PAINEL) => leRelease(await pede("https://api.github.com/repos/" + repo + "/releases/latest", { json: true }), padrao);
const baixarInstalador = (exe, destino, progresso) => pede(exe.url, { destino, progresso });

module.exports = { versaoMaior, leRelease, ultimaVersao, baixarInstalador, REPO, EXE_IA };
