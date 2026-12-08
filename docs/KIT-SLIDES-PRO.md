# Kit de Comunicação do Slides PRO (motor SVP multiformato)

O mesmo briefing que gera a apresentação gera o kit. As peças recebem a **mesma engenharia** dos slides: o prompt base (modelo base 1, `docs/MODELO-BASE-1-SLIDES-PRO.md`), o roteiro aprovado, a paleta da cena, a logo oficial e a foto do cliente.

## Tela (entrada do SVP, `/`)

Três passos, sem campos obrigatórios além do tema:

1. **Sua ideia**: tema, texto livre, gravar áudio, anexos (áudio, vídeo, print, foto, PDF).
2. **O que receber**: a apresentação vem sempre. Atalhos "Redes sociais" (feed, story, WhatsApp) e "Evento completo" (as 9 peças), ou chips avulsos. Data, local e WhatsApp aparecem só quando há peça marcada.
3. **Identidade** (opcional): nome, cor, logo oficial e estilo. Em "Mais ajustes": público, duração, boas-vindas, pedido de estilo, quem aprova, prazo, especificações da gráfica e ajustes de direção do kit.

Caminho mínimo: escrever o tema, tocar no atalho e apertar Enter (ou "Gerar"). As ferramentas anteriores continuam no menu, em "Ferramentas do estúdio" e "Fluxo clássico" (`/classico`), e seguem trabalhando por trás (motor de peças `src/kit/`, identidade, impressos, acervo).

## Matriz de entregáveis

| id | Peça | Saída |
|---|---|---|
| feed | Feed 4:5 (1080×1350) | PNG 2× + SVG |
| story | Story 9:16 (1080×1920), zonas seguras | PNG 2× + SVG |
| whatsapp | Card WhatsApp (1080×1080) | PNG 2× + SVG |
| screen | Telão 16:9 (1920×1080), overscan | PNG + SVG |
| invitation | Convite frente e verso | PDF + PNG por lado |
| prayer | Bloco de oração | PDF + PNG |
| decision | Cartão de decisão | PDF + PNG |
| backdrop | Backdrop (gabarito provisório) | PDF + PNG |
| wind | Wind banner (gabarito provisório) | PDF + PNG |

## Saída por peça (`kit/ESPECIFICACOES.md`)

- **(a) Especificações técnicas**: medida, sangria, resolução, escala, lados, zona segura e perfil de cor (RGB para telas; impressos saem em RGB com aviso de conversão para CMYK na gráfica).
- **(b) Textos em ordem de hierarquia**: título, subtítulo, apoio e chamada.
- **(c) Composição**: diretriz por peça, com unidade visual com os slides.
- Mais: cronograma (a partir do responsável e do prazo) e checklist de validação.

## ZIP entregue

`apresentacao/` (PPTX, web animada, prompt-base.txt) · `social/` · `projecao/` · `impressos/` · `brand/` (identidade.html, tokens, logo oficial) · `kit/` (ESPECIFICACOES.md, kit.json) · `manifesto.json`.

## Código

- `src/slides-pro/kit.mjs`: esquema, `planejarKit` (IA pela mesma porta e ordem do roteiro; recusa data ou número que o cliente não deu e peça faltando), `kitLocal` (sem IA), `especificacoesMd`, `guiaIdentidadeHtml`.
- `src/slides-pro/index.mjs`: liga o kit à geração; usa `buildKit` de `src/kit/batch.mjs` com textos por peça e logo oficial.
- Sem foto do cliente, as peças não usam banco de imagens (evita foto fora do tema).
- `SVP_CHROMIUM_PATH`: caminho do Chromium quando o do Playwright não estiver instalado (ex.: `/opt/pw-browsers/chromium` no container de testes).

## Limites

- Impressos em RGB: conversão CMYK, perfil ICC, gabarito real e prova visual ficam com a gráfica (homologação humana obrigatória).
- Backdrop e wind banner usam gabarito provisório até a gráfica enviar o oficial.
- Sem IA configurada, os textos do kit vêm do roteiro local (corretos, menos refinados).
