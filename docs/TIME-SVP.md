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

## IAs de imagem (2026-12-13)

A ordem vem de `ORDEM_IMAGEM`, em `src/slides-pro/ia.mjs`. A regra "imagem" do time lê dessa mesma lista, então a tela e o código não divergem.

| Id | IA | Modelo padrão | Liga com |
|---|---|---|---|
| `gemini` (Nano Banana) | Gemini Flash Image | `gemini-3.1-flash-image` (`SLIDES_PRO_IMAGEN_MODEL`) | `GEMINI_API_KEY` |
| `nano-banana-pro` | Gemini 3 Pro Image | `gemini-3-pro-image` (`SVP_NANO_BANANA_PRO_MODEL`) | `GEMINI_API_KEY`; `SVP_NANO_BANANA_PRO=0` desliga |
| `gpt-image` | OpenAI GPT Image | `gpt-image-2` (`SLIDES_PRO_OPENAI_IMAGE_MODEL`) | `OPENAI_API_KEY`; `SVP_GPT_IMAGE=0` desliga |

- **Ordem padrão:** hub → Nano Banana → Nano Banana Pro → GPT Image.
- **Qualidade "pro"** (arte-mãe das campanhas): hub → Nano Banana Pro → GPT Image → Nano Banana.
- **Trocar a ordem no servidor:** `SVP_REGRA_IMAGEM=nano-banana-pro,gpt-image,gemini`. São aceitos os apelidos `openai` e `nano-banana`.
- **Orçamento:** toda imagem passa pelo medidor, com preço por imagem em `SVP_PRECO_IMAGEM_<ID>`; por exemplo `SVP_PRECO_IMAGEM_NANO_BANANA_PRO`. Com teto em US$ ativo, IA sem preço configurado é pulada. Confira os preços no painel de cobrança da Google e da OpenAI antes de definir.
- **Guarda de imagem (`GUARDA_IMAGEM`):** vale para todas as IAs: sem texto, sem logo, sem QR Code e sem rosto identificável.

## Canva

- **O que funciona hoje:** o Canva funciona pelo conector do Claude (MCP), nas conversas com o Claude. Ali ele gera imagem, monta design e exporta em alta resolução.
- **No servidor do SVP:** não há ligação com o Canva. Na tela do time ele aparece como "não ligado".
- **Para ligar no servidor:**
  1. Criar uma integração no portal de desenvolvedores do Canva (Connect API), com OAuth.
  2. Guardar as credenciais só no servidor.
- **Limites da Connect API, pela documentação pública:**
  - não oferece remoção de fundo;
  - o preenchimento automático de modelos depende do plano.
- **Recorte de pessoa no SVP:** o caminho continua sendo `scripts/recortar-pessoa.py`, pelo recorte de estúdio ou importando o PNG do Canva com `--canva`.
