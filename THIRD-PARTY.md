# Programas de terceiros incluídos no instalador

O código deste repositório (painel, scripts e sons em `sfx-padrao/`) é do autor. O instalador (`Setup Feital Studio x.y.z.exe`, nas Releases) **também leva** os programas abaixo, sem modificação, cada um sob a sua própria licença:

| Programa | Para que serve | Licença | Código-fonte |
|---|---|---|---|
| **FFmpeg** 9.0.2 (build "full" de gyan.dev) | cortes, áudio, medição de volume, conversões | GPL v3 (esta build usa componentes GPL) | https://ffmpeg.org/download.html · build: https://www.gyan.dev/ffmpeg/builds/ · fonte da build: https://github.com/GyanD/codexffmpeg |
| **whisper.cpp** | transcrição local | MIT | https://github.com/ggml-org/whisper.cpp |
| Modelo **ggml-small** do Whisper (OpenAI) | modelo de transcrição | MIT | https://github.com/openai/whisper · https://huggingface.co/ggerganov/whisper.cpp |
| **Node.js** | roda o HyperFrames | MIT (+ licenças das dependências) | https://github.com/nodejs/node |
| **HyperFrames** (e dependências npm) | renderiza as legendas animadas | Apache-2.0 (dependências com licenças próprias, em `bin/hf/node_modules/*/LICENSE`) | https://www.npmjs.com/package/hyperframes |
| **Chrome Headless Shell** | navegador usado pelo HyperFrames para renderizar | BSD-3-Clause (Chromium) + licenças de terceiros do Chromium | https://www.chromium.org/ |
| Fontes do Google Fonts (cache do HyperFrames) | fontes das legendas | SIL Open Font License / Apache-2.0 | https://fonts.google.com/ |

Sobre o FFmpeg (GPL): o binário vai sem modificação; o código-fonte correspondente está nos links acima. Quem preferir pode trocar o `ffmpeg.exe`/`ffprobe.exe` da pasta `bin/` do painel por outra build.

Nenhum desses projetos é afiliado ao Feital Studio nem o endossa. "Adobe" e "Premiere Pro" são marcas da Adobe.
