// nucleo/etapas.js — ordem das etapas do 🪄 Montar e as contas de ir, voltar e retomar (sem mexer no Premiere)
const ETAPAS = [
  { k: "corte", nome: "Corte", de: "do corte" },
  { k: "avatar", nome: "Avatar", de: "do avatar" },
  { k: "som", nome: "Música e sons", de: "da música", pronto: "no lugar" },
  { k: "broll", nome: "B-roll", de: "do b-roll" },
  { k: "legenda", nome: "Legenda", de: "da legenda", pronto: "pronta" },
  { k: "acabamento", nome: "Acabamento", de: "do acabamento" },
];
const etapaInfo = (k) => ETAPAS.find((e) => e.k === k) || { k, nome: k, de: "de " + k };
// liga = { corte, avatar, som, broll, legenda, acabamento }: só as ligadas entram, sempre nesta ordem
const ordemEtapas = (liga) => ETAPAS.map((e) => e.k).filter((k) => liga[k]);
// próxima etapa depois de `atual` ("" = primeira); "fim" quando acabou
function proximaEtapa(ordem, atual) { const i = atual ? ordem.indexOf(atual) : -1; return ordem[i + 1] || "fim"; }
// estado da montagem voltando para antes de `alvo`: esquece o que veio dali pra frente
function estadoVoltando(st, alvo) {
  const i = st.ordem.indexOf(alvo); if (i < 0) throw new Error("Essa etapa não faz parte desta montagem.");
  const snap = st.snap[alvo] || {}, n = JSON.parse(JSON.stringify(st));
  for (const k of st.ordem.slice(i)) { delete n.estado[k]; if (k !== alvo) delete n.snap[k]; }
  Object.assign(n, { atual: alvo, fase: "voltando", erros: [], avatar: !!snap.avatar, som: !!snap.som, selosPostos: !!snap.selosPostos });
  if (alvo === "corte" || alvo === "avatar") n.auto = null;   // as frases e o espaço do avatar mudam: a escolha de b-roll é refeita
  return n;
}
// dá pra voltar até ela? (já passou por ali e tem de onde recomeçar)
const podeVoltar = (st, k) => !!(st.estado[k] && st.estado[k] !== "pulou" && st.snap[k]);
module.exports = { ETAPAS, etapaInfo, ordemEtapas, proximaEtapa, estadoVoltando, podeVoltar };
