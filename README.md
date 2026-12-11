# Feital Studio — painel de edição automática para o Adobe Premiere Pro

**Feital Studio** é um painel (extensão CEP) para o **Adobe Premiere Pro 2025 no Windows**. Ele automatiza as partes repetitivas da edição de vídeos curtos falados, como anúncios, reels, shorts e VSLs: corta as pausas, transcreve, cria legendas animadas palavra por palavra, coloca efeitos sonoros pela fala, sugere b-rolls, aplica zoom e transições e exporta várias versões de uma vez.

Tudo roda **no seu computador**. A transcrição é local (whisper.cpp), as legendas são renderizadas localmente (HyperFrames) e nenhum vídeo é enviado para a internet.

> Feito por um editor de vídeo para o próprio fluxo de trabalho e compartilhado como está. A interface é em português (pt-BR).

---

## Instalação rápida

1. Abra a página **[Releases](../../releases)** e baixe o `Setup.Feital.Studio.x.y.z.exe` mais recente.
2. **Feche o Premiere** e rode o instalador. Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**: o instalador não tem assinatura digital.
3. Abra o Premiere e vá em **Janela → Extensões → Feital Studio**.
4. Na aba **⚙️ Ajustes**, clique em **Testar conexão**.

O instalador já traz FFmpeg, whisper.cpp com o modelo *small*, HyperFrames com o navegador e as fontes, e um pacote de sons próprios. **Não precisa de internet nem de administrador.** Ele instala só para o usuário atual e libera painéis sem assinatura (`PlayerDebugMode`) no registro.

**Requisitos:**
- Windows 10 ou 11, 64 bits;
- Premiere Pro 2025 (CEP 12). Versões de 2022 em diante devem funcionar, mas não foram testadas;
- cerca de 1,5 GB livres.

---

## O que o painel faz

### ✂️ Corte
- **⚡ Primeiro corte (tudo de uma vez):** com a narração na timeline, um clique faz tudo:
  - corta as pausas;
  - nivela a voz em −14 LUFS;
  - coloca SFX pela fala;
  - adiciona a trilha com volume constante abaixo da voz;
  - gera a legenda animada;
  - prepara os b-rolls para revisão.

  Vários vídeos na mesma sequência? Deixe um espaço vazio entre eles: cada um é tratado separadamente e ganha a sua música.
- **Corte de silêncios e de takes repetidos:** mede o silêncio no próprio áudio com o FFmpeg e corta em quadros inteiros, sem buracos de 1 ou 2 quadros. Quando há takes repetidos, guarda o último.
- **Trechos do avatar:** separa os trechos de fala que vão para um avatar de IA (HeyGen etc.) e exporta os áudios.

### 💬 Legendas
- **Legenda animada palavra por palavra**, sincronizada com o whisper (`-dtw` + alinhamento), com erro medido de cerca de 40 ms.
- **5 estilos:** feital, impacto, karaokê, editorial e minimal. Cada um tem prévia animada ao vivo.
- **Personalização:** cor, tamanho, sombra, contorno, fonte de destaque e palavras-chave em outra cor.
- **Editor do texto:** corrige o que o whisper errou. A correção vale para tudo que usa a transcrição.
- Também tem:
  - censura de palavrão;
  - lista de correções automáticas ("o que o whisper escreveu = o certo");
  - legenda só nos clipes de uma cor de rótulo, lida direto da timeline;
  - render "leve" só da faixa da legenda, cerca de 40% mais rápido;
  - 🔄 ressincronizar e ajuste fino em milissegundos.

### 🎬 Vídeos
- **🤖 B-roll automático pela fala:** divide a narração em trechos e sugere um b-roll para cada um. Você revisa as opções em miniatura e coloca todos de uma vez.
  - Um dicionário de ideias (`ideias-broll.txt`) traduz falas em buscas visuais ("levanta de madrugada" → "homem levantando à noite") e pode dar preferência a uma pasta.
- **🎬 Busca de b-roll por significado:** é opcional e **não vem no instalador**. Usa SigLIP/CLIP sobre um índice das suas pastas de vídeo.
  - A galeria tem miniaturas grandes e prévia arrastando o mouse.
  - **A busca aprende com as suas escolhas:** os vídeos que você escolheu para buscas parecidas sobem, com o selo ✨.
  - Também tem etiquetas 🏷, ⭐ favorito, 🚫 não mostrar, o selo "já usado neste bloco" e o histórico de uso dos seus projetos antigos.
- **🔍 Punch-in:** zoom de 110 a 115% nas ênfases e nas mudanças de frase, seco ou gradual, pelo efeito Transformar.
- **✨ Transições de contexto:** entram nas entradas e saídas de um clipe de certa cor (por exemplo, o avatar).
  - Os tipos se revezam: deslize com desfoque direcional, zoom in, zoom out, glitch e light leak gerado pelo próprio painel.
  - Os efeitos vão direto nos clipes, sem camada de ajuste, com o som da transição no pico do corte.
  - Entre b-rolls emendados entra um clique.

### 🔊 Sons
- **SFX pela fala:** regras simples em texto (`sfx-padrao/regras.txt`). Por exemplo, `desconto = ding.wav`, ou `@numero = ding.wav` para qualquer número falado.
- **Biblioteca de SFX:** aponta pastas suas de efeitos e nivela tudo num volume alvo.
- **Música e efeitos por descrição:** busca na sua biblioteca. Sempre com ganho fixo, sem keyframes de volume.

### 📦 Exportar
- **Exportar trechos por cor:** cada trecho de uma cor de rótulo sai em `.mp3`.
- **Montar as versões e exportar:** lê os pedaços da sequência, pelos espaços vazios ou pelos marcadores. Junta cada gancho (hook) com o corpo em sequências aninhadas e manda tudo para a fila do **Media Encoder**, com nomes no padrão `C175_..._H1`, `C175_2_..._H2`.

### ⚙️ Ajustes
- **Temas:** Vitral, Aero, Aqua, Pôr do sol, Esmeralda, Grafite e Clássico, todos em vidro fosco no estilo glassmorphism / Frutiger Aero.
- **Configurações:** caminhos dos programas, pasta dos SFX, idioma do whisper etc.

---

## Como funciona por dentro

| Peça | O que faz |
|---|---|
| `MeuPainel/index.html` + `main.js` | interface do painel (CEP com Node ligado) |
| `MeuPainel/nucleo.js` | o "cérebro": transcrição, cortes, SFX, render das legendas, leitura do `.prproj` |
| `MeuPainel/host.jsx` | ExtendScript que mexe na timeline do Premiere (inserir, cortar, efeitos via QE) |
| `MeuPainel/legendas/` | motor e estilos das legendas animadas (HTML/CSS renderizado pelo HyperFrames) |
| `MeuPainel/tema-vidro.css` | os temas |
| `sfx-padrao/` | sons próprios gerados por síntese + `regras.txt` |
| `instalador/` | `montar.sh` (junta painel, programas e dados) + `feital-studio.iss` (Inno Setup) |

Alguns detalhes:
- **Cores da timeline:** o script do Premiere não lê o rótulo de cor dos clipes, então o painel salva o projeto e lê o `.prproj`, que é um XML compactado.
- **Modo portátil:** quando existe a pasta `bin/` com o `ffmpeg.exe` dentro do painel instalado, o painel usa os programas que vieram junto e ajusta o PATH. A telemetria do HyperFrames fica desligada.

---

## Para quem quer mexer no código

```powershell
# instala o painel direto da pasta (máquina de desenvolvimento)
powershell -ExecutionPolicy Bypass -File MeuPainel\instalar.ps1
```

- Para depurar, crie `MeuPainel/.debug`, a porta de depuração do CEP. Esse arquivo não vai para o repositório.
- Os caminhos padrão em `main.js` (`PADRAO`) apontam para a máquina do autor. Ajuste-os na aba Ajustes ou use o modo portátil.

**Gerar um instalador novo:**
1. Mude `#define Versao` em `instalador/feital-studio.iss`.
2. `bash instalador/montar.sh`, que precisa de FFmpeg, Node, whisper.cpp e HyperFrames instalados.
3. `ISCC.exe instalador/feital-studio.iss`. O arquivo sai em `instalador/saida/`.
4. Publique o `.exe` numa Release nova.

---

## Limitações conhecidas
- Só Windows. Feito e testado no Premiere Pro 2025.
- A busca de b-roll por IA, o servidor do índice de assets, não faz parte deste repositório nem do instalador.
- Interface só em português.
- Instalador sem assinatura digital: o SmartScreen do Windows avisa na primeira vez.

## Licenças de terceiros
O instalador inclui programas de outros projetos, cada um com a sua licença. Veja [THIRD-PARTY.md](THIRD-PARTY.md).

---

### English summary
**Feital Studio** is a free CEP panel for **Adobe Premiere Pro 2025 (Windows)** that automates short-form editing. It cuts silences, transcribes locally with whisper.cpp, and renders animated word-by-word captions (HyperFrames). It also places SFX from the spoken words, suggests b-roll, adds punch-in zooms and context transitions, and batch-exports hook + body versions through Media Encoder. The installer in **Releases** bundles everything and works offline. UI in Brazilian Portuguese.
