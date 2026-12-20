// partes/revisor-ponte.js — conversa com o painel "Feital Revisor" (revisor.html), a janela separada que fica do lado da timeline.
// Quem lê a timeline e aplica continua sendo este painel: uma IA, uma configuração e uma tarefa por vez. A janela só mostra e pede.
const ID_REVISOR = "br.feital.meupainel.revisor", EV_PEDE = "feital.revisor.pede", EV_ESTADO = "feital.revisor.estado";
let revVisto = 0, revUltimo = null, revMandado = "", revErro = "";
const janelaRevisor = () => Date.now() - revVisto < 12000;   // a janela dá sinal de vida a cada 3 s enquanto está à vista
// cortes piscando, buracos de quadros e falta de legenda: o painel avisa, mas quem arruma é a pessoa
const soAviso = (x) => !!x.aviso || x.tipo === "piscando" || x.tipo === "legenda" || (x.tipo === "buraco" && !x.tela);
const GRUPO_SUG = { texto: "Imagem", enquadre: "Imagem", buraco: "Imagem", virada: "Avatar", piscando: "Corte", ritmo: "Corte", transicao: "Transições", som: "Som", selo: "Selos", legenda: "Legenda" };
function estadoRevisor() {
  const opc = {}; for (const k of RV_CAMPOS) opc[k] = $(k).type === "checkbox" ? $(k).checked : $(k).value;
  const ult = logEl.lastChild;
  return { ocupado, tarefa: ocupado ? tarefaAtual : "", passo: ocupado && ult ? String(ult.textContent).trim().slice(0, 160) : "", erro: revErro, opc, ultimo: revUltimo,
    rev: rev && { seq: rev.mapa.nome, quando: rev.quando, comFala: rev.palavras.length > 0, planos: rev.resumo.planos, media: rev.resumo.media || 0,
      sug: rev.sug.map((x) => ({ k: chaveSug(x), grupo: x.tipo === "buraco" && !x.tela ? "Corte" : GRUPO_SUG[x.tipo] || "Outros", t: x.t, titulo: x.titulo, detalhe: x.detalhe, marcado: !!x.marcado, mao: soAviso(x), ...(x.tipo === "ritmo" && { seg: x.seg }) })) } };
}
function contaProRevisor(sempre) {
  if (!janelaRevisor()) return;
  const data = JSON.stringify(estadoRevisor()); if (!sempre && data === revMandado) return; revMandado = data;
  try { window.__adobe_cep__.dispatchEvent({ type: EV_ESTADO, scope: "APPLICATION", appId: "PPRO", extensionId: "br.feital.meupainel.painel", data }); } catch (e) {}
}
// tarefa pedida pela janela: o erro também aparece lá
const tarefaRev = (nome, fn) => { revErro = ""; return tarefa(nome, async () => { try { await fn(); } catch (e) { revErro = String(e.message || e); throw e; } }); };
async function aplicaPedido(ks) {
  if (!rev) throw new Error("Confira a timeline primeiro.");
  const quer = new Set(ks); if (rev.sug.filter((x) => quer.has(chaveSug(x))).length < quer.size) throw new Error("A lista mudou enquanto você clicava. Olhe de novo e aplique.");
  for (const x of rev.sug) x.marcado = quer.has(chaveSug(x));
  const r = await fazRevAplicar(), cont = {}; for (const x of r.feitos) { const g = GRUPO_SUG[x.tipo] || "Outros"; cont[g] = (cont[g] || 0) + 1; }
  revUltimo = { n: r.feitos.length, pedidos: quer.size, quando: Date.now(), cont, copia: r.copia, seq: rev.mapa.nome };
}
const PEDIDOS_REV = {
  oi() { try { if (localStorage.getItem("meupainel_revjanela") == null) { localStorage.setItem("meupainel_revjanela", "1"); poeOpcao("rv_auto", true); } } catch (e) {} },   // na primeira vez já vem conferindo sozinho
  tchau() { revVisto = 0; },
  conferir() { tarefaRev("Conferir a timeline (Revisor)", () => fazRevisar()); },
  marcar({ ks, on }) { const s = new Set(ks); if (rev) { for (const x of rev.sug) if (s.has(chaveSug(x))) x.marcado = !!on; desenhaRev(); } },
  aplicar({ ks }) { tarefaRev("Aplicar sugestões do Revisor", () => aplicaPedido(ks)); },
  marcadores() { $("bRevMarcar").click(); },
  limparMarcadores() { $("bRevLimpar").click(); },
  copia({ nome }) { tarefaRev("Abrir a cópia de antes", () => jsxJson("mp_abrirSeqNome(" + str(nome) + ")")); },
  opcao({ id, valor }) { poeOpcao(id, valor); },
  aba({ nome }) { const b = document.querySelector('[data-aba="' + String(nome).replace(/\W/g, "") + '"]'); if (b) b.click(); },
};
function poeOpcao(id, valor) {
  if (!RV_CAMPOS.includes(id)) return;
  if ($(id).type === "checkbox") $(id).checked = !!valor; else $(id).value = String(valor);
  $(id).dispatchEvent(new Event("change"));
  if (!/rv_auto|rv_copia/.test(id)) revAss = "";   // mudou o que procurar: confere de novo na próxima volta
}
function recebePedido(ev) {
  let p = ev && ev.data; try { if (typeof p === "string") p = JSON.parse(p); } catch (e) { return; }
  if (!p || !Object.prototype.hasOwnProperty.call(PEDIDOS_REV, p.cmd)) return;
  revVisto = Date.now(); PEDIDOS_REV[p.cmd](p); contaProRevisor(p.cmd === "oi");
}
window.__adobe_cep__.addEventListener(EV_PEDE, recebePedido);
setInterval(() => contaProRevisor(), 600);
$("bRevJanela").addEventListener("click", () => { try { window.__adobe_cep__.requestOpenExtension(ID_REVISOR, ""); } catch (e) { log("Não consegui abrir. Vá em Janela → Extensões → Feital Revisor.", "aviso"); } });
