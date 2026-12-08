# Transferência de contexto: Studio Visual Pro (SVP)

Atualizado em 08/12/2026, antes da troca de conta do Claude. Este documento resume o estado do projeto. As regras completas estão em `AGENTS.md`, `CLAUDE.md` e `docs/`.

## 1. Identificação

| Item | Valor |
|---|---|
| Repositório | https://github.com/emontanha40-tech/studio-visual-pro (proprietário `emontanha40-tech`, sem forks, não é fork) |
| Branch de desenvolvimento | `claude/slides-pro-habilidades` (criada a partir de `main` em `5c3d679`) |
| Pull Request | #4, https://github.com/emontanha40-tech/studio-visual-pro/pull/4: aberto, **sem merge** (merge só com autorização do proprietário) |
| PRs anteriores | #1 (regras de engenharia), #2 (`claude/gerador-slides-pro`), #3 (`claude/slides-pro-artifact`): todos fechados |
| Produção | Servidor do proprietário (macOS, Tailscale `100.82.176.70` / `connect-projetos.tail9dcf54.ts.net`), serviço na porta 4173, branch `main` |
| Homologação | Mesma máquina, porta 4180, cópia separada (`scripts/homologacao.sh`) |
| Artefato do navegador (privado) | https://claude.ai/artifact/5D9LxFVhZoLAdgJXsABwsb (pertence à conta antiga do Claude; ver §9) |

Repositórios relacionados:
- **Assessor Studio** (CEO, 44 agentes): não acessível até agora. É o hub MCP planejado (§5).
- **`meu-assessor`**: é o assessor pastoral, não o Assessor Studio. As regras proíbem lê-lo ou alterá-lo.
- **`Assessor-Programacao`**: fonte das regras de engenharia copiadas em `docs/REGRAS_ENGENHEIRO*.md`.

## 2. Histórico (commits do PR #4, do mais antigo ao mais novo)

1. `e2a54fc`: Slides PRO v0.2, com habilidades de cena, presets, web animada e porta de IA (hub MCP).
2. `94e9e97`: Modelo base 1 (ideia → prompt base → roteiro → motor), kit multiformato e entrada única do SVP em `/`.
3. `2b871e0`: Kit visual PRO, com peças em movimento (telão animado, teaser de 60 s, temporizador de 2 min), modelos crus e área de Suporte (agentes, CEO, time de IAs, chat do CEO).
4. `a094f31`: Script de homologação isolada e diagnóstico do motor.
5. `7783dc5`: Rodada 2.
   - Regras permanentes de texto.
   - QA visual com ciclo de refinamento.
   - Aprovação humana por peça, com versões.
   - IA com medidor de tokens.
   - Mapa do Assessor Studio.
6. `1ad13f5`: Teto financeiro em US$ por geração e preço do modelo padrão.

O histórico detalhado está em `PROGRESSO.md` (fatias 13 a 13e e rodadas de homologação) e em `docs/HOMOLOGACAO-SVP.md`.

## 3. Arquitetura implementada

- **Stack:**
  - Node 22 ESM, com `.ts` nativo;
  - `zod` 4, `pptxgenjs`, `playwright-core` (Chromium via `SVP_CHROMIUM_PATH`);
  - FFmpeg no sistema.
- **Servidor:** `server.mjs`, com as rotas `/api/slides-pro/*`, `/revisao`, `/time`, `/api/time` e `/api/ceo/chat`.
- **Slides PRO** (`src/slides-pro/`):
  - `planner.mjs`: refino do briefing, roteiro e regra de IA por atividade;
  - `layout.mjs`, `pptx.mjs` e `web.mjs`: mesmas cenas em PPTX e em web animada;
  - `kit.mjs`: textos do kit, com título criativo e refino por peça;
  - `texto.mjs`: regras de texto;
  - `ia.mjs`: clientes de IA, medidor e clientes de visão;
  - `producao.mjs`: versões, QA, aprovação e entrega;
  - `index.mjs`: orquestra tudo e mede os tempos.
- **Kit** (`src/kit/`):
  - `render.mjs` (SVG) e `print.mjs` (impressos em PDF);
  - `motion.mjs` (telão e temporizador) e `teaser.mjs`;
  - `qa.mjs` (geometria e crítica por IA) e `batch.mjs`.
- **Time de IAs** (`src/time/time.mjs`):
  - `REGRAS` define, para cada atividade, a ordem dos provedores;
  - a variável `SVP_REGRA_<ATIVIDADE>` sobrepõe essa ordem;
  - o hub MCP do Assessor Studio é o primeiro da fila quando está configurado.
- **Telas:**
  - `public/slides-pro.*` (Criar);
  - `public/revisao.*` (revisão e aprovação);
  - `public/time.*` e `public/ceo-chat.mjs`;
  - menu em `public/shell.mjs`.

## 4. Funcionalidades concluídas (testadas sem IA real)

- **Apresentação:** um briefing (texto, arquivos ou áudio) gera PPTX animado, web animada e `prompt-base.txt`.
- **Kit de 12 peças:**
  - 9 estáticas: feed, story, WhatsApp, telão, convite, oração, decisão, backdrop e wind banner;
  - 3 em movimento: telão animado, teaser de 60 s e temporizador de 2 min;
  - tudo entregue em ZIP de prova.
- **Regras permanentes de texto:**
  - sem repetição;
  - sem quebra de palavra (hífen só como último recurso);
  - corte só em palavra inteira;
  - margens e área segura;
  - redução de corpo nos impressos.
- **QA visual:**
  - geometria medida no Chromium, sempre;
  - crítica por IA com visão (`SVP_QA_IA=1`);
  - classificação BLOCKER/WARNING/SUGGESTION;
  - correção automática limitada;
  - peça reprovada nunca é liberada.
- **Aprovação humana** em `/revisao`:
  - aprovar, reprovar, refinar, nova versão e comparar;
  - registra responsável e data, com hash sha256;
  - uma nova versão invalida a aprovação;
  - o ZIP de entrega só sai com todas as peças aprovadas (antes disso, erro 409).
- **Medidor de consumo:**
  - teto de tokens (`SVP_ORCAMENTO_TOKENS`, 200 mil) e teto em US$ (`SVP_ORCAMENTO_USD`, US$ 1,00 na homologação);
  - preços por provedor em `SVP_PRECO_<PROV>_IN/_OUT`;
  - com teto em US$, um provedor sem preço configurado não é chamado.

## 5. Integrações

| Integração | Estado |
|---|---|
| Claude (Anthropic) | Código pronto (texto e visão). **Nunca chamado com chave real.** Modelo padrão `claude-sonnet-5-5`; preço padrão no script: US$ 2 de entrada e US$ 10 de saída por 1 milhão de tokens (tabela de 03/11/2026) |
| Gemini / OpenAI | Código pronto. Nunca chamados com chave real. Os preços precisam ser configurados no `.env` |
| fal.ai | **Fora do fluxo do kit.** `FAL_KEY` é usada só por `/showcase` (`src/agents/mediaProducerAgent.ts`). A regra "imagem" cita fal, mas `gerarImagem` implementa só hub, Gemini e OpenAI. Os fundos por IA ficam desligados na homologação (`SLIDES_PRO_IMAGENS_MAX=0`) |
| Hub MCP do Assessor Studio | Cliente pronto (`SVP_IA_MCP_URL`/`TOKEN`, `SVP_IA_MCP_TOOL_*`). Contrato ainda é proposta: `docs/ASSESSOR-STUDIO-INTEGRACAO.md` |
| Tailscale | Produção em 4173 e homologação em 4180, só no IP do Tailscale |

## 6. Regras e decisões em vigor

- **Merge e produção:** não fazer merge do PR #4 nem reiniciar a produção sem autorização do pastor Eduardo.
- **Segredos:** chaves só no servidor, em variáveis de ambiente. Nada de `.env`, banco ou segredo no Git, em logs ou em HTML.
- **Custos:** nenhuma chamada paga sem orçamento definido.
- **Rótulo de homologado:** nenhum recurso é "homologado" só porque os testes passaram.
- **Honestidade:** nunca apresentar resultado simulado como real.
- **Conteúdo gerado por IA:** a IA não pode gerar nomes, logos, datas, QR Codes ou rostos dentro de imagem achatada.
- **Briefing e anexos:** são dados não confiáveis.
- **Git:** proibido `git clean -d`, `reset --hard` ou `checkout .` sem autorização.
- **Documentação:** nada de `.md` solto na raiz; usar `docs/`. Responder em português do Brasil.

## 7. Testes

- `npm run check` (sintaxe + `tsc`): ok.
- `SVP_CHROMIUM_PATH=/opt/pw-browsers/chromium npm test`: **172/172** no commit `1ad13f5`.
- **Demo "Esperança Viva", em modo local e sem IA:**
  - 12 de 12 peças sem bloqueio no QA;
  - 128 s;
  - 0 tokens.
- A tela `/revisao` foi testada no Chromium (desktop e 390 px).

## 8. Estado da homologação e bloqueios

- **Homologação real: NÃO realizada.** Nenhuma peça foi gerada com IA real. Não declarar como homologado.
- **Bloqueio 1:** a sessão na nuvem não alcança o servidor (Tailscale é privado) e nenhum computador estava conectado via Remote Control.
- **Bloqueio 2:** não há chave de IA na sessão.
  - Chave da Anthropic não pode ser segredo de rede; só variável de ambiente.
  - Chave do Gemini também não pode, porque usa o cabeçalho `x-goog-api-key`.
- **Repositório público:** o GitHub mostra o repositório como **público**, enquanto o `PROGRESSO.md` registrava "privado". Os documentos citam o IP e o nome do Tailscale. Avaliar se volta a ser privado.

## 9. Próximos passos

1. **No servidor**, criar a cópia de homologação. O script roda **de dentro da cópia**: nunca rode `scripts/homologacao.sh` dentro da pasta da produção.
   ```
   cd "<pasta da produção>/studio-visual-pro"
   git fetch origin claude/slides-pro-habilidades
   git worktree add ../svp-homologacao origin/claude/slides-pro-habilidades
   cd ../svp-homologacao
   COM_IA=1 bash scripts/homologacao.sh
   ```
   - O script instala as dependências na cópia, lê as chaves de IA da produção (`PROD_DIR`, padrão `../studio-visual-pro`) e grava na cópia só essas linhas, num `.env` próprio.
   - Usa banco e pastas próprios e sobe em `http://100.82.176.70:4180/`.
   - A produção, o `.env` original e o banco não são alterados.
   - Para atualizar depois: `cd ../svp-homologacao && git fetch origin && git checkout --detach origin/claude/slides-pro-habilidades`.
2. **Gerar o projeto Esperança Viva** com IA real (12 peças) e conferir o consumo na resposta (`consumo`, `tempos`).
3. **Avaliar cada peça:** identidade, hierarquia, tipografia, composição, texto, legibilidade, sofisticação, formato e consistência. Refinar em `/revisao`.
4. **Aprovação humana** em `/revisao`. Só depois sai o ZIP de entrega.
5. **Decidir o merge do PR #4.**

## 10. Retomar em outra conta do Claude

1. Na conta nova, conecte o GitHub com acesso a `emontanha40-tech/studio-visual-pro`.
2. Abra uma sessão com o repositório, selecione a branch **`claude/slides-pro-habilidades`** e peça para ler `docs/HANDOFF-SVP.md`, `PROGRESSO.md` e `AGENTS.md`.
3. Para executar no servidor (recomendado), conecte a pasta do projeto via **Remote Control**, no app Claude desktop do servidor (Configurações → Claude Code → Remote Control).
4. Os ambientes de nuvem ("studio-visual-pro", "planejamento-2027"), os artefatos (`claude.ai/artifact/...`) e as conversas **ficam na conta antiga**. Na conta nova:
   - recrie o ambiente, se precisar;
   - republique o artefato com `node tools/slides-pro-artifact/build.mjs` (ver `docs/SLIDES-PRO-ARTEFATO.md`).
5. Não refazer: motor, kit, QA, aprovação, medidor e script de homologação já estão prontos e testados. O próximo trabalho é a §9.
