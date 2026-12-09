# Controle de qualidade (regra permanente, 2026-12-09)

Princípio: **nada inventado e nada genérico sai como "pronto"**. Na dúvida, o sistema para e mostra.

## Portões
| # | Portão | Regra | Como é garantido hoje |
|---|---|---|---|
| 1 | Fonte | Data, nome de evento, versículo e texto de decisão vêm de documento guardado | agenda com fonte; base com fonte; IA não escreve datas na agenda |
| 2 | Divergência | Duas fontes com datas diferentes aparecem lado a lado; ninguém escolhe sozinho | automático (`conflitos` em `src/campanhas/agenda.mjs`) |
| 3 | Arte oficial primeiro | Existe arte da Divisão ou União: usar como veio, só preenchendo Local e Data | automático (`src/campanhas/base.mjs`) |
| 4 | Rascunho | Arte criada pelo motor leva marca RASCUNHO e não gera kit sem aprovação da versão | automático (trava no servidor) |
| 5 | Técnico | Arquivo abre; medida, proporção, sangria, dpi e nome conferidos; texto cabe no campo | automático e bloqueia o kit (`src/campanhas/fiscal.mjs`) |
| 6 | Logos | IASD, departamento e campanha conferidas por pack; símbolo nunca redesenhado | conferência visível; aplicação das logos de departamento PENDENTE |
| 7 | Aprovação humana | O dono é quem libera | botão Aprovar; sem login (rede privada) |

## Só material do ano da campanha (ordem do dono, 2026-12-09)
Campanha de 2027 só aceita material de 2027. Nome com outro ano é recusado no envio e reprovado pelo fiscal.
Peça sem ano no nome mas com data passada na arte (ex.: lançamento de setembro de 2026) é retirada na tela ("Retirar"):
o fiscal **não lê texto dentro de imagem**, então isso depende de conferência visual. Ano de impressão dentro de um
livro de 2027 ("Impressão 2026") e cronograma histórico dentro de guia não reprovam.

## Ainda não é garantido
- Crítico visual por IA nas campanhas (existe no kit antigo, é pago e lento).
- Conferência de CMYK, sangria e perfil ICC para gráfica.
- Revisão independente do sistema.
- Padrão "de todas as sedes": só há a agenda da ANP.

## Lição que gerou a regra
O cartão de decisão criado pelo SVP trazia quatro opções inventadas pelo agente. O cartão oficial da Semana Santa 2027
tem sete, com outra redação. Por isso: havendo oficial, o motor não redige.
