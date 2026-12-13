# Repositório público: avaliação de risco e plano de mudança para privado

Data: 2026-12-08. Avaliação por nomes e padrões; nenhum valor de segredo foi lido ou exibido.

## Estado
- `emontanha40-tech/studio-visual-pro`: **público**, 0 forks, 0 estrelas, sem GitHub Pages (conferido pela API).

## Achados
- Nenhum `.env`, banco, chave ou certificado rastreado (só `.env.example`). `.gitignore` cobre `.env*`, `data/`, `acervo-local/`, `ops/estado/`, anexos e evidências.
- Padrões de chave (`sk-ant-…`, cabeçalho de chave privada) aparecem somente em `tests/ops.test.mjs`, como dados FICTÍCIOS do detector de segredos. Nenhum token real de link `/b/…` nem de provedor encontrado no histórico.
- Exposição de infraestrutura (não é segredo, mas ajuda um atacante): IP do Tailscale (`100.82.176.70`) em `STATUS_ATUAL.md`, `docs/HOMOLOGACAO-AWS-NUVEM.md`, `docs/HANDOFF-SVP.md` e `tests/server.test.mjs`; caminhos do servidor (`/home/ubuntu/workspaces/...`); portas e arquitetura do portal e do painel; texto da auditoria e das minutas LGPD.
- Conteúdo de negócio público: kit de design, regras de slides e método de trabalho (propriedade intelectual da Connect).
- O histórico do Git é público e baixável por qualquer pessoa enquanto o repositório estiver aberto: ele já pode ter sido clonado. Tornar privado não desfaz cópias existentes.

## Dependências e impactos de tornar privado
- Sessões de nuvem e o servidor continuam acessando pelo app do GitHub e pelo token já autorizado. O servidor que usa `git pull` precisa de credencial com acesso a repositório privado.
- Artefatos publicados e o link de homologação não dependem da visibilidade do repositório.
- Se houver CI/Actions ou integrações de terceiros por leitura anônima, deixam de funcionar (nenhuma conhecida).

## Recomendação
Tornar privado **antes** de qualquer exposição do portal. Não é necessário reescrever o histórico, pois não há segredo real; avaliar trocar o IP do Tailscale se o tailnet for compartilhado.

## Comando preparado (NÃO executado; exige confirmação específica do proprietário)
```
gh api -X PATCH repos/emontanha40-tech/studio-visual-pro -F private=true
```
Depois: conferir `gh api repos/emontanha40-tech/studio-visual-pro --jq .private` = `true`.

## Campos de LGPD a preencher (centralizados)
Razão social da Connect, CNPJ/número, endereço, e-mail de contato, nome e e-mail do encarregado (DPO), provedor de nuvem, referência legal. Pendentes em `docs/lgpd/*` e `portal/privacidade.html`; revisão jurídica obrigatória antes de qualquer cliente real.
