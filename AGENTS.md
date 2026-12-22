# Guia de instalação para assistentes de IA (Claude, Antigravity, Codex, Cursor…)

Se alguém pediu para você **instalar o Feital Studio**, siga este arquivo. O objetivo é a instalação **completa**: os passos abaixo. Só o passo 1 já abre o painel, mas sem os passos 2 e 3 faltam a busca de b-roll, a câmera no rosto e a parte que casa o material com a fala.

**Antes de começar:** mostre à pessoa o que vai instalar e o tamanho, e espere o ok dela. Não desative o antivírus nem o SmartScreen. Os instaladores do Feital Studio não têm assinatura digital, então quem decide abrir é a pessoa.

## O que verificar primeiro
- Windows 10 ou 11, 64 bits, com o Adobe Premiere Pro 2025.
- Cerca de **30 GB livres**.
- **Premiere fechado** durante os passos 1 e 2.
- Placa de vídeo NVIDIA com 8 GB ou mais é o recomendado para o Qwen. Sem ela funciona, mas bem mais devagar.

## Passo 1: painel (obrigatório)
Baixe o `Setup.Feital.Studio.x.y.z.exe` da [versão mais nova](https://github.com/alerrandrofeital-svg/feital-studio-premiere/releases/latest) e peça para a pessoa abrir. Não precisa de administrador.

```powershell
gh release download -R alerrandrofeital-svg/feital-studio-premiere -p "Setup.Feital.Studio.*.exe" -D "$HOME\Downloads"
```

Esse comando baixa também o instalador do passo 2, quando ele está na mesma versão. Sem o `gh`, baixe pela página.

## Passo 2: Feital Studio IA (muito importante)
Abra o `Setup.Feital.Studio.IA.x.y.z.exe` **depois** do painel. Traz a busca de b-roll e de música por IA e, a partir da 1.1.0, a câmera no rosto. Se ele não estiver na versão mais nova, procure nas [anteriores](https://github.com/alerrandrofeital-svg/feital-studio-premiere/releases).

## Passo 3: Qwen (muito importante)
Roda no próprio computador, pelo [Ollama](https://ollama.com/download). Lê o roteiro, escreve a cena de cada trecho e casa os arquivos do bloco com as frases. São uns 13 GB de download.

```powershell
winget install -e --id Ollama.Ollama
```

```powershell
ollama pull qwen3:8b
```

```powershell
ollama pull qwen3-vl:8b
```

Use **exatamente** esses dois modelos: o painel procura por esses nomes.

## Passo 4: transcrição rápida e modo Precisa (recomendado, painel 1.7.0 ou mais novo)
É instalado por dentro do painel: **Ajustes → Atualizações → 🩺 Verificar os 3 apps → ⚡ Instalar a transcrição rápida e o modo Precisa**. Peça para a pessoa clicar. O painel baixa do whisper.cpp oficial (0,7 GB, só com placa NVIDIA) e do Hugging Face (1,6 GB), confere os arquivos e testa a placa antes de usar.

## Conferir
1. `ollama list` deve mostrar `qwen3:8b` e `qwen3-vl:8b`.
2. Estes arquivos devem existir:
   - `%APPDATA%\Adobe\CEP\extensions\MeuPainel\bin\ffmpeg.exe` (passo 1)
   - `%APPDATA%\Adobe\CEP\extensions\MeuPainel\bin\py\python.exe` (passo 2)
3. No Premiere: **Janela → Extensões → Feital Studio → Ajustes → Atualizações → 🩺 Verificar os 3 apps** (painel 1.5.2 ou mais novo). A partir da 1.6.0, ele também mostra se faltam a IA e o Qwen e instala os dois.

## O que só a pessoa pode fazer
- Escolher as pastas de vídeos dela em **Ajustes → Pastas do b-roll** e clicar em **atualizar índice de assets**. Na primeira vez baixa uns 3 GB de modelos. O painel não traz vídeos.
- Opcional: instalar o [Feital Voz](https://github.com/alerrandrofeital-svg/feital-voz/releases/latest), que prepara a narração e manda o texto do roteiro para a legenda.

O **Feital Pop** (animações) já vem dentro do painel. Não procure um instalador separado.
