# Política de Retenção e Exclusão de Dados — Connect / SVP
**MINUTA — prazos são PROPOSTAS do desenvolvimento; o proprietário e o jurídico decidem.** Implementação técnica já existente indicada em cada linha.

| Dado | Prazo proposto | Como é apagado | Implementado |
|---|---|---|---|
| Link de briefing | até 30 dias (máx. 90) ou revogação | expira sozinho; botão "Revogar link" | sim |
| Briefing e arquivos de projeto `entregue`/`arquivado` | 24 meses após a última atualização | `node scripts/svp-expurgo.mjs --meses 24 --aplicar` (padrão é simulação) | sim (agendar) |
| Cliente sem projetos e sem atividade | 24 meses | mesmo script | sim |
| Pedido de exclusão do titular | em até [15] dias | botões "Excluir projeto/cliente" em `/clientes` (apaga banco **e** arquivos) | sim |
| Arquivo infectado | imediato | apagado na varredura; fica só o registro | sim |
| Backups cifrados | 14 cópias diárias | retenção automática do `svp-backup.mjs cifrado` | sim |
| Dados em backups após exclusão | saem do ciclo de backup em até 14 dias | rotação | sim (informar ao titular) |
| Documentos fiscais/contratuais | prazo legal ([5] anos; confirmar com contador) | fora do SVP | não se aplica |
| Registros de acesso/IP | não são gravados pelo portal em arquivo; logs do proxy/Cloudflare seguem a política do provedor | — | verificar no proxy |

Regras: (1) exclusão a pedido prevalece sobre o prazo; (2) projeto em produção não é expurgado; (3) antes de `--aplicar`, rodar a simulação e conferir a lista; (4) o resultado do expurgo e dos pedidos de exclusão é registrado no PROGRESSO/relatório operacional, sem dados pessoais; (5) o consentimento guarda data e versão do texto aceito.

## Atendimento ao titular (roteiro)
1. Confirmar identidade pelo contato já cadastrado. 2. Localizar em `/clientes`. 3. Acesso/correção/portabilidade: exportar o cadastro e o briefing; corrigir pela equipe. 4. Exclusão: "Excluir cliente" (irreversível) e registrar a data. 5. Responder no prazo.
