# Gerador de Slides PRO — versão no navegador (artefato do Claude)

Mesma ferramenta da aba 09, rodando inteira no navegador, para uso sem o servidor do SVP (web e iPhone por um link do claude.ai).

- **Link atual:** https://claude.ai/artifact/5D9LxFVhZoLAdgJXsABwsb (privado do dono; compartilhar pelo botão Compartilhar do claude.ai).
- **Motor:** o mesmo `src/slides-pro/` (regras, presets, cenas, PPTX e web animada), empacotado por `tools/slides-pro-artifact/build.mjs`. A página fica em `tools/slides-pro-artifact/index.html` + `app.js`. Mudou o motor → refazer o build e republicar.
- **IA:** capacidade `sample` (o Claude da própria conta faz o briefing em blocos, a direção de arte e o roteiro). Sem IA: roteirizador local. O hub MCP do Assessor Studio não é alcançável daqui (só no servidor).
- **Ditado:** capacidade `dictation` (botão "Ditar" no conteúdo; Chrome/Edge e app desktop). Arquivo de áudio não é transcrito no navegador: só no servidor.
- **Downloads:** capacidade `downloads` (PPTX e HTML da web animada).
- **Web animada:** botão "▶ Web animada" abre a apresentação em tela cheia dentro da página (mesmas cenas do PPTX).
- **Mídia:** preparada no aparelho (canvas); só o texto vai para a IA.

## Build

```bash
npm i --no-save esbuild@0.24.0 pdfjs-dist@3.11.174
node tools/slides-pro-artifact/build.mjs   # gera output/slides-pro-artifact/ (fora do Git)
```

Publicar a pasta inteira como artefato e declarar `{ "sample": {}, "downloads": {}, "dictation": {} }`.

## Diferenças em relação ao servidor

- Vídeos: aceita MP4/MOV (H.264). Recorte e câmera lenta são regravados no aparelho (MediaRecorder em MP4: Chrome recente e Safari); onde não há gravação em MP4, entra o vídeo original quando a proporção serve, ou um quadro do vídeo com câmera lenta de foto. A regravação leva o tempo do próprio vídeo.
- Fotos: sem foto do cliente, as capas usam cenas procedurais (luz, aurora, palco, refletores).
- PDF: texto extraído com pdf.js (até 40 páginas).
- Fundos por IA: não disponíveis no navegador.

## Verificações (2026-12-08, v0.2)

- Chromium automático: formulário → geração (vídeo MOV, print, foto, PDF, logo) → PPTX aprovado no validador OOXML → HTML baixado → web animada aberta e fechada na página, sem erros no console.
- Regravação em câmera lenta testada isoladamente (WebM no Chromium de teste, que não grava MP4).
- Pendente: IA real (`sample`), ditado real, PowerPoint real e iPhone.
