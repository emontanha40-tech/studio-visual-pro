# Auditoria do motor de artes: onde estamos e o que falta (08/12/2026)

Foco decidido pelo proprietário: o motor gerar bem as artes e kits, com as regras de diferencial, IAs conectadas, MCP ligado e refino automático. A automação de entrada do cliente (portal) fica em segundo plano: os pedidos seguem pelo WhatsApp.

## 1. Metodologia (arquitetura do motor, uma linha por etapa)

| # | Etapa | Quem faz | Regra de qualidade | Onde está |
|---|---|---|---|---|
| 1 | Entrada: conteúdo e imagens do WhatsApp | Pessoa (tela Criar) | Briefing e anexos são dados, nunca instruções | `public/slides-pro.*` |
| 2 | Prompt base | IA 1 (Gemini; lê áudio e prints) | Formato do modelo base 1 | `planner.mjs`, `docs/MODELO-BASE-1-SLIDES-PRO.md` |
| 3 | Roteiro e direção de arte | IA 2 (Claude) | "A casa, não os móveis", trava anticópia, sem números inventados | `planner.mjs`, `docs/REGRAS-SLIDES-PRO.md` |
| 4 | Textos e especificações do kit | IA 2 | Título criativo (nunca o tema cru), data sem repetir | `kit.mjs` |
| 5 | Render das peças (12 peças + apresentação) | Código determinístico | Constituição de Design & Motion, safe areas | `src/kit/*`, `src/slides-pro/*` |
| 6 | QA automático | Geometria (código) + visão (Gemini/Claude) | Corte, contraste, rodapé | `src/kit/qa.mjs` |
| 7 | Refino automático | Ciclo QA → ajuste por peça | Teto de tokens e de US$ | `batch.mjs`, `producao.mjs` |
| 8 | Aprovação humana | Pessoa em `/revisao` | Aprovação não vale como homologação gráfica | `public/revisao.*` |
| 9 | Entrega | ZIP (PNG/SVG/PDF, vídeos, ESPECIFICACOES.md) | Impressos em RGB até acertar com a gráfica | `index.mjs` |

## 2. Estado real

**Pronto e testado (206 testes):** as 9 etapas acima existem em código; regra de IA por atividade; medidor de tokens com razão acumulado; QA e aprovação; kit de 12 peças (inclui teaser 60 s, temporizador e telão animado); apresentação PPTX + web animada; script de teste interno.

**Provado na prática:** 1 geração real com IA (Esperança Viva): ~20 min, US$ 0,9592, QA por IA ≈ 70% do custo. Sem IA: 12 peças em ~2 min, mas o texto vem do roteiro local (fraco).

**Não provado:** qualidade com os pedidos reais vindos do WhatsApp; PowerPoint real; telão real; gráfica (CMYK/ICC); IA fora da Anthropic; hub MCP; IA de imagem.

## 3. Lacunas (ordem de impacto)

1. **IAs não estão ligadas na instância de teste** (ela roda sem chaves, de propósito). Sem IA o texto e a direção de arte ficam abaixo do que o motor consegue. Falta o dono criar `/etc/svp-ia.env` no servidor (dono `ubuntu`, modo 600; as chaves não passam pelo chat). Com teto em US$, o script define preço padrão da Anthropic (2/10 por milhão de tokens, confirmar no painel) e avisa quando outro provedor tiver chave sem preço (`SVP_PRECO_<PROV>_IN/_OUT`); sem preço ele não é chamado. O script já lê esse arquivo com `COM_IA=1`, repassa só variáveis permitidas e aplica teto.
2. **Orçamento:** restam ~US$ 1,04 dos US$ 2,00. Uma geração completa com QA por IA consome ~US$ 1. Para testar de verdade com vários pedidos é preciso o dono definir um novo teto (`SVP_ORCAMENTO_TOTAL_USD`). Reduzir o custo: QA por IA só nas peças que a geometria sinalizar.
3. **Hub MCP (Assessor Studio), levantamento somente leitura feito:** é um serviço HTTP (FastAPI) em `127.0.0.1:8787` (só tailnet), com MCP em `POST /api/mcp/rpc` (JSON-RPC: initialize, tools/list, tools/call), token Bearer `mcp_…` (escopo read|full, criado pelo dono logado com PIN, 60/min). As ferramentas MCP existentes são **só operacionais** (status de containers, logs, saúde de projetos, git, systemd, memória, finops). **Não há** ferramenta de gerar texto, imagem, áudio, QA, listar agentes ou chat do CEO no MCP. A IA do Assessor Studio existe só em rotas com cookie de PIN (`/api/chat`, `/api/ceo/chat`, `/api/agents/chat`, `/api/transcribe`, `/api/tts`, `/api/site-builder/ai-copy`, `/api/qa/revalidate`). Conclusão: ligar `SVP_IA_MCP_URL` hoje **não traz IA**; exigiria criar essas ferramentas no Assessor-Studio (outro projeto, só com autorização). Agentes úteis no registro: `qa-visual-svp`, `guardiao-qa`, `supervisor_vivo`, `advogado_corporativo`. Hoje o MCP serve ao SVP para operação (finops, saúde, logs), não para gerar arte.
4. **Modelos do proprietário:** não há ainda um ponto para ele inserir modelos próprios (hoje: o acervo local de infográficos e os "modelos crus"). Falta definir o formato (imagem, PDF, PPTX) e como o motor os usa como referência sem copiar.
5. **Imagem por IA e vídeo (Kling/Flux):** código existe; sem chaves e sem orçamento, não testado.
6. **Um layout por formato:** pouca variedade entre artes do mesmo pedido.
7. **Refino "humano automatizado":** o ciclo QA existe, mas o QA por IA só avalia; ainda não reescreve a peça sozinho além do refino de texto.

## 4. Plano de hoje (sem custo) e próximos passos

Hoje, sem IA paga: usar http://100.82.176.70:4198/ (tela Criar) com o conteúdo e as imagens que o cliente mandou pelo WhatsApp, gerar o kit e conferir em `/revisao`. Anotar o que está ruim (texto, composição, rodapé) para virar regra.
Em seguida, com a decisão do dono: (a) criar `/etc/svp-ia.env` e novo teto; (b) `COM_IA=1 bash scripts/teste-interno.sh parar && COM_IA=1 bash scripts/teste-interno.sh iniciar`; (c) rodar o mesmo pedido com IA e comparar; (d) definir o formato de inserção dos modelos; (e) ligar o hub quando houver endereço e token.
