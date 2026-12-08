# MAPA — Studio Visual Pro

**Resumo:** motor interno da Connect que gera apresentação (PPTX + web animada) e kit visual (feed, story, WhatsApp, impressos, telão, teaser) a partir de um briefing. Uso interno, sem login, sem exposição pública.
**Raiz isolada:** `/home/ubuntu/workspaces/Projetos/maquina-edicao-ia/studio-visual-pro` (servidor); este repositório é a cópia de desenvolvimento.

## Estrutura de pastas
- `server.mjs`: servidor do painel e das APIs (porta 4173 produção; 4198 teste interno).
- `portal.mjs`, `portal/`: portal de briefing do cliente (serviço separado, 4195/4199; NÃO exposto).
- `src/slides-pro/`: motor de apresentação, IA multiprovedor com orçamento (`ia.mjs`), modelos de referência (`referencia.mjs`).
- `src/kit/`: catálogo de peças, render SVG/PNG/PDF, impressos, teaser, movimento, QA visual.
- `src/clientes/`: clientes, projetos, anexos, varredura, backup.
- `src/time/`: time de IAs, regras por atividade, chat do CEO (modo local).
- `packages/ops-core/`, `ops/`, `scripts/ops*.mjs`: fila, aprovações e painel operacional.
- `public/`: telas (`/`, `/kit`, `/revisao`, `/time`, `/clientes`, `/estilo`).
- `docs/`: decisões e regras; `tests/`: suíte (`npm test`); `deploy/`, `scripts/`: instaladores e homologação.
- `acervo-local/`: acervo comprado, fora do Git (sem backup separado confirmado).

## Arquivos-chave
`README.md`, `AGENTS.md`, `STATUS_ATUAL.md`, `PROGRESSO.md`, `docs/TIME-SVP.md`, `docs/AUDITORIA-MOTOR.md`, `docs/MODELOS-REFERENCIA.md`, `docs/HANDOFF-SVP.md`.

## Regra de contexto isolado
- Trabalhe estritamente neste projeto. Leia `MAPA.md` e `STATUS_ATUAL.md` primeiro.
- Regras de engenharia: `docs/REGRAS_ENGENHEIRO_SENIOR.md` e `docs/REGRAS_ENGENHEIRO.md` (fonte: repositório `Assessor-Programacao`).
- Só consulte outro projeto se o proprietário pedir explicitamente.
