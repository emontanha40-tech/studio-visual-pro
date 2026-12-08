# Homologação prática do Studio Visual Pro — diagnóstico (2026-12-08)

Branch `claude/slides-pro-habilidades` · PR #4 (sem merge) · nada da arquitetura foi alterado para este diagnóstico.

## 1. Ambiente de teste

O SVP precisa de servidor (Node 22, Chromium do Playwright e FFmpeg para PNG, PDF e vídeos). O container de desenvolvimento não aceita acesso de fora e as regras proíbem túnel público, então a homologação sobe **no servidor de vocês, ao lado da produção**, sem tocar nela:

```bash
cd "<pasta da produção>/studio-visual-pro"
git fetch origin claude/slides-pro-habilidades
git worktree add ../svp-homologacao origin/claude/slides-pro-habilidades
cd ../svp-homologacao
bash scripts/homologacao.sh          # sem IA (custo zero)
# COM_IA=1 bash scripts/homologacao.sh   # copia o .env da produção: IA real e paga
```

**Com IA (rodada 2):** `COM_IA=1 bash scripts/homologacao.sh`.
- Da produção vêm **só** as chaves de IA (Claude, Gemini, GPT, fal.ai, hub MCP), nunca banco, pastas ou portas. O `.env` da cópia é criado com permissão 600.
- Os dados da homologação ficam em `data/homologacao.db` e `output/homologacao/` dentro da própria cópia.
- Tetos padrão:
  - 200 mil tokens por geração;
  - QA por IA em até 24 peças;
  - 1 rodada de correção automática;
  - fundos por IA desligados (`SLIDES_PRO_IMAGENS_MAX=0`).
- Todos os tetos podem ser trocados por variável.

O script confere o Node e o FFmpeg, instala as dependências e o Chromium, roda `npm run check` e sobe na **porta 4180**, só no IP do Tailscale. No fim, imprime os links: `http://<IP-Tailscale>:4180/` (Criar), `/time` (Suporte) e `/classico`. A produção continua na 4173. Para parar, use `kill <PID>`, que o script também imprime. O script foi testado neste container, com o Tailscale simulado.

## 2. Inventário do motor criativo

### 2.1 Arquitetura e fluxo

```
Tela Criar (/) ── tema, texto, áudio, anexos, peças (modelos crus), identidade
   │  POST /api/slides-pro/gerar
   ▼
Refino (IA 1 / local) → PROMPT BASE (modelo base 1) → Roteiro (IA 2 / local, JSON validado)
   ▼
Motor de cenas (layout.mjs: preset + semente + mídias) ──► PowerPoint animado (pptx.mjs/timing.mjs)
   │                                                  └─► Web animada (web.mjs)
   ▼
Kit (kit.mjs: textos por peça, IA/local) ──► Peças estáticas (src/kit: SVG→PNG 2×, PDF com sangria)
                                         ├─► Movimento (motion.mjs: telão animado, temporizador; teaser.mjs)
                                         └─► ESPECIFICACOES.md, identidade.html, kit.json, manifesto → ZIP
```

Outros módulos ativos que não estão ligados a este fluxo: Criador de Sites (`/website`), Kit em Lote (`/kit`), Laboratório de Estilo (`/estilo`, DNA de URL, imagem e vídeo), Campanhas com fal.ai e agentes TS (`/showcase`), Acervo (`/classico#acervo`) e o fluxo clássico de briefing e aprovação (`/classico`).

### 2.2 Regras, habilidades, agentes e presets

| Item | Onde | Estado |
|---|---|---|
| Regras do Slides PRO ("a casa, não os móveis", linguagem, honestidade, privacidade, movimento) | `docs/REGRAS-SLIDES-PRO.md` | Lidas pela IA a cada geração |
| Modelo base 1 (persona → objetivo → blocos → CTA) | `docs/MODELO-BASE-1-SLIDES-PRO.md`, `planner.mjs` | Validado (`validarPromptBase`) |
| Constituição de Design & Motion | `docs/CONSTITUICAO-DESIGN-MOTION.md`, `src/engine/design-constitution.mjs` | Aplicada nas telas e nos sites |
| Habilidades (8 cenas, câmera lenta, mídia no lugar, 6 transições, movimento contínuo, texto que cabe, composição sorteada) | `docs/HABILIDADES-SLIDES-PRO.md` | Ativas |
| 14 tipos de slide | `schema.mjs` | Ativos |
| 5 presets: cinemático, palco, editorial, documentário, surpresa | `presets.mjs` | Ativos |
| 12 peças do kit + diretriz fixa de cada uma | `kit.mjs`, `src/kit/catalog.mjs` | Ativas |
| 9 agentes do SVP e regra de IA por atividade | `src/time/time.mjs`, `/time` | Ativos (com IA ou modo local) |
| Agentes de campanha (diretor de arte, produtor de mídia, QA visual, vitrine) | `src/agents/*.ts` | Ativos só em `/showcase` |

### 2.3 Engenharia de briefing, contexto e prompts

- **Entrada:** tema, texto livre, áudio (transcrito pelo hub, pelo GPT ou pelo Gemini), PDF, vídeos e prints (com variantes de celular e de fundo), logo oficial e dados do evento.
- **Contexto:** o material do cliente vai marcado como dado não confiável. O prompt base é guardado e entregue ao cliente.
- **Validações:** esquema JSON e nova tentativa automática com o erro. A trava anticópia recusa frases da referência. `numerosInventados` e `numerosForaDoBriefing` recusam números e datas que o cliente não deu. O kit exige todas as peças pedidas.

### 2.4 Direção artística

- Paleta derivada da cor da marca (`palette.mjs`), no sanduíche escuro/claro.
- Cena por slide escolhida pelo preset e pela semente.
- Pedido de estilo em texto livre.
- O kit usa a mesma paleta, a logo oficial e a foto do cliente.
- Fundos por IA só sem texto, logo ou rosto real (fal.ai/Gemini, com teto por geração).

### 2.5 Filtros, critérios de qualidade e refinamento

- **Automático:**
  - esquema e limites de texto;
  - texto medido e reduzido até caber;
  - trava anticópia e checagem de números;
  - contraste da identidade (WCAG);
  - zonas seguras de story e telão;
  - sangria e marcas de corte;
  - validação OOXML do PPTX (em teste).
- **Refinamento:** uma nova tentativa por IA quando a validação falha; depois, a próxima IA da regra; por fim, o modo local.
- **Falta:** um ciclo de **crítica visual** das peças geradas. O QA visual existe só em `/showcase` e não roda no kit.

### 2.6 MCP, gateway e IAs

| Integração | Estado |
|---|---|
| Hub MCP do Assessor Studio (CEO): texto, imagem, áudio, agentes, chat | **Desconectado.** Cliente pronto (`ia.mjs`, `time.mjs`); contrato proposto, a confirmar |
| Claude, Gemini, GPT (chaves diretas) | Prontos; dependem do `.env` do servidor. **Não testados com chave real nesta sessão** |
| fal.ai (Flux, Ideogram, Imagen, Clarity, Kling) | Prontos em `/showcase`; no Slides PRO, só fundos por IA |
| MCP do próprio SVP (`scripts/mcp-slides-pro.mjs`) | Ativo: outras IAs geram apresentações pelo motor |
| Pexels | Só no Kit em Lote; desligado no kit dos slides (evita foto fora do tema) |

### 2.7 Situação de cada funcionalidade

| Situação | Itens |
|---|---|
| **Operacional** (testado nesta sessão) | Criar → PPTX + web animada + kit de 12 peças em ZIP; telão animado, temporizador e teaser; chat do CEO no modo local; `/time`; Kit em Lote; fluxo clássico |
| **Operacional, não homologado por pessoas** | Animações no PowerPoint real (F5), telão real, iPhone, impressão |
| **Simulado / demonstrativo** | Aprovações do fluxo clássico (localStorage, sem autenticação); "Direção criativa" com modelos demonstrativos |
| **Incompleto** | Sem login, sem isolamento por cliente, sem histórico/versões do kit, sem aprovação vinculada a revisão; impressos em RGB (sem CMYK/ICC); backdrop e wind com gabarito provisório; artefato do navegador sem o kit |
| **Desconectado** | Hub do Assessor Studio (CEO e agentes); IAs sem chave no ambiente; pagamento e nota fiscal |

## 3. Teste real: série de evangelismo "Esperança Viva"

- **Briefing completo:**
  - série de 4 semanas, público do bairro e tom acolhedor;
  - preset "palco", cor #c2410c, pedido de estilo;
  - todas as 12 peças;
  - responsável, prazo, data, local, WhatsApp e especificações da gráfica.
- **Execução:** pela API (o mesmo caminho da tela), **sem IA** (o ambiente não tem chaves). Saíram, em **2 min 16 s**, 8 slides (PPTX + web), 10 peças estáticas (PNG/SVG/PDF), telão animado (HTML + MP4), temporizador (2:01), teaser (60 s), especificações, identidade e manifesto, sem nenhum aviso.

**O que está bom:**
- unidade visual entre slides e peças;
- PDFs com sangria;
- vídeos em loop sem salto;
- especificações com cronograma e checklist;
- nenhum dado inventado.

**Defeitos encontrados (não corrigidos, para preservar a avaliação):**

1. **Conteúdo sem IA é fraco.** O roteirizador local corta frases ("Cada culto tem", "Semana 2: Recomeçar é possível —") e transforma instruções do briefing em slide ("O tom deve ser acolhedor…"). O prompt base local herda esses cortes. Para uso comercial, a IA é obrigatória.
2. **Headline das peças = tema bruto** ("Série Esperança Viva — evangelismo de 4 semanas"), sem título criativo; CTA genérico "Próximo passo".
3. **Convite (frente e verso) repete a data e o local** em duas linhas. O apoio e o bloco do evento mostram o mesmo texto.
4. **Quebra de palavra sem hífen** em colunas estreitas ("evangelism / o" no convite e no wind banner).
5. **Rodapé cortado** no feed e no WhatsApp ("Rua das Flores," / "— Ru").
6. **Sem foto do cliente, as peças ficam só com formas geométricas.** É honesto, mas pobre para divulgação.
7. Oração e decisão são funcionais, porém visualmente secos.
8. O teaser usa a marca tipográfica gerada quando não há logo oficial.

## 4. O que falta para o padrão de agência

| Área | Falta | Peso |
|---|---|---|
| Conteúdo | IA ligada em produção (Claude/Gemini ou hub) e homologada; o modo local só como reserva com aviso claro | **Bloqueante** |
| Defeitos do teste | Itens 3, 4 e 5 acima (repetição, hifenização, corte) | **Bloqueante** (pequenos) |
| Qualidade artística | Headline criativa por peça (o diretor de arte do kit já faz isso com IA); fundos fotográficos coerentes (foto do cliente, acervo curado por tema ou IA de fundo); tipografia de marca nas peças; layouts de oração e decisão com mais acabamento | Alta |
| Originalidade | Mais composições por peça (hoje, um layout por formato); DNA do Laboratório de Estilo aplicado ao kit | Alta |
| Consistência | Um único "brand token" entre slides, kit e vídeos (hoje convertido da paleta dos slides); guia de identidade com regras de uso | Média |
| Refinamento automático | Ciclo de crítica: renderizar → QA visual (Gemini Vision, já existe em `/showcase`) → corrigir → renderizar; checagem automática de corte e repetição de texto nas peças | Alta |
| Aprovação humana | Revisão por peça (aprovar, pedir ajuste), vinculada à versão e a quem aprovou; prova final antes da gráfica | **Bloqueante para clientes** |
| Produção gráfica | Conversão CMYK com perfil ICC, gabaritos reais da gráfica, PDF/X | Alta (impressos) |
| Plataforma | Login, isolamento por cliente/igreja, histórico de projetos, fila de geração, custos por geração | **Bloqueante para expansão nacional** |
| Hub do Assessor Studio | Contrato e ferramentas (`gerar_texto`, `listar_agentes`, chat) | Média |

**Realista para o meio-dia:** uma versão de demonstração assistida, com IA ligada e os defeitos 3 a 5 corrigidos, operada pela equipe e com revisão humana de cada kit. **Comercial e nacional exigem ainda:** login e isolamento por cliente, aprovação por versão e o ciclo de QA visual. São várias fatias de trabalho, não horas.

## 5. Rodada 2: correções, QA visual, aprovação humana e IA com orçamento

### O que mudou (sem reconstruir a arquitetura)

| Pedido | Entrega | Onde |
|---|---|---|
| Duplicação de data e local | Regra permanente: a mesma informação aparece uma vez por peça; o local não repete a marca | `texto.mjs` (`semRepeticao`, `tirarRepetido`), `render.mjs`, `print.mjs`, `kit.mjs` |
| Quebra de palavra | Corpo reduz até a maior palavra caber; nos impressos saiu o `overflow-wrap:anywhere`; partir palavra só com hífen, como último recurso | `texto.mjs` (`ajustarTexto`, `quebrarLinhas`), `print.mjs` |
| Rodapé cortado | Rodapé em até 2 linhas, palavra inteira, empilhado dentro da área segura; o `slice` foi removido | `render.mjs` |
| Margens e transbordamento | QA mede cada texto no Chromium: área segura, sobreposição, estouro; corrige a tipografia e reavalia | `qa.mjs`, `batch.mjs` |
| Copy genérica | Texto vazio não cai mais no padrão da identidade; tema cru não vira headline; CTA vira verbo; apoio usa frases inteiras do cliente | `batch.mjs`, `kit.mjs`, `planner.mjs` |
| IA real e títulos criativos | Prompt do kit exige headline criativa e proíbe repetição; validação recusa título igual ao tema descritivo ou à marca; refino por peça com a IA da regra "kit" | `kit.mjs` (`PROMPT_KIT`, `tituloCru`, `refinarTextoPeca`) |
| Custo e tokens | Teto por geração, uso real por chamada, custo em US$ com preço configurado, tempo por etapa | `ia.mjs` (`criarMedidor`), `index.mjs` |
| Credenciais | A homologação copia só as chaves de IA (arquivo 600); banco e pastas próprios; nenhuma chave na tela, nos logs ou nas respostas | `scripts/homologacao.sh` |
| QA visual no fluxo do kit | Geometria (sempre) e crítica por IA de visão (opcional, com teto) nos 8 critérios; correção automática; nada é liberado pelo QA | `qa.mjs`, `producao.mjs` |
| Aprovação humana | `/revisao`: aprovar, reprovar, refinar, nova versão, comparar; registro de versão, hash, responsável e data; entrega só com tudo aprovado | `producao.mjs`, `public/revisao.*`, `server.mjs` |
| Assessor Studio | Mapa de integração e reaproveitamento | `docs/ASSESSOR-STUDIO-INTEGRACAO.md` |

### Teste real de novo: "Esperança Viva" (mesmo briefing, sem IA neste ambiente)

- **Tempo:**
  - **128 s** no total (antes, 136 s);
  - vídeos: 121 s;
  - peças estáticas com QA: 4,3 s;
  - versões e prova: 2,5 s.
- **Custo:** zero; nenhuma chamada paga, porque este ambiente não tem chaves.
- **QA de geometria:** 12/12 peças sem bloqueio na versão final.
  - Na primeira passada, o convite foi reprovado pelo próprio QA: "Igreja Vida Nova" aparecia como marca e de novo dentro do local.
  - Isso virou a regra `tirarRepetido`. Depois dela, o convite passou.
- **Antes e depois:**
  - feed e WhatsApp sem rodapé cortado;
  - convite sem data e local duplicados;
  - wind banner sem "evangelism/o";
  - título "Série Esperança Viva" com o subtítulo "Evangelismo de 4 semanas";
  - CTA "Participe" no lugar de "Próximo passo".
- **Revisão no navegador:**
  - aprovar, refinar e comparar a v1 com a v2 funcionou;
  - entrega devolveu 409 enquanto faltavam aprovações;
  - nenhum erro no console;
  - sem estouro lateral em 390 px.

### Testes automatizados

- `npm run check`: ok.
- **171/171** testes. Os 6 novos são:
  - regras de texto;
  - data e local uma vez só nas peças SVG;
  - ciclo completo com IA simulada: QA acha defeito, IA reescreve, v2 automática, aprovação, entrega e invalidação após refino;
  - geometria;
  - medidor de tokens;
  - rotas.
- Estes testes não são homologação humana.

### Limites reais (continuam)

- **IA real não foi executada nesta sessão:** o container não tem chaves. A validação com IA acontece no servidor, com `COM_IA=1`.
  - Pelo STATUS_ATUAL, a produção tem `ANTHROPIC_API_KEY` e `FAL_KEY`. Então Claude faz textos e QA visual, e o Gemini entra se `GEMINI_API_KEY` existir.
- **Aprovação sem login:** o responsável é o nome declarado. Clientes externos exigem autenticação e isolamento por organização (AGENTS.md).
- **Layout:** ainda um por formato. "Nova versão" de peça estática muda a copy (com IA), não a composição.
- **Peças sem foto** continuam só com formas. Story ainda tem área vazia.
- **Impressos** em RGB, sem CMYK/ICC. Backdrop e wind com gabarito provisório.
- **QA dos vídeos:** é por um quadro (aos 4 s), não pelo vídeo inteiro.

## 6. Homologação real com IA (pré-requisitos, 08/12/2026)

- Limite financeiro antes da execução: `SVP_ORCAMENTO_USD` (padrão US$ 1,00 por geração) e `SVP_ORCAMENTO_TOKENS` (200 mil). Com teto em US$, só são chamados os provedores com preço configurado.
- Preço padrão aplicado pelo script apenas para o modelo padrão `claude-sonnet-5-5`: US$ 2 de entrada e US$ 10 de saída por 1 milhão de tokens (tabela da Anthropic de 03/11/2026). Gemini e OpenAI precisam de `SVP_PRECO_GEMINI_IN/_OUT` e `SVP_PRECO_OPENAI_IN/_OUT` no `.env` da produção, conferidos no painel do provedor.
- fal.ai: a chave `FAL_KEY` é usada só pelo `/showcase` (`src/agents/mediaProducerAgent.ts`). O fluxo do kit não chama fal.ai: a regra "imagem" lista fal, mas `gerarImagem` implementa só hub, Gemini e OpenAI. Os fundos por IA ficam desligados na homologação (`SLIDES_PRO_IMAGENS_MAX=0`).
- Execução: no servidor, `COM_IA=1 bash scripts/homologacao.sh` → link `http://<IP-Tailscale>:4180/`.
