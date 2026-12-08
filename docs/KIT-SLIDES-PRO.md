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
| telao-animado | Telão animado (slide da série em movimento) | HTML em loop infinito + MP4 24 s (loop perfeito de 8 s) |
| teaser | Teaser 60 s (16:9) | MP4 1280×720, 6 cenas |
| timer | Temporizador 2 min | MP4 1920×1080 (termina em 0:00) + HTML que conta sozinho |

**Modelos crus:** na tela, cada peça aparece como um cartão com o esqueleto (proporção real, onde ficam cena, logo, título, apoio, chamada). Tocar no cartão inclui a peça. Atalhos: "Redes sociais", "Culto / série" (redes + telão + telão animado + teaser + temporizador) e "Kit completo" (as 12).

**Peças em movimento** (`src/kit/motion.mjs`): a mesma cena animada (cores da apresentação, logo oficial, foto do cliente em Ken Burns, luzes e partículas flutuando, curva `cubic-bezier(0.16,1,0.3,1)`) vira o telão animado e o fundo do temporizador. O fundo é gravado em meia resolução e ampliado (é todo desfocado); título, logo e relógio entram nítidos por cima. Todas as animações têm período de 8 s: o loop fecha sem salto. Exigem Chromium e FFmpeg com libx264 no servidor; sem eles, a peça vira aviso e o resto do kit sai. Tempo medido neste container: telão ≈ 40 s, temporizador ≈ 90 s.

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

## Regras permanentes de texto (todas as peças, todos os projetos)

Ficam em `src/slides-pro/texto.mjs` e são aplicadas por `src/kit/render.mjs` e `src/kit/print.mjs`:

1. **Sem repetição** (`semRepeticao`, `tirarRepetido`): data, local e subtítulo aparecem uma vez só por peça. O local não repete a marca que a peça já mostra.
2. **Palavra inteira** (`ajustarTexto`): o corpo diminui até a maior palavra caber na largura. Partir palavra, com hífen, só como último recurso. Nos impressos foi retirado o `overflow-wrap:anywhere`.
3. **Nada cortado no meio** (`cortarEmPalavra`): quando o texto não cabe nem no corpo mínimo, ele é encurtado em palavra inteira, com reticências, e o QA marca a peça.
4. **Área segura respeitada**: título, subtítulo, chamada e rodapé de evento são empilhados dentro das margens do formato. O rodapé quebra em até 2 linhas, sem `slice`.
5. **Sem copy genérica**: texto vazio vindo do kit não cai mais no texto padrão da identidade. O tema descritivo do briefing não vira headline crua. A chamada é um verbo de ação, não "Próximo passo".

## QA visual e ciclo de refinamento

Ciclo: **gerar → avaliar → identificar defeitos → corrigir → reavaliar → aprovação humana** (`src/kit/qa.mjs`, `src/kit/batch.mjs`, `src/slides-pro/producao.mjs`).

- **Camada 1 — geometria real (sempre, sem custo):**
  - cada texto da peça é medido no Chromium, com as fontes do kit;
  - BLOCKER: texto fora da arte ou da área segura, textos sobrepostos, informação repetida, estouro nos impressos;
  - WARNING: corpo abaixo do legível, texto encurtado, título que não domina a peça, contraste;
  - correção automática: tipografia 12% menor e nova medição, até 3 vezes.
- **Camada 2 — crítica por IA de visão (opcional, com orçamento):**
  - ligada com `SVP_QA_IA=1`;
  - a IA da regra "qa" (Gemini, depois Claude) recebe a miniatura de cada peça (JPEG de até 768 px) e dá nota de 0 a 10 nos 8 critérios: hierarquia, tipografia, composição, contraste, margens, originalidade, consistência e adequação ao formato;
  - achados de "texto" vão para a IA do kit (`refinarTextoPeca`), que reescreve a copy; achados de "reduzir" geram nova versão com tipografia menor;
  - limites: `SVP_QA_TENTATIVAS` (padrão 1 rodada) e `SVP_QA_IA_MAX` (padrão 24 avaliações por geração).
- O contrato é o mesmo do QA do Showcase (`src/agents/qaReviewerAgent.ts`): BLOCKER, WARNING e SUGGESTION; `checksNotPerformed` explícito; revisão humana sempre obrigatória.
- **O QA nunca libera uma peça.** Peça com BLOCKER fica "Reprovada no QA". Uma pessoa só a aprova escrevendo uma justificativa.

## Aprovação humana por peça (`/revisao`)

- Para cada peça, a tela mostra:
  - a prévia (imagem ou vídeo);
  - o parecer do QA, com nota, achados, notas por critério e o que não foi conferido;
  - as versões e o histórico.
- Ações:
  - **Aprovar** ou **Reprovar**: só a versão mais recente;
  - **Pedir refinamento**: editar título, subtítulo, chamada e tamanho do texto, ou escrever uma instrução (a IA reescreve, se estiver ligada);
  - **Gerar nova versão**: outra alternativa de copy pela IA; nos vídeos, outra semente;
  - **Comparar**: lado a lado com qualquer versão anterior.
- Cada decisão registra a versão, o hash SHA-256 dos arquivos da versão, o responsável, a data e a nota. Nova versão invalida a aprovação anterior daquela peça.
- Arquivos gerados:
  - **ZIP de prova** (gerado junto com o kit): traz `LEIA-ANTES-PROVA.txt` e `qa/parecer.json`. Não é para uso comercial.
  - **ZIP de entrega** (`/api/slides-pro/<id>/entrega`): só sai com **todas** as peças aprovadas. Traz `APROVACOES.json`.
- **Limite desta versão:** não há login. O responsável é o nome declarado na tela. Isso não equivale à aprovação autenticada que o AGENTS.md exige para clientes.

## Consumo e custo

- `criarMedidor` (`src/slides-pro/ia.mjs`):
  - teto de tokens por geração (`SVP_ORCAMENTO_TOKENS`, padrão 200 mil);
  - teto financeiro por geração (`SVP_ORCAMENTO_USD`; a homologação usa US$ 1,00 por padrão): a chamada que passaria do teto é recusada antes de sair, e provedor sem preço configurado não é chamado;
  - registra o uso real devolvido por Claude, Gemini e GPT. Para o hub MCP, o uso é estimado;
  - mostra o custo em US$ só com os preços configurados no servidor (`SVP_PRECO_<PROVEDOR>_IN`/`_OUT`, US$ por 1 milhão de tokens).
- A resposta da geração traz `consumo` e `tempos` por etapa.
