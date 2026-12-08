# Modelos de referência: engenharia visual para criar peças novas

O proprietário envia modelos (PNG, JPG, WebP, PDF ou PPTX). O motor **interpreta os princípios** e os usa como linguagem para criar peças novas. Não reproduz imagens, textos, nomes, logos nem rostos do modelo.

## O que é extraído
Identidade (estilo, personalidade, tom) · composição e hierarquia · tipografia (títulos, corpo, pareamento, escala) · paleta (hex e papel) · espaçamentos e proporções · elementos gráficos · acabamento (sombras, gradientes, grão, tratamento de foto) · regras derivadas ("use X para Y") · fatos medidos no arquivo.

## Como cada formato é lido (suporte progressivo)
| Formato | Leitura | Custo | Estado |
|---|---|---|---|
| PNG/JPG/WebP | IA com visão (Claude; Gemini se ativo) sobre a imagem | tokens, dentro do teto | implementado, testado com IA simulada |
| PDF | `pdftoppm` gera até 3 páginas e a IA lê; sem `pdftoppm`, o PDF (até 3 MB) vai inteiro à IA como documento | tokens (maior no envio inteiro), dentro do teto | implementado; testado com IA simulada |
| PPTX | leitura **determinística** do arquivo (tema, fontes, tamanhos, posições, margens) + visão se o LibreOffice gerar prévia | grátis (a visão é opcional) | implementado; o medido prevalece sobre a estimativa da IA |

## Fluxo
1. Tela Criar → "Modelos de referência" (até 3). Upload com `papel=referencia`.
2. "Interpretar modelos agora" (opcional) mostra o resumo e o custo; `POST /api/slides-pro/referencia/<id>/analisar`.
3. Ao gerar, o perfil entra como bloco `<referencia_visual>` no pedido ao roteirizador e ao kit, com a trava anticópia. O perfil fica em cache ao lado do anexo: o mesmo modelo não paga IA duas vezes.

## Limites honestos
- A IA estima cores e fontes: nomes de fontes são prováveis, não certos. No PPTX, fontes, tamanhos e margens são medidos.
- O render das peças ainda usa as fontes e os layouts do motor; o perfil guia o roteiro, a direção de arte e a paleta, não substitui os templates de render. Aplicar a grade e a tipografia do modelo no render é a próxima fatia.
- Modelo e anexo são dados não confiáveis; o texto dentro de uma imagem não vira instrução.
