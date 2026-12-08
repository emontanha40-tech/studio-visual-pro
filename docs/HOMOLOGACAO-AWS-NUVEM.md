# Homologação sem Mac: Lightsail operado pelo Claude Code (Remote Control)

Contexto (08/12/2026): a produção está no AWS Lightsail `connect-projetos` (Ubuntu, Tailscale `100.82.176.70`). O Dell é só interface, o iPhone consulta. A operação passa a ser feita pelo Claude Code instalado no Lightsail, conectado por Remote Control, coordenado pela sessão na nuvem. Regra permanente: **executar → validar → corrigir → testar → documentar**.

## Regras que não mudam
- Produção (porta 4173), banco da produção e Agiliza-AI (4180) nunca são tocados. Homologação: porta **4183**, pasta `svp-homologacao` (git worktree), nunca `studio-visual-pro`.
- Orçamento: **US$ 2,00 no total** (razão acumulado) e US$ 1,00 e 200 mil tokens por geração.
- Nenhuma chave no Git, no chat, em log ou em argumento de processo. Resultado sem IA nunca é apresentado como real.

## Diagnóstico: por que os procedimentos manuais falharam
| Sintoma | Causa | Solução aplicada |
|---|---|---|
| Sessão na nuvem sem acesso ao servidor | Tailscale é privado; as pontes de pasta do Dell não são oferecidas a sessões na nuvem | Claude Code instalado no Lightsail + `/remote-control`; sessão na nuvem envia mensagens a ele |
| Sem ferramentas de navegador | Claude in Chrome não está conectado a esta sessão | Único passo humano: criar a chave no console da Anthropic |
| `Permission denied (publickey)` do Dell | Dell sem chave SSH; Lightsail exige a `.pem` | Terminal do navegador do Lightsail (sem chave no Dell) |
| Chave antiga da produção devolve HTTP 401 | Chave recusada pela Anthropic (formato correto: prefixo `sk-ant-`, 106 caracteres) | Chave nova e dedicada; a antiga nunca é reutilizada |
| Portas 4180 e 4181 ocupadas | Agiliza-AI escuta nelas (outro projeto) | Homologação na 4183 |
| Colar blocos longos com `read -s` | As linhas seguintes entram na fila do terminal e podem ser lidas como a chave | `scripts/svp-chave.sh` faz só isso, em um comando curto |
| Comando bloqueado em `git push` | Classificador de permissões do Claude Code | Autorização explícita do proprietário a cada envio |

## Controle de orçamento (src/slides-pro/ia.mjs)
- **Reserva prévia:** antes de cada chamada paga grava-se no razão (`data/orcamento-homologacao.jsonl`) uma reserva com o teto real da saída (`max_tokens`: 8000 no texto, 2000 na visão). A chamada que passaria de qualquer limite é bloqueada antes de sair.
- **Simultâneas:** as reservas em voo contam umas para as outras; o servidor também recusa duas gerações ao mesmo tempo (HTTP 429).
- **Falhas:** erro 4xx (exceto 408) devolve a reserva; timeout, queda de rede, 5xx ou resposta ilegível ficam **cobrados pelo valor reservado** (falha ambígua = cobrada). Reserva sem liquidação (processo caiu) continua contada.
- **Liquidação:** o uso real (`usage` da API) substitui a reserva.
- **Falha fechada:** razão ilegível bloqueia toda chamada paga. Sem preço configurado, o provedor não é chamado.
- **Cobertura:** a geração de apresentação e kit, o QA por visão e o chat do CEO passam pelo medidor. Com o orçamento total ativo, `/api/campaigns` (fila antiga de campanhas, que chama IA fora do medidor) responde 403. Os bilhetes usam UUID; os tokens em voo contam entrada e saída; a estimativa de entrada usa 1 token a cada 3 caracteres (português).
- **Tetos:** o de tokens reserva a entrada e a saída máxima da própria chamada; o de US$ 1,00 vale **por medidor** (cada refinamento e cada mensagem do chat abre um novo), e o total de US$ 2,00 vale para todos. `svp-hom.sh` remove do ambiente GEMINI, OPENAI, FAL e hub MCP.
- **Só a Anthropic na homologação:** Gemini e OpenAI não recebem limite de saída (a reserva não seria um teto real) e o Gemini cobra tokens de raciocínio fora da conta; por isso só a chave da Anthropic é carregada.
- **Limites conhecidos:** o razão protege um único processo do servidor; geração de imagem e transcrição de áudio não passam pelo medidor (desligadas na homologação). O limite do workspace da Anthropic (US$ 5) é a proteção final, e o consumo deve ser conferido no console.

## Procedimento automatizado (no Lightsail, em `svp-homologacao`)
1. **Única etapa humana, sem terminal:** `bash scripts/svp-hom.sh chave-web` (executado pelo Claude Code do servidor) sobe um formulário de uso único, só no IP do Tailscale (porta 4184, token aleatório, expira em 15 min); o proprietário abre o link no Dell ou no iPhone e cola a chave num campo mascarado. A chave é validada (só o HTTP aparece) e gravada como abaixo. Alternativa no terminal: `bash scripts/svp-chave.sh` (digita a chave, sem eco; ela é validada e gravada em `~/.config/svp/anthropic.key`, permissão 600, fora do repositório).
2. `bash scripts/svp-hom.sh iniciar`: valida a chave (HTTP 200), confere a porta 4183, sobe o servidor só com IA da cópia e mostra o orçamento.
3. `bash scripts/svp-hom.sh gerar`: gera o Esperança Viva (12 peças e apresentação) pelo mesmo caminho da tela, em uma só tentativa e sem o limite de 300 s do `fetch` (repetir duplicaria o custo); recusa o modo local; grava o relatório em `output/homologacao-relatorio/`.
4. `bash scripts/svp-hom.sh status` e `parar` (para só o PID da cópia, verificado pelo diretório).
5. Revisão e aprovação humana: `http://100.82.176.70:4183/revisao` (Dell e iPhone, mesma conta do Tailscale).

## Verificação
`npm run check` e `SVP_CHROMIUM_PATH=<chromium> npm test`.
