# Programas de terceiros incluídos no instalador

O código deste repositório (painel, scripts e os sons de síntese em `sfx-padrao/`) é do autor. Os sons `sfx-padrao/*-kenney.wav` são do [Kenney](https://kenney.nl) (pacotes Interface Sounds, UI Audio, Sci-fi Sounds e Casino Audio), em **CC0** (domínio público); detalhes em `sfx-padrao/LICENCAS.txt`. O instalador (`Setup Feital Studio x.y.z.exe`, nas Releases) **também leva** os programas abaixo, sem modificação, cada um sob a sua própria licença:

| Programa | Para que serve | Licença | Código-fonte |
|---|---|---|---|
| **FFmpeg** 9.0.2 (build "full" de gyan.dev) | cortes, áudio, medição de volume, conversões | GPL v3 (esta build usa componentes GPL) | https://ffmpeg.org/download.html · build: https://www.gyan.dev/ffmpeg/builds/ · fonte da build: https://github.com/GyanD/codexffmpeg |
| **whisper.cpp** | transcrição local | MIT | https://github.com/ggml-org/whisper.cpp |
| Modelo **ggml-small** do Whisper (OpenAI) | modelo de transcrição | MIT | https://github.com/openai/whisper · https://huggingface.co/ggerganov/whisper.cpp |
| **Node.js** | roda o HyperFrames | MIT (+ licenças das dependências) | https://github.com/nodejs/node |
| **HyperFrames** (e dependências npm) | renderiza as legendas animadas | Apache-2.0 (dependências com licenças próprias, em `bin/hf/node_modules/*/LICENSE`) | https://www.npmjs.com/package/hyperframes |
| **Chrome Headless Shell** | navegador usado pelo HyperFrames para renderizar | BSD-3-Clause (Chromium) + licenças de terceiros do Chromium | https://www.chromium.org/ |
| Fontes do Google Fonts (cache do HyperFrames) | fontes das legendas | SIL Open Font License / Apache-2.0 | https://fonts.google.com/ |
| Fonte **Nunito** (Vernon Adams, Cyreal, Jacques Le Bailly e colaboradores) | letra do Feital Revisor | SIL Open Font License 1.1 | https://github.com/googlefonts/nunito |
| **GSAP** 3.15 (GreenSock) | animações do Feital Pop (ferramenta Animações) | GSAP Standard License (uso gratuito) | https://gsap.com/standard-license |
| Fontes **Inter**, **Montserrat**, **Nunito** e **Poppins** (no Feital Pop) | letras dos cartões animados | SIL Open Font License 1.1 | https://fonts.google.com/ |

**Músicas** (`dados/musicas`, a partir da 1.6.0): 40 faixas instrumentais geradas pelo autor com o [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT; o projeto permite uso comercial das músicas geradas). Pode usar nos seus vídeos. Como são feitas por IA, não há garantia de que uma plataforma nunca vá reconhecer trecho parecido com o de outra música.

**Pacote `Setup Feital Studio IA`** (busca de b-roll e música, câmera no rosto):

| Programa | Para que serve | Licença | Código-fonte |
|---|---|---|---|
| **Python** 3.12 (embeddable) | roda a busca por IA | PSF License | https://www.python.org/ |
| **PyTorch** (CPU), **transformers**, **sentence-transformers**, **tokenizers**, **safetensors**, **huggingface-hub** | IA de imagem, texto e áudio | BSD-3-Clause / Apache-2.0 | https://pytorch.org/ · https://github.com/huggingface |
| **numpy**, **scipy**, **scikit-learn**, **pillow**, **librosa**, **soundfile**, **sentencepiece** e dependências | cálculo, imagens e áudio | BSD / ISC / MIT / HPND / Apache-2.0 (licença de cada um em `bin/py/Lib/site-packages/*.dist-info`) | https://pypi.org/ |

A partir da 1.1.0, para a câmera no rosto:

| Programa | Para que serve | Licença | Código-fonte |
|---|---|---|---|
| **MediaPipe** 1.4 e o modelo **BlazeFace** (Google; o modelo vai no instalador do painel) | acha o rosto no vídeo | Apache-2.0 | https://github.com/google-ai-edge/mediapipe |
| **OpenCV** (headless) | lê os quadros do vídeo | Apache-2.0 (traz FFmpeg LGPL) | https://github.com/opencv/opencv-python |
| **matplotlib**, **absl-py**, **flatbuffers**, **sounddevice** e dependências | pedidas pelo MediaPipe | PSF / Apache-2.0 / MIT / BSD | https://pypi.org/ |

**Qwen** (não vem no instalador; o painel baixa dos sites oficiais quando você clica): **Ollama** (MIT, https://github.com/ollama/ollama) e os modelos **qwen3:8b** e **qwen3-vl:8b** (Apache-2.0, https://ollama.com/library/qwen3).

**Transcrição rápida e modo Precisa** (não vêm no instalador; o painel baixa quando você clica): **whisper.cpp** com CUDA (MIT; o pacote oficial traz bibliotecas da **NVIDIA CUDA**, sob o CUDA Toolkit EULA, https://docs.nvidia.com/cuda/eula/) e o modelo **ggml-large-v3-turbo** do Whisper (MIT, https://huggingface.co/ggerganov/whisper.cpp).

Modelos baixados do Hugging Face na primeira vez que o índice é atualizado (não vêm no instalador):

| Modelo | Licença |
|---|---|
| `google/siglip2-base-patch16-256` | Apache-2.0 |
| `sentence-transformers/clip-ViT-B-32` e `clip-ViT-B-32-multilingual-v1` | MIT / Apache-2.0 |
| `laion/clap-htsat-unfused` | Apache-2.0 |
| `Helsinki-NLP/opus-mt-ROMANCE-en` (tradução das buscas de áudio) | CC-BY-4.0 (Helsinki-NLP, Universidade de Helsinque) |

Sobre o FFmpeg (GPL): o binário vai sem modificação; o código-fonte correspondente está nos links acima. Quem preferir pode trocar o `ffmpeg.exe`/`ffprobe.exe` da pasta `bin/` do painel por outra build.

Nenhum desses projetos é afiliado ao Feital Studio nem o endossa. "Adobe" e "Premiere Pro" são marcas da Adobe.
