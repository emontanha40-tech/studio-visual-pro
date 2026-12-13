# Protocolo de orquestração (cloud ↔ servidor)

Limites reais: a sessão cloud só consegue ENVIAR mensagens à sessão do servidor (e ler o estado pelo Git); não lê a conversa dela nem executa comandos no Lightsail. Não existe, nesta ferramenta, canal oficial de coordenação automática além de mensagens e do repositório. Por isso o repositório é o quadro compartilhado:

1. **Fonte única:** `ops/quadro.json` (tarefas, dono, dependências, estado). Painel: `node scripts/ops-painel.mjs`.
2. **Execução:** a sessão do servidor pega tarefas com `dono: "servidor"` cujas dependências estão `concluido`, uma por vez (evita conflito), em ordem do quadro.
3. **Evidência:** ao terminar, grava `ops/evidencias/<ID>.md` (comandos, saídas curtas, versões, datas; NUNCA chaves, tokens, senhas, links com token) e muda o estado para `concluido` (ou `bloqueado` com o motivo).
4. **Evidências ficam no servidor, NUNCA no repositório** (o repositório é público e as evidências descrevem portas e serviços): `ops/estado/`, `ops/evidencias/` e `ops/aprovacoes/` estão no `.gitignore`. O operador acompanha tudo pelo painel operacional do servidor; a cloud só recebe, por mensagem curta, o resumo do que precisar de código.
5. **Antes e depois de cada intervenção:** `ss -ltnp` das portas 4173, 4180, 4181, 4183, 4195, 8787 e `systemctl is-active` dos serviços existentes; anexar a comparação à evidência. Qualquer mudança nas portas que não seja a 4195 ⇒ reverter e parar.
6. **Retomada:** tarefa interrompida volta a `pendente`; todo passo é idempotente (o instalador e os scripts podem ser repetidos). Se a sessão reiniciar, ler `ops/quadro.json` e continuar do primeiro `pendente` sem dependência aberta.
7. **Confirmações obrigatórias:** ações sensíveis (instalar pacotes, serviço, rede) seguem a regra de confirmação da própria sessão do servidor; ninguém contorna isso. As autorizações do proprietário ficam registradas na evidência (data e texto).
8. **Pendências humanas:** só aparecem no painel (links diretos quando existirem).
