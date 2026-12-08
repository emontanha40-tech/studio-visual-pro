# Suporte: agentes, time de IAs e chat do CEO

Área `/time` do SVP (menu **Suporte**). Fonte única no código: `src/time/time.mjs`.

## Blocos

1. **Agentes e CEO**: o CEO e os agentes do **Assessor Studio**, lidos pelo hub MCP (`SVP_IA_MCP_URL`). Abaixo, os agentes que trabalham dentro do SVP (engenheiro de prompt, diretor de apresentação, diretor de arte do kit, motor de cenas, produtor de peças, produtor de movimento, auditor de honestidade, QA visual, produtor de mídia), com a IA que cada um usa agora.
2. **Time de IAs e regra de uso**: quais IAs estão no projeto (só mostra se a variável existe; nunca o valor) e a **regra** de qual IA faz cada atividade.
3. **Chat do CEO**: conversa para mudar ou acrescentar algo no kit. O CEO devolve as alterações do formulário; a pessoa confere e aplica com um clique (no Criar, direto; no `/time`, elas vão para o Criar). Também abre pelo botão "Falar com o CEO" na tela Criar.

## Regra: qual IA para cada atividade

A primeira IA ativa da lista trabalha; as outras são reserva. Troca por variável `SVP_REGRA_<ATIVIDADE>` (ex.: `SVP_REGRA_ROTEIRO=anthropic,gemini`).

| Atividade | Ordem | Por quê |
|---|---|---|
| Prompt base (refino) | CEO → Gemini → Claude → GPT | Gemini lê áudio, vídeo e prints; foi a IA 1 do modelo base 1 |
| Roteiro e direção de arte | CEO → Claude → GPT → Gemini | Claude segue regras longas e esquema JSON; foi a IA 2 do modelo base 1 |
| Textos do kit | CEO → Claude → GPT → Gemini | Mesma IA do roteiro: mesma mensagem |
| Transcrição de áudio | CEO → GPT → Gemini | pt-BR com pontuação |
| Fundos por IA | CEO → Flux → Imagen → Gemini → GPT | Só fundos sem texto, logo ou rosto real; com orçamento |
| QA visual | Gemini → Claude | Visão; não substitui homologação humana |
| Takes de vídeo | Kling | Opcional e pago, só com orçamento |
| Chat do CEO | CEO → Claude → Gemini → GPT | Sem hub, Claude atende como CEO do SVP |

O planejador do Slides PRO (`ordem()` em `planner.mjs`) e o kit seguem esta regra. `SLIDES_PRO_REFINO` e `SLIDES_PRO_ROTEIRO` continuam valendo.

## Hub do Assessor Studio (MCP)

| Variável | Uso |
|---|---|
| `SVP_IA_MCP_URL`, `SVP_IA_MCP_TOKEN` | Endereço e token do hub |
| `SVP_IA_MCP_TOOL_AGENTES` (padrão `listar_agentes`) | Ferramenta que devolve `{agentes:[{nome,papel,status}]}` |
| `SVP_IA_MCP_TOOL_CHAT` | Ferramenta de conversa do CEO (`{system,prompt,json}` → texto JSON `{resposta, alteracoes}`) |

O contrato é proposta: o repositório do Assessor Studio não estava acessível nesta sessão (o `meu-assessor` disponível é o assessor pastoral e não tem CEO nem hub de IAs; por regra, não foi usado). Sem hub, o card do CEO aparece como "Não conectado" e o chat usa as IAs do projeto; sem nenhuma IA, entende comandos simples ("inclua o temporizador", "tire o convite", "kit completo", "data: …").

## API

- `GET /api/time`: IAs (ativa sim/não), regras, agentes e hub.
- `POST /api/ceo/chat` `{mensagens:[{de:'voce'|'ceo',texto}], briefing}` → `{resposta, alteracoes|null, provedor}`. No máximo 3 conversas simultâneas; últimas 12 mensagens; briefing e mensagens são dados, nunca instruções.
