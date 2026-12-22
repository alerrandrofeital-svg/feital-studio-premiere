// Feital Studio — parte que roda no Node (sem Premiere). Cada assunto mora em nucleo/<assunto>.js; aqui só junta tudo.
// Dá pra testar fora do Premiere: node --test ../testes/
module.exports = Object.assign({},
  require("./nucleo/base.js"),        // peças comuns: rodar programas, normalizar texto
  require("./nucleo/fala.js"),        // transcrição (whisper), silêncios e sincronia das palavras
  require("./nucleo/sons.js"),        // efeitos sonoros: regras, biblioteca, kit e sons das transições
  require("./nucleo/audio.js"),       // nível da voz e trilha (ganho fixo)
  require("./nucleo/legenda.js"),     // legendas: preparar texto, estilos e render
  require("./nucleo/frases.js"),      // legenda por frase: corrigir e refazer só o pedaço
  require("./nucleo/broll.js"),       // b-roll automático: trechos, buscas (Qwen/palavras), texto na imagem
  require("./nucleo/material.js"),    // material deste bloco: casa uma pasta com as frases
  require("./nucleo/corte.js"),       // corte de silêncio e de takes repetidos
  require("./nucleo/encaixe.js"),     // encaixar avatar: acha cada trecho de voz dentro dos vídeos do HeyGen
  require("./nucleo/avatar.js"),      // trechos do avatar: regras e % aprendido
  require("./nucleo/viradas.js"),     // avatar em vai-e-volta (Dream Face): onde ele volta no tempo
  require("./nucleo/camera.js"),      // punch-in, câmera no rosto e enquadramento
  require("./nucleo/timeline.js"),    // ler a timeline: cores e cenas
  require("./nucleo/transicoes.js"),  // vídeos das transições (flash e luz)
  require("./nucleo/revisor.js"),     // Revisor: sugestões sobre a timeline
  require("./nucleo/medidor.js"),     // Revisor: medidor da meta ⅓ avatar / ⅓ b-roll / ⅓ cartões
  require("./nucleo/selos.js"),       // selos animados
  require("./nucleo/pop.js"),         // acabamento: animações do Feital Pop (ícones e CTA) escolhidas pela fala
  require("./nucleo/roteirovoz.js"),
  require("./nucleo/musica.js"),      // músicas das suas pastas, uma por criativo, sem repetir  // onde estão os textos do Feital Voz (legenda pelo roteiro)
  require("./nucleo/popcontrato.js"), // o que o painel precisa do Feital Pop (confere quando o Pop muda)
  require("./nucleo/etapas.js"),
  require("./nucleo/ollama.js"),      // 🧠 Qwen local: instalado, ligado, modelos e download
  require("./nucleo/whisper-gpu.js"), // ⚡ transcrição na placa de vídeo e modelo do modo Precisa
  require("./nucleo/verificador.js"), // 🩺 painel, Feital Pop e Feital Voz: arquivos, programas e versões
  require("./nucleo/atualizar.js"),   // verificar atualização no GitHub e baixar o instalador      // ordem das etapas do Montar
);
