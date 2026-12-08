# Homologação sem Mac: nuvem e AWS Lightsail

Contexto (08/12/2026): o Mac do proprietário não existe mais. A produção está na AWS, o Dell é só interface e o iPhone é usado para consulta e criação. Este roteiro substitui o §9 do `HANDOFF-SVP.md` para esse cenário. As regras de custo e honestidade continuam as mesmas.

## Regras que não mudam
- Não fazer merge do PR #4 nem alterar a produção (porta 4173) ou o banco dela.
- Teto por geração: US$ 1,00 e 200 mil tokens. Sem chamadas pagas extras sem autorização.
- Nenhuma chave no Git, no chat ou em log. Resultado sem IA nunca é apresentado como real.

## Caminho 1: sessão na nuvem do Claude
1. Crie `ANTHROPIC_API_KEY` como variável de ambiente do ambiente na nuvem (menu do ambiente, Edit). Use chave dedicada, com limite de gasto baixo, revogável. Chave da Anthropic não pode ser segredo de rede.
2. Abra sessão nova nesse ambiente, na branch `claude/slides-pro-habilidades`.
3. Rode `COM_IA=1 SVP_CHROMIUM_PATH=/opt/pw-browsers/chromium bash scripts/homologacao.sh`. Sem Tailscale, o script escuta em `127.0.0.1:4180`.
4. As peças geradas e o relatório de consumo são publicados como página privada para ver no Dell e no iPhone. A aprovação com hash e o ZIP de entrega só valem no servidor.

## Caminho 2: Lightsail pelo SSH do Dell (PowerShell)
```
ssh -i <sua chave .pem> <usuario>@<IP do Lightsail>
cd <pasta do projeto no servidor>
git fetch origin claude/slides-pro-habilidades
git worktree add ../svp-homologacao origin/claude/slides-pro-habilidades
cd ../svp-homologacao
COM_IA=1 BIND_HOST=<IP privado ou do Tailscale> bash scripts/homologacao.sh
```
- Nunca rode o script dentro da pasta da produção.
- Sem `.env` de produção ao lado, a chave é lida de `ANTHROPIC_API_KEY` do ambiente do usuário.
- Para abrir no iPhone sem expor a porta, use Tailscale no Lightsail ou um túnel SSH (`ssh -L 4180:127.0.0.1:4180 ...`). Não abra a 4180 no firewall público.
- Atualizar depois: `git fetch origin && git checkout --detach origin/claude/slides-pro-habilidades`.

## Verificação
- `npm run check` e `SVP_CHROMIUM_PATH=<chromium> npm test` (172/172 em 08/12/2026).
- Depois da geração, registre `consumo` e `tempos` da resposta em `PROGRESSO.md`.
