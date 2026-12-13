# Portal de briefing do cliente (proposta, não implementado)

Objetivo: profissionalizar a entrada de projetos. Hoje a geração é manual. O cliente recebe um **link personalizado**, faz o **cadastro padrão** e responde o **briefing**; a equipe da Connect vê tudo por cliente e por projeto e começa a trabalhar.

## Princípios
- O SVP continua **interno** (Tailscale). O portal é um **serviço separado e mínimo**, sem acesso ao motor, às peças, ao acervo ou às chaves de IA.
- Cliente e terceirizada **nunca** veem peças, kit, revisão, custos ou outros clientes.
- Sem login do cliente: a posse do link (token longo e aleatório, de uso por projeto, com validade) autoriza **apenas** preencher e reeditar o próprio briefing até a equipe fechar.
- Nada de pagamento ou nota fiscal aqui. Qualquer "enviado" na tela só aparece depois de gravado no banco.
- Briefing e anexos são dados não confiáveis (AGENTS.md): nunca viram instrução do motor sem revisão humana.

## Fluxo
1. Equipe cria o projeto no SVP (`/clientes`) → o sistema gera o link `…/b/<token>` e a mensagem pronta para WhatsApp.
2. Cliente abre o link no celular: **cadastro** (nome/igreja ou empresa, responsável, WhatsApp, e-mail, CNPJ/CPF opcional, cidade, redes, aceite de uso dos dados) + **briefing** em passos curtos (tema, público, data/local, tom, cores e logo, textos obrigatórios, referências, anexos).
3. Gravação: cliente → projetos → briefings versionados; status `novo → em análise → em produção → entregue`.
4. Equipe revisa o briefing no SVP, completa o que faltar e usa **"Gerar a partir do briefing"** (alimenta o fluxo atual do Slides PRO/kit).
5. Revisão e aprovação das peças seguem internas em `/revisao`; a entrega ao cliente é feita pela equipe.

## Modelo de dados (banco SQLite da Connect)
`clientes(id, nome, tipo, responsavel, whatsapp, email, documento?, cidade, aceite_lgpd_em, criado_em)` ·
`projetos(id, cliente_id, titulo, status, token_hash, token_expira_em, criado_em)` ·
`briefings(id, projeto_id, versao, dados_json, enviado_em)` ·
`anexos(id, briefing_id, nome, tipo, tamanho, caminho)` (fora de `public/`).
O token é guardado só como hash; a tela interna mostra o link uma vez e permite regenerar (invalida o anterior).

## Segurança (obrigatória antes de expor)
- Exposição pública só do portal (proxy reverso próprio ou rota isolada), nunca da porta do SVP.
- Limite de tamanho e de tipos de anexo, antivírus/varredura, limite de requisições por IP e por token, CSRF, cabeçalhos CSP, sem eco de dados no HTML sem escape.
- Token longo (≥128 bits), expiração e revogação; resposta idêntica para token inválido ou expirado.
- LGPD: texto de aceite, finalidade, retenção e exclusão sob pedido; backup restaurável do banco antes do primeiro cliente real.
- Auditoria independente de segurança antes de uso com clientes (AGENTS.md).

## Fatias propostas (uma por vez, cada uma com testes)
1. Modelo de dados + API interna `/api/clientes` e `/api/projetos` (sem portal público) + tela `/clientes` para a equipe.
2. Geração/regeneração de link, página de briefing do cliente (`/b/<token>`) em servidor separado, gravação versionada.
3. Botão "Gerar a partir do briefing" ligando ao Slides PRO/kit.
4. Anexos com validações e varredura.
5. Exposição pública controlada + auditoria + backup testado.

Pendências de decisão: domínio/endereço público do portal; campos exatos do cadastro e do briefing padrão; política de retenção de dados.

## Estado (08/12/2026) e antivírus
Fatias 1 a 4 implementadas (cadastro interno, link e página do cliente em serviço separado, preenchimento da geração, anexos). Falta a fatia 5 (exposição pública, backup testado, auditoria).

**Varredura de anexos (decisão do proprietário: usar os agentes de segurança do MCP se ajudarem; senão, antivírus ou um agente próprio).**
- Implementado: motor ClamAV por processo filho (`SVP_ANTIVIRUS=clamav`, ou qualquer comando compatível em `SVP_ANTIVIRUS_CMD`; saída 0 = limpo, 1 = achou algo). Cada arquivo recebe `limpo`, `infectado` ou `nao_verificado`.
- Infectado: o arquivo é apagado, o cliente é avisado, o registro fica como prova e nada é entregue. Não verificado: a equipe vê o aviso na lista. Com `SVP_ANTIVIRUS_OBRIGATORIO=1` (recomendado na exposição pública) o portal recusa o envio se não houver antivírus ou se ele falhar.
- Agentes de segurança do MCP: **ainda não integrados**. Dependem do levantamento read-only do Assessor-Studio (aguardando confirmação do proprietário na sessão do servidor). Se existirem, entram como segunda opinião sobre o mesmo arquivo; não substituem o ClamAV, que roda local e sem enviar o arquivo do cliente a terceiros.
- Falta no servidor: instalar o ClamAV e manter as assinaturas atualizadas (`freshclam`). Nada disso foi feito nesta sessão.
