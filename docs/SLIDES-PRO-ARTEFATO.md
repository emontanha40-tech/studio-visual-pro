# Gerador de Slides PRO — versão no navegador (artefato do Claude)

Mesma ferramenta da aba 09, rodando inteira no navegador, para uso sem o servidor do SVP (web e iPhone por um link do claude.ai).

- **Link atual:** https://claude.ai/artifact/5D9LxFVhZoLAdgJXsABwsb (privado do dono; compartilhar pelo botão Compartilhar do claude.ai).
- **Motor:** o mesmo `src/slides-pro/` (regras, esquema, paleta, PPTX, animações), empacotado por `tools/slides-pro-artifact/build.mjs`. Mudou o motor → refazer o build e republicar.
- **IA:** capacidade `sample` do artefato (o Claude da própria conta faz refino e roteiro). Sem IA: roteirizador local.
- **Download:** capacidade `downloads`.
- **Mídia:** processada no aparelho; só o texto vai para a IA.

## Build

```bash
npm i --no-save esbuild@0.24.0 pdfjs-dist@3.11.174
node tools/slides-pro-artifact/build.mjs   # gera output/slides-pro-artifact/ (fora do Git)
```

Publicar a pasta inteira como artefato e declarar as capacidades `{ "sample": {}, "downloads": true }`.

## Diferenças em relação ao servidor

- Vídeos: aceita MP4/MOV (H.264). HEVC pode não abrir em navegadores de Windows; conversão de qualquer formato (FFmpeg) só no servidor.
- Fotos: sem foto do cliente, capas usam luz na cor da marca (acervo `assets/photos/` não é publicado).
- PDF: texto extraído com pdf.js (até 40 páginas).

## Verificações (2026-12-08)

- Geração de ponta a ponta em Chromium automático (vídeo MOV, print vertical, foto, PDF, logo): 8 slides, validador OOXML aprovado.
- Pendente: teste com a IA real (`sample`), no PowerPoint real e no iPhone.
