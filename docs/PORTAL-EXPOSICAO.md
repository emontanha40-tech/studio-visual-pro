# Exposição pública do portal de briefing (runbook — NADA disto foi executado)

Só o portal (`portal.mjs`) pode ficar público. O SVP (4173), a homologação (4183), o Agiliza-AI e o Assessor Studio **nunca**. Cada passo abaixo exige autorização do proprietário e deve ser feito pela sessão do servidor, com backup antes.

## Pré-requisitos (bloqueiam a exposição)
1. Domínio/subdomínio definido pelo proprietário (ex.: `briefing.<domínio da Connect>`).
2. ClamAV instalado e atualizado (`freshclam`), com `SVP_ANTIVIRUS=clamav` e `SVP_ANTIVIRUS_OBRIGATORIO=1`.
3. Backup testado: `node scripts/svp-backup.mjs backup <destino privado e cifrado>` termina com "restauração testada: sim"; rotina diária e teste de restauração mensal.
4. Auditoria independente de segurança concluída (`docs/AUDITORIA-PORTAL.md`).
5. Banco do portal em local próprio (`SVP_CLIENTES_DB`) com permissão 700 na pasta e 600 nos arquivos; nunca o banco de homologação.

## Variáveis do serviço do portal
```
SVP_PORTAL_HOST=127.0.0.1        # só o proxy/túnel alcança
SVP_PORTAL_PORT=4195
SVP_PORTAL_URL=https://briefing.exemplo.com.br   # liga HSTS e dá o endereço dos links
SVP_PORTAL_TRUST_PROXY=1         # limite de taxa por cliente atrás do proxy
SVP_ANTIVIRUS=clamav
SVP_ANTIVIRUS_OBRIGATORIO=1
SVP_CLIENTES_DB=/var/lib/svp-portal/clientes.db   # banco SÓ de clientes (o portal nunca toca o histórico de kits)
```
O servidor interno do SVP usa o MESMO `SVP_CLIENTES_DB` (para a equipe ver os briefings) e `SVP_PORTAL_URL` (para gerar links).

## Opção A — Cloudflare Tunnel (sem abrir porta no Lightsail; recomendada)
`cloudflared` com ingress `briefing.exemplo.com.br → http://127.0.0.1:4195` e regra final `http_status:404`. Nenhuma regra de firewall nova. Ligar WAF/limite de taxa no painel da Cloudflare.

## Opção B — Caddy no próprio Lightsail
```
briefing.exemplo.com.br {
  reverse_proxy 127.0.0.1:4195
  request_body { max_size 41MB }
}
```
Exige abrir 80/443 no firewall do Lightsail (decisão do proprietário). A 4195 continua fechada ao mundo.

## Serviço (systemd, exemplo)
```
[Unit]
Description=SVP portal de briefing
After=network.target
[Service]
User=svp-portal
WorkingDirectory=/opt/svp-portal
EnvironmentFile=/etc/svp-portal.env
ExecStart=/usr/bin/node portal.mjs
Restart=on-failure
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/svp-portal
PrivateTmp=true
[Install]
WantedBy=multi-user.target
```
Usuário sem privilégios, sem acesso às chaves de IA (`/etc/svp-portal.env` só com as variáveis acima).

## Verificação depois de ligar (smoke test real)
- `GET /saude` → 200; `GET /clientes`, `/api/clientes`, `/` → 404 (o portal não serve o SVP).
- Link válido abre; link inválido/expirado/revogado → mesma mensagem; envio de arquivo falso (executável com extensão .png) → 415; arquivo de teste EICAR → 422.
- Cabeçalhos: `content-security-policy`, `strict-transport-security`, `x-robots-tag: noindex`.
- Da internet, as portas 4173, 4180, 4181, 4183 e 8787 do Lightsail não respondem.

## Reversão
Desligar o túnel/proxy (`systemctl stop`), revogar links ativos (botão "Revogar link" ou `UPDATE projetos SET token_hash=NULL`), manter o backup. Nenhum dado do SVP é afetado.

## Decisão (08/12/2026): Cloudflare Tunnel
Escolhido pelo proprietário. Modelos prontos em `deploy/cloudflared-config.yml.example` e `deploy/svp-portal.service.example` (nenhum ativo). Ordem de execução, cada passo com autorização expressa:
1. Proprietário informa o domínio e confirma que ele está na Cloudflare (DNS).
2. Proprietário faz a autenticação do `cloudflared` na conta Cloudflare (`cloudflared tunnel login` abre um endereço que só ele pode autorizar; nenhuma sessão automática consegue fazer isso).
3. Instalar `cloudflared`, criar o túnel e o registro DNS do subdomínio, só com o ingress do portal.
4. Usuário `svp-portal`, pasta de dados 700, `/etc/svp-portal.env` (sem chaves de IA), serviço do portal em 127.0.0.1:4195.
5. Smoke test da seção acima e só então enviar o primeiro link a um cliente real.
Itens 3 a 5 só depois dos pré-requisitos (ClamAV ligado, backup agendado e testado, auditoria independente).

## Automação pronta (não executada no servidor)
`sudo bash scripts/svp-portal-instalar.sh` (use `DRY_RUN=1` para só listar): cria o usuário `svp-portal`, copia SÓ o necessário para `/opt/svp-portal`, cria `/var/lib/svp-portal` (700) e o arquivo de ambiente, instala o serviço com `Restart=always`, limites de memória e endurecimento do systemd, um monitor a cada minuto (`svp-portal-saude`: 2 falhas de `/saude` ⇒ reinicia só o portal) e o backup cifrado diário às 03:17 (só ativa quando existir `/etc/svp-portal.backup-senha`). Não mexe no SVP, na homologação, no Agiliza-AI, no Assessor Studio, no firewall nem na Cloudflare; não expõe nada.
Retenção: agendar `node scripts/svp-expurgo.mjs --meses 24` primeiro em simulação; só aplicar com decisão humana.
