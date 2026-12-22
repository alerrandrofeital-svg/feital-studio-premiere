# Feital Studio — painel de edição automática para o Adobe Premiere Pro

**Feital Studio** é um painel (extensão CEP) para o **Adobe Premiere Pro 2025 no Windows**. Ele automatiza as partes repetitivas da edição de vídeos curtos falados, como anúncios, reels, shorts e VSLs: corta as pausas, transcreve, cria legendas animadas palavra por palavra, coloca efeitos sonoros pela fala, sugere b-rolls, aplica zoom e transições e exporta várias versões de uma vez.

Tudo roda **no seu computador**. A transcrição é local (whisper.cpp), as legendas são renderizadas localmente (HyperFrames) e nenhum vídeo é enviado para a internet.

> Feito por um editor de vídeo para o próprio fluxo de trabalho e compartilhado como está. A interface é em português (pt-BR).

---

## Instalação completa (recomendada)

> ### ⚠️ São 3 passos, e os 3 importam
> O painel abre só com o passo 1, mas **só funciona do jeito certo com os três**. Sem a IA não há busca de b-roll nem câmera no rosto. Sem o **Qwen**, o painel casa os vídeos com a fala só pela imagem e erra mais.
>
> 🤖 **Vai pedir para o Claude, o Antigravity ou outra IA instalar?** Mande ela ler o **[AGENTS.md](AGENTS.md)**: tem os comandos e como conferir.

| Passo | O que é | O que você ganha | Download |
|---|---|---|---|
| **1. Painel** | [`Setup.Feital.Studio.x.y.z.exe`](../../releases/latest) | corte, transcrição, legendas, sons, animações (Feital Pop), exportação e, a partir da 1.6.0, 40 músicas | ~0,9 GB |
| **2. Feital Studio IA** | `Setup.Feital.Studio.IA.x.y.z.exe`, nas [Releases](../../releases) | busca de b-roll e música por significado e, a partir da 1.1.0, câmera no rosto | ~0,3 GB + ~3 GB no primeiro índice |
| **3. Qwen** | [Ollama](https://ollama.com/download) + `qwen3:8b` + `qwen3-vl:8b` | lê o roteiro, escreve a cena de cada trecho e casa o seu material com as frases | ~13 GB |

**Também recomendado (a partir da 1.7.0): ⚡ transcrição rápida e modo Precisa.** No mesmo **🩺 Verificar os 3 apps**, um botão instala a transcrição na placa NVIDIA (0,7 GB) e o modelo `large-v3-turbo` (1,6 GB), que acerta mais em áudio sem roteiro. Sem NVIDIA, o modo Precisa roda no processador, bem mais devagar.

**Passo a passo**
1. **Feche o Premiere** e rode o instalador do painel. Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**: o instalador não tem assinatura digital.
2. Rode o instalador do **Feital Studio IA**.
3. Abra o Premiere, vá em **Janela → Extensões → Feital Studio** e entre em **Ajustes → Atualizações → 🩺 Verificar os 3 apps**. A partir da 1.6.0, o botão **🧠 Instalar o Qwen** baixa tudo sozinho. Se preferir fazer à mão:

```powershell
winget install -e --id Ollama.Ollama
```

```powershell
ollama pull qwen3:8b
```

```powershell
ollama pull qwen3-vl:8b
```

4. Em **Ajustes → 📁 Pastas do b-roll**, adicione as **suas** pastas de vídeos e imagens (o painel não traz vídeos). Depois clique em **🔄 atualizar índice de assets** na ferramenta B-roll.
5. Opcional: instale o **[Feital Voz](https://github.com/alerrandrofeital-svg/feital-voz/releases/latest)**. Ele prepara a narração e manda o texto do roteiro para a legenda.

O instalador do painel não precisa de internet nem de administrador. Ele instala só para o usuário atual e libera painéis sem assinatura (`PlayerDebugMode`) no registro. A internet é usada para baixar a IA e o Qwen; depois, tudo roda no seu computador.

**Requisitos:**
- Windows 10 ou 11, 64 bits;
- Premiere Pro 2025 (CEP 12). Versões de 2022 em diante devem funcionar, mas não foram testadas;
- cerca de 30 GB livres para a instalação completa (só o painel: 2 GB);
- para o Qwen, o recomendado é uma placa NVIDIA com 8 GB ou mais. Sem ela funciona, mas bem mais devagar.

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
- **Dream Face ou HeyGen:** a etapa do avatar pergunta qual é. No HeyGen, pinta os trechos e exporta os .mp3 se você quiser.
- **Loop do avatar (Dream Face):** com o vídeo do avatar na V1, acha sozinho os pontos em que o movimento se repete de trás pra frente, cobre com b-roll e avisa no Revisor se algum ficou à mostra. Eles ficam num quadro separado da escolha das frases.

### 💬 Legendas
- **Legenda animada palavra por palavra**, sincronizada com o whisper (`-dtw` + alinhamento), com erro medido de cerca de 40 ms.
- **5 estilos:** feital, impacto, karaokê, editorial e minimal. Cada um tem prévia animada ao vivo.
- **Personalização:** cor, tamanho, sombra, contorno, fonte de destaque e palavras-chave em outra cor.
- **Editor do texto:** corrige o que o whisper errou. A correção vale para tudo que usa a transcrição.
- **📝 Conferir o texto antes de gerar:** só transcreve, sem render, e abre o texto em frases. O ✨ Gerar legenda (e o 🪄 Montar) já usa o texto corrigido.
- **Sem texto em cima de texto:** onde entra um selo, a legenda e o destaque em itálico saem da tela enquanto ele aparece.
- Também tem:
  - censura de palavrão;
  - lista de correções automáticas ("o que o whisper escreveu = o certo");
  - legenda só nos clipes de uma cor de rótulo, lida direto da timeline;
  - render "leve" só da faixa da legenda, cerca de 40% mais rápido;
  - 🔄 ressincronizar e ajuste fino em milissegundos.

### 🎬 Vídeos
- **🤖 B-roll automático pela fala:** divide a narração em trechos e sugere um b-roll para cada um. Você revisa as opções em miniatura e coloca todos de uma vez.
  - Um dicionário de ideias (`ideias-broll.txt`) traduz falas em buscas visuais ("levanta de madrugada" → "homem levantando à noite") e pode dar preferência a uma pasta.
- **🎬 Busca de b-roll por significado:** vem no pacote **Feital Studio IA**. Usa SigLIP 2 e CLIP multilíngue sobre um índice das pastas que você escolher, e roda na placa de vídeo ou só no processador.
  - A galeria tem miniaturas grandes e prévia arrastando o mouse.
  - **A busca aprende com as suas escolhas:** os vídeos que você escolheu para buscas parecidas sobem, com o selo ✨.
  - Também tem etiquetas 🏷, ⭐ favorito, 🚫 não mostrar, o selo "já usado neste bloco" e o histórico de uso dos seus projetos antigos.
- **Filtros da escolha automática de b-roll** (cada um é uma caixinha):
  - **texto na imagem e fundo verde:** lê 5 quadros de cada vídeo com o OCR do próprio Windows e troca os que têm legenda de TikTok, título ou chroma key;
  - **não repetir entre variações:** olha as outras sequências do projeto (H1, H2, corpo…) e não repete os b-rolls delas;
  - **sem frasco ou embalagem em destaque:** para criativos em que o produto não aparece;
  - **só homens idosos:** descarta clipes com mulher, jovem, criança ou casal, pela imagem e pelo nome do arquivo. Não mexe no avatar;
  - **pastas ignoradas:** nomes de pasta que a busca pula, como referências e memes (em ⚙️ Ajustes).
- **🔎 Feital Revisor (janela separada):** em **Janela → Extensões → Feital Revisor**. Deixe do lado da timeline: ele confere sozinho quando algo muda, mostra o que achou por grupo (imagem, corte, transições, som, selos, legenda), leva a agulha até o ponto e aplica o que você marcar, guardando uma cópia antes. Usa o painel Feital Studio, que precisa estar aberto. Depois de atualizar, feche e abra o Premiere uma vez para a janela aparecer no menu.
- **Ferramentas avulsas:** Corte, Legenda, B-roll, Avatar, Câmera, Transições, Sons, Pintar seleção, Revisor e Exportar ficam numa gaveta no fim da tela Montar. Cada uma abre numa tela só dela; o nome no topo troca direto de uma para outra.
- **Tela Montar (trilha de etapas):** Corte → Avatar → Música e sons → B-rolls → Legendas (com os selos) → Acabamento. Cada etapa liga e desliga, tem os ajustes principais dela e mostra em que pé está; o que precisa de você aparece dentro da própria etapa, e dá para pausar no fim da etapa que está rodando. Em cada parada dá para aprovar, refazer, pular ou seguir sem parar, e as paradas são escolhidas nas caixinhas "Parar pra eu aprovar". Antes de cada etapa o painel guarda uma cópia da sequência; clicar numa etapa já feita volta para antes dela. Se o Premiere fechar no meio, o painel mostra onde parou.
- **🪄 Montar com plano:** corta, nivela, põe a trilha e escolhe os b-rolls; depois para e mostra o plano (régua do tempo, miniaturas, transições, selos e destaques) para você trocar o que quiser antes de colocar o resto.
  - B-roll que começa ou termina a menos de 0,5 s de um corte é esticado até o corte, sem piscadas.
  - Não entra flash entre dois pedaços do mesmo avatar.
  - O plano tem o botão 📝 para conferir o texto da legenda antes de continuar.
- **📁 Material deste bloco:** escolha vídeos e fotos soltos (vários de uma vez) ou pastas inteiras, feitos para este vídeo (Flow, Veo, gravações). O painel lê só isso, sem refazer o índice, e encaixa cada arquivo na frase que combina. O que não combina com nenhuma frase fica de sugestão, e o "➕ mais" mostra a lista inteira. Pôs mais arquivos depois? "🔄 Encaixar de novo" refaz a escolha quantas vezes quiser, sem mexer no que você trocou à mão, e ao colocar de novo só muda o que mudou. O mesmo material pode aparecer em todos os criativos do bloco (caixinha ligada) e, se você ligar, repetir no mesmo vídeo quando combina muito. A lista é lembrada por projeto do Premiere. A janela de escolher pasta é a do Explorador (`escolher.ps1`): entra em atalhos, mostra os arquivos e fixa na lateral as pastas já usadas. Usa o SigLIP 2 e os modelos locais `qwen3:8b` e `qwen3-vl:8b` (Ollama); sem o Ollama, casa só pela imagem e erra mais.
- **Mesma escolha na ferramenta e no Montar:** a ferramenta B-roll pula os trechos pintados do avatar e, com a V1 vazia, cobre o resto para não ficar tela preta. A régua mostra avatar, biblioteca e material do bloco.
- **🔗 Emendar cenas de b-roll:** na lista de b-rolls (e no plano), o 🔗 faz a cena continuar o vídeo da cena de cima. Duas, três ou mais cenas viram um b-roll só, sem corte. Clicar numa miniatura de qualquer cena do grupo troca o vídeo do grupo todo, e um aviso aparece se o vídeo for curto demais.
- **🔍 Punch-in:** zoom de 110 a 115% nas ênfases e nas mudanças de frase, seco ou gradual, pelo efeito Transformar.
- **✨ Transições de contexto:** entram nas entradas e saídas de um clipe de certa cor (por exemplo, o avatar).
  - Os tipos se revezam: deslize com desfoque direcional, zoom in, zoom out, glitch e light leak gerado pelo próprio painel.
  - Os efeitos vão direto nos clipes, sem camada de ajuste, com o som da transição no pico do corte.
  - Entre b-rolls emendados entra um clique.

### 🔊 Sons
- **SFX pela fala:** regras simples em texto (`sfx-padrao/regras.txt`). Por exemplo, `desconto = ding.wav`, ou `@numero = ding.wav` para qualquer número falado.
- **Biblioteca de SFX:** aponta pastas suas de efeitos e nivela tudo num volume alvo.
- **Sons de verdade primeiro:** pop, ding, click, woosh, impacto, obturador de câmera e dinheiro vêm da sua pasta de efeitos quando ela existe. Os sons gerados por síntese só entram se faltar algum. Selo com valor em reais toca som de dinheiro.
- **Música e efeitos por descrição:** busca na sua biblioteca. Sempre com ganho fixo, sem keyframes de volume.

### 📦 Exportar
- **Exportar trechos por cor:** cada trecho de uma cor de rótulo sai em `.mp3`.
- **Montar as versões e exportar:** lê os pedaços da sequência, pelos espaços vazios ou pelos marcadores. Junta cada gancho (hook) com o corpo em sequências aninhadas e manda tudo para a fila do **Media Encoder**, com nomes no padrão `C175_..._H1`, `C175_2_..._H2`.
  - A variação marcada com 🔗 segue o nome que você digitou no criativo de cima (`C175_NOV_D_G4` → `C175_2_NOV_D_G4`), e os criativos de baixo continuam a numeração dele.

### ⚙️ Ajustes
- **Temas:** Vitral, Aero, Aqua, Pôr do sol, Esmeralda, Grafite e Clássico, todos em vidro fosco no estilo glassmorphism / Frutiger Aero.
- **📁 Pastas do b-roll:** as pastas que a busca por IA varre (vídeos/imagens e músicas/efeitos).
- **Configurações:** caminhos dos programas, pasta dos SFX, idioma do whisper etc.

---

## Como funciona por dentro

| Peça | O que faz |
|---|---|
| `MeuPainel/index.html` + `partes/` | interface do painel (CEP com Node ligado), um arquivo por assunto; a ordem de carga está no fim do `index.html` |
| `MeuPainel/nucleo.js` + `nucleo/` | o "cérebro", um módulo por assunto: transcrição, cortes, SFX, render das legendas, leitura do `.prproj` |
| `testes/` | testes automáticos, sem Premiere: `node --test testes/` |
| `MeuPainel/host.jsx` | ExtendScript que mexe na timeline do Premiere (inserir, cortar, efeitos via QE) |
| `MeuPainel/legendas/` | motor e estilos das legendas animadas (HTML/CSS renderizado pelo HyperFrames) |
| `MeuPainel/tema-vidro.css` | os temas |
| `sfx-padrao/` | sons próprios gerados por síntese + `regras.txt` |
| `indice/` | busca por IA em Python: indexa as pastas (miniaturas com FFmpeg, vetores SigLIP 2/CLIP, áudio com CLAP) e responde às buscas do painel por um servidor local (JSON por stdin/stdout) |
| `instalador/` | `montar.sh` (junta painel, programas e dados) + `feital-studio.iss`; `montar-ia.sh` (Python embeddable + torch CPU) + `feital-studio-ia.iss` |

Alguns detalhes:
- **Cores da timeline:** o script do Premiere não lê o rótulo de cor dos clipes, então o painel salva o projeto e lê o `.prproj`, que é um XML compactado.
- **Modo portátil:** quando existe a pasta `bin/` com o `ffmpeg.exe` dentro do painel instalado, o painel usa os programas que vieram junto e ajusta o PATH. A telemetria do HyperFrames fica desligada.
- **Dados da IA na instalação:** índice, miniaturas, aprendizado e modelos ficam em `%APPDATA%\MeuPainel\indice` (variáveis `INDICE_DADOS`, `INDICE_CONFIG` e `HF_HOME`), fora da pasta do painel, então sobrevivem a uma reinstalação.

---

## Para quem quer mexer no código

```powershell
# instala o painel direto da pasta (máquina de desenvolvimento)
powershell -ExecutionPolicy Bypass -File MeuPainel\instalar.ps1
```

- Para depurar, crie `MeuPainel/.debug`, a porta de depuração do CEP. Esse arquivo não vai para o repositório.
- Os caminhos padrão em `partes/base.js` (`PADRAO`) apontam para a máquina do autor. Ajuste-os em Ajustes ou use o modo portátil.

**Gerar um instalador novo:**
1. Mude `#define Versao` em `instalador/feital-studio.iss`.
2. `bash instalador/montar.sh`, que precisa de FFmpeg, Node, whisper.cpp e HyperFrames instalados.
3. `ISCC.exe instalador/feital-studio.iss`. O arquivo sai em `instalador/saida/`.
4. Pacote de IA: `bash instalador/montar-ia.sh` e `ISCC.exe instalador/feital-studio-ia.iss`.
5. Publique os `.exe` numa Release nova.

---

## Limitações conhecidas
- Só Windows. Feito e testado no Premiere Pro 2025.
- A primeira indexação só no processador é lenta em bibliotecas grandes (milhares de vídeos podem levar horas). O pacote de IA usa o torch para CPU para caber no instalador.
- Interface só em português.
- Instalador sem assinatura digital: o SmartScreen do Windows avisa na primeira vez.

## Licenças de terceiros
O instalador inclui programas de outros projetos, cada um com a sua licença. Veja [THIRD-PARTY.md](THIRD-PARTY.md).

---

### English summary
**Feital Studio** is a free CEP panel for **Adobe Premiere Pro 2025 (Windows)** that automates short-form editing. It cuts silences, transcribes locally with whisper.cpp, and renders animated word-by-word captions (HyperFrames). It also places SFX from the spoken words, suggests b-roll with a local SigLIP/CLIP search over your own folders (AI pack), adds punch-in zooms and context transitions, and batch-exports hook + body versions through Media Encoder. **Full setup takes 3 steps:** the panel installer, the Feital Studio IA installer, and Ollama with `qwen3:8b` and `qwen3-vl:8b`. AI assistants should follow [AGENTS.md](AGENTS.md). UI in Brazilian Portuguese.
