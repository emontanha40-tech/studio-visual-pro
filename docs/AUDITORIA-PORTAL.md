# Checklist de auditoria de segurança do portal (auditoria independente — NÃO realizada)

Autoauditoria da equipe de desenvolvimento não substitui auditoria independente (AGENTS.md). Este arquivo é o escopo a entregar ao auditor e o que já foi verificado por testes automatizados.

| Área | Verificação | Evidência atual |
|---|---|---|
| Autorização do link | token 256 bits, só hash no banco, expira (máx. 90 dias), revoga, novo invalida o anterior, resposta igual para inválido/expirado/revogado | `tests/clientes.test.mjs` |
| Isolamento | cliente não vê outros clientes/projetos; portal não serve rotas do SVP; documento (CNPJ/CPF) nunca devolvido | testes de portal |
| Abuso | limite por IP, por tentativas inválidas, por gravação/envio por link, 3 uploads simultâneos, corpo máx. 32 KB (JSON) e 40 MB (arquivo) | testes de limite |
| Upload | magic bytes (PNG/JPEG/WebP/PDF), SVG/executável recusados, nome aleatório em disco fora de `public/`, download como anexo com `nosniff` e CSP sandbox, antivírus ClamAV (infectado apagado) | testes de anexos/varredura |
| Injeção/XSS | todo texto do cliente via `textContent`; CSP `default-src 'none'`; sem eval | fumaça no Chromium |
| LGPD | aceite obrigatório, exclusão de cliente/projeto com arquivos, backup cifrado fora do repositório | pendente: política de retenção e texto jurídico |
| Backup | cópia consistente + restauração temporária + hashes | `scripts/svp-backup.mjs`; falta rotina agendada e destino cifrado |
| Infra | portas internas fechadas à internet, usuário sem privilégios, sem chaves de IA no serviço, HTTPS/HSTS | pendente (runbook em `docs/PORTAL-EXPOSICAO.md`) |
| Pontos a pedir ao auditor | CSRF no POST do link (token na URL), enumeração de links por força bruta, comportamento atrás do proxy escolhido, PDFs maliciosos que o ClamAV não detecta, retenção/expurgo automático | — |

Limitações conhecidas: sem login do cliente (quem tem o link edita); antivírus não detecta tudo; rotas internas `/api/clientes` sem login (rede privada, decisão do proprietário).

## Autoauditoria técnica executada (08/12/2026)
`node scripts/auditoria-portal.mjs` (também roda na suíte): 30/30 controles — rotas fora do escopo (12 caminhos, incluindo `.env`, `package.json`, código e banco) devolvem 404; path traversal; cabeçalhos (CSP, nosniff, no-referrer, no-store, noindex, frame-ancestors); link inexistente = malformado; XSS armazenado como texto; JSON grande/ inválido; DELETE; executável e SVG recusados; sem documento/hash na resposta; força bruta de links (429); smuggling CL+TE.
**Defeito encontrado e corrigido nesta rodada:** envio de JSON acima do limite derrubava a conexão sem a resposta 413 (a mesma classe do arquivo grande). Corrigido em `portal.mjs` (`corpo`), com a conexão fechada só depois de responder.
Outras melhorias da rodada: portal isolado do banco de kits (`SVP_CLIENTES_DB` próprio) e sem dependência do restante do SVP (roda só com `portal.mjs`, `portal/`, `src/clientes/`); varredura de antivírus em fila (uma por vez, 120 s); versão do texto aceito registrada com cada consentimento; backup cifrado AES-256-GCM com prova de restauração a partir do arquivo cifrado; expurgo por retenção (simulação por padrão).
**Não coberto (para o auditor independente):** testes de carga/DoS, configuração real do Cloudflare/WAF, hardening do host, varredura de dependências (o portal não usa pacotes externos), revisão jurídica.
