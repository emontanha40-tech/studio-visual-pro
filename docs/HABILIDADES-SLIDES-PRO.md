# Habilidades do motor de slides (a casa, não os móveis)

O motor do SVP não copia uma apresentação: ele tem **habilidades** e um **diretor de arte** (IA) que as combina para cada conteúdo novo. A apresentação de referência ensinou o método; o que se repete entre gerações é a qualidade, nunca o layout, o texto ou a ordem.

## O que o motor sabe fazer

| Habilidade | Onde fica | O que faz |
|---|---|---|
| Cenas cinematográficas | `presets.mjs` (`CENAS`), `layout.mjs` | 8 cenas: luz que respira, foto e vídeo em câmera lenta, aurora, luzes de palco desfocadas, refletores, papel com brilho, névoa |
| Vídeo em câmera lenta | `media.mjs` (`variante('fundo')`) | Vídeo do cliente em tela cheia, 0,5×, mudo, em loop |
| Mídia no lugar certo | `layout.mjs` + `media.mjs` | iPhone, painel, meia tela, mosaico, fundo — cada um com o recorte certo |
| Transições | `timing.mjs` (`transicao`), `web.mjs` | Esmaecer, dissolver, zoom, empurrar, cortina, Morph |
| Movimento contínuo | `timing.mjs`, `web.mjs` | Flutuar, derivar, pulsar, respirar, balançar, câmera lenta |
| Texto que sempre cabe | `texto.mjs` | Mede o texto em Arial e ajusta o corpo: nenhuma letra se sobrepõe |
| Composição sorteada | `layout.mjs` (`planejarCenas`) | Capa central, à esquerda ou embaixo; lado do celular; luz; claro/escuro |
| Dois formatos, uma cena | `pptx.mjs`, `web.mjs` | PowerPoint animado e web animada com os mesmos cliques |
| Briefing em blocos | `planner.mjs` | Texto, arquivos e áudio viram PÚBLICO / OBJETIVO / MENSAGEM / BLOCOS / CHAMADA / DIREÇÃO DE ARTE |
| Fundos por IA | `ia.mjs` | Cenário e luz, sem rostos, texto ou logos, com teto por apresentação |

## Presets

Ponto de partida, nunca limite. Cada preset define proporção claro/escuro, cenas preferidas, transições e composições de capa (`presets.mjs`). O diretor de arte pode escolher qualquer cena ou transição por slide; o preset só muda as probabilidades.

| Preset | Clima |
|---|---|
| `cinematico` | Sanduíche escuro/claro, luz e câmera lenta |
| `palco` | Tudo escuro, para telão |
| `editorial` | Claro, elegante, respirado |
| `documentario` | Fotos e vídeos reais em primeiro plano |
| `surpresa` | O diretor de arte decide tudo |

Novo preset = nova entrada em `PRESETS` (nome, descrição, cenas escuras e claras, proporção escura, transições, capas). As regras e a checagem continuam valendo.

## Trava anticópia

- Frases da referência só aparecem se o cliente as escreveu (`copiasDaReferencia`).
- Números do tipo `numero` precisam estar no texto do cliente (`numerosInventados`).
- Mesmo roteiro com outra semente → outra composição ("Gerar outra versão").
