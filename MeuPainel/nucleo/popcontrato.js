// O que o painel precisa do Feital Pop. O Pop responde /api/contrato (versão, assinatura e campos de cada preset);
// aqui confere se tudo o que a ferramenta Animações manda ainda existe lá. Campo que sumiu = o Pop ignoraria em silêncio.
const API_POP = 1;
// preset → campo → opções que o painel usa (null = qualquer valor). "itens" = campos de cada item da lista.
const PRECISA_POP = {
  cartoes: { titulo: null, ligacao: ["nada"], duracao: null, posY: null, formato: ["3:4", "9:16", "16:9", "1:1"], itens: ["cartoes", { texto: null, icone: null, cor: null, entra: null }] },
  "cta-seta": { texto: null, destaque: null, entra: null, entraSeta: null, duracao: null, formato: null },
  "numero-conta": { cima: null, baixo: null, casas: null, entra: null, para: null, duracao: null, antes: null, depois: null, de: null, ate: null, fundo: ["caixa"], corCaixa: null, corTexto: null, corNumero: null, escuro: null, formato: null },
  "lista-marcando": { titulo: null, duracao: null, formato: null, itens: ["itens", { texto: null, marca: ["certo", "numero"], entra: null }] },
};
function conferirContratoPop(c, { icones = [] } = {}) {
  const erros = [], avisos = [];
  if (!c || c.app !== "feital-pop") return { ok: false, erros: ["Não é o Feital Pop respondendo na porta 3950."], avisos };
  if (c.api !== API_POP) erros.push("O Feital Pop fala a versão " + c.api + " da conversa e o painel espera a " + API_POP + ". Atualize os dois juntos.");
  const M = c.modelos || {};
  for (const [id, req] of Object.entries(PRECISA_POP)) {
    const m = M[id]; if (!m) { erros.push("O preset \"" + id + "\" sumiu do Feital Pop."); continue; }
    for (const [campo, opc] of Object.entries(req)) {
      if (campo === "itens") {
        const [lista, sub] = opc, l = m[lista];
        if (!l || !l.itens) { erros.push(id + ": a lista \"" + lista + "\" sumiu."); continue; }
        for (const [s, so] of Object.entries(sub)) {
          if (!l.itens[s]) erros.push(id + ": cada item da lista não tem mais \"" + s + "\".");
          else if (so && l.itens[s].opcoes) for (const v of so) if (!l.itens[s].opcoes.includes(v)) erros.push(id + ": \"" + s + "\" não aceita mais \"" + v + "\".");
        }
        continue;
      }
      if (!m[campo]) { erros.push(id + ": o campo \"" + campo + "\" sumiu (o Pop ignoraria esse valor)."); continue; }
      if (opc && m[campo].opcoes) for (const v of opc) if (!m[campo].opcoes.includes(v)) (campo === "formato" ? avisos : erros).push(id + ": \"" + campo + "\" não aceita mais \"" + v + "\".");
    }
  }
  const faltam = icones.filter((k) => !(c.icones || []).includes(k));
  if (faltam.length) avisos.push("Ícones que este Feital Pop não tem (as palavras desses temas ficam sem cartão): " + faltam.join(", ") + ".");
  return { ok: !erros.length, erros, avisos };
}
module.exports = { conferirContratoPop, PRECISA_POP, API_POP };
