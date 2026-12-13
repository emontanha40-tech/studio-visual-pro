#!/usr/bin/env bash
# Instala o portal de briefing como serviço ISOLADO (usuário próprio, 127.0.0.1:4195, reinício automático, monitoramento,
# backup cifrado diário e expurgo mensal em modo simulação). NÃO toca no SVP (4173), na homologação, no Agiliza-AI, no Assessor
# Studio, no firewall nem na Cloudflare; NÃO expõe nada à internet. Idempotente. Precisa de root.
# Uso: sudo bash scripts/svp-portal-instalar.sh            (aplica)
#      DRY_RUN=1 bash scripts/svp-portal-instalar.sh        (só mostra o que faria)
set -euo pipefail
ORIGEM="$(cd "$(dirname "$0")/.." && pwd -P)"
DESTINO=/opt/svp-portal
DADOS=/var/lib/svp-portal
COFRE=/var/backups/svp-portal            # destino do backup cifrado (trocar por disco/bucket externo quando houver)
ENV=/etc/svp-portal.env
run() { if [ "${DRY_RUN:-0}" = 1 ]; then echo "[dry-run] $*"; else eval "$*"; fi; }
[ "${DRY_RUN:-0}" = 1 ] || [ "$(id -u)" = 0 ] || { echo "Execute como root (sudo)."; exit 1; }
case "$ORIGEM" in /home/*/workspaces/Projetos/maquina-edicao-ia/studio-visual-pro) echo "Rode a partir de um worktree/cópia da branch, nunca da pasta de produção."; exit 1;; esac
NODE="$(command -v node)"; [ -n "$NODE" ] || { echo "node não encontrado"; exit 1; }
id svp-portal >/dev/null 2>&1 || run "useradd --system --home $DADOS --shell /usr/sbin/nologin svp-portal"
run "install -d -m 0750 -o svp-portal -g svp-portal $DESTINO"
run "install -d -m 0700 -o svp-portal -g svp-portal $DADOS $DADOS/anexos-clientes $COFRE"
# Só o necessário ao portal (sem acervo, sem chaves, sem dados do SVP).
run "rsync -a --delete --include='portal.mjs' --include='portal/***' --include='package.json' --include='src/' --include='src/clientes/***' --include='scripts/' --include='scripts/svp-backup.mjs' --include='scripts/svp-backup-chave.mjs' --include='scripts/ops.mjs' --include='scripts/ops-painel-servidor.mjs' --include='packages/' --include='packages/ops-core/***' --include='ops/' --include='ops/quadro.json' --include='ops/custos.json' --include='ops/config.json' --include='scripts/svp-expurgo.mjs' --exclude='*' '$ORIGEM/' '$DESTINO/'"
run "chown -R svp-portal:svp-portal $DESTINO"
if [ ! -f "$ENV" ]; then
  run "umask 077; cat > $ENV <<'EOF'
SVP_PORTAL_HOST=127.0.0.1
SVP_PORTAL_PORT=4195
SVP_CLIENTES_DB=$DADOS/clientes.db
SVP_ANEXOS_DIR=$DADOS/anexos-clientes
SVP_PORTAL_TRUST_PROXY=1
# Preencha ao definir o domínio (liga HSTS e gera os links):
# SVP_PORTAL_URL=https://briefing.exemplo.com.br
# Antivírus (depois de instalar clamav): SVP_ANTIVIRUS=clamav e SVP_ANTIVIRUS_OBRIGATORIO=1
# Backup: a chave é gerada por: node scripts/svp-backup-chave.mjs gerar /etc/svp-portal.backup-senha (600; valor nunca exibido)
EOF"
fi
# Painel operacional (leitura no tailnet/loopback; decisões exigem senha). Estado em /var/lib/svp-ops (não vai ao Git).
OPSD=/var/lib/svp-ops
# Usuário PRÓPRIO do painel (separado do portal, que um dia ficará público): o portal não lê tarefas nem o hash da senha do painel.
id svp-ops >/dev/null 2>&1 || run "useradd --system --home $OPSD --shell /usr/sbin/nologin svp-ops"
getent group svp-chave >/dev/null 2>&1 || run "groupadd --system svp-chave"
run "usermod -aG svp-chave svp-ops && usermod -aG svp-chave svp-portal"
run "install -d -m 0750 -o svp-ops -g svp-ops $OPSD $OPSD/relatorios"
# O painel só LISTA o cofre (arquivos já cifrados): grupo svp-ops com leitura, sem acesso ao banco nem aos anexos do portal.
run "chgrp svp-ops $COFRE && chmod 0750 $COFRE"
run "install -m 0640 -o svp-ops -g svp-ops '$ORIGEM/ops/quadro.json' $OPSD/quadro.json"
run "install -m 0640 -o svp-ops -g svp-ops '$ORIGEM/ops/custos.json' $OPSD/custos.json"
run "node -e \"const c=JSON.parse(require('fs').readFileSync('$ORIGEM/ops/config.json','utf8'));c.dir='$OPSD';c.senhaPainel='$OPSD/painel-senha.json';c.backups.recuperacao='$OPSD/chave-backup-recuperacao.enc';c.custosIA=null;require('fs').writeFileSync('$OPSD/config.json',JSON.stringify(c,null,2))\" && chown svp-ops:svp-ops $OPSD/config.json"
if [ ! -f /etc/svp-ops.env ]; then
  TS="$(tailscale ip -4 2>/dev/null | head -1 || true)"
  run "umask 077; printf 'OPS_HOST=%s\nOPS_PORT=4197\nOPS_CONFIG=$OPSD/config.json\n' '${TS:-127.0.0.1}' > /etc/svp-ops.env"
fi
run "install -m 0644 '$ORIGEM/deploy/svp-ops-painel.service' /etc/systemd/system/svp-ops-painel.service"
run "install -m 0644 '$ORIGEM/deploy/svp-portal.service' /etc/systemd/system/svp-portal.service"
run "install -m 0644 '$ORIGEM/deploy/svp-portal-saude.service' /etc/systemd/system/svp-portal-saude.service"
run "install -m 0644 '$ORIGEM/deploy/svp-portal-saude.timer' /etc/systemd/system/svp-portal-saude.timer"
run "install -m 0644 '$ORIGEM/deploy/svp-portal-backup.service' /etc/systemd/system/svp-portal-backup.service"
run "install -m 0644 '$ORIGEM/deploy/svp-portal-backup.timer' /etc/systemd/system/svp-portal-backup.timer"
run "install -m 0755 '$ORIGEM/scripts/svp-portal-saude.sh' /usr/local/bin/svp-portal-saude"
run "install -m 0755 '$ORIGEM/scripts/svp-portal-diagnostico.sh' /usr/local/bin/svp-portal-diagnostico"
run "install -m 0644 '$ORIGEM/deploy/svp-portal-diagnostico.service' /etc/systemd/system/svp-portal-diagnostico.service"
run "install -m 0644 '$ORIGEM/deploy/svp-portal-diagnostico.timer' /etc/systemd/system/svp-portal-diagnostico.timer"
run "systemctl daemon-reload"
run "systemctl enable --now svp-portal.service svp-portal-saude.timer svp-portal-diagnostico.timer svp-ops-painel.service"
# Gera a chave do backup se não existir (valor NUNCA exibido) e liga o timer. A cópia de recuperação cifrada é passo humano (BKP-2).
[ -f /etc/svp-portal.backup-senha ] || run "node '$DESTINO/scripts/svp-backup-chave.mjs' gerar /etc/svp-portal.backup-senha && chown svp-portal:svp-chave /etc/svp-portal.backup-senha && chmod 0640 /etc/svp-portal.backup-senha"
if [ -f /etc/svp-portal.backup-senha ] || [ "${DRY_RUN:-0}" = 1 ]; then run "systemctl enable --now svp-portal-backup.timer"; else echo "Backup cifrado NÃO ativado: crie /etc/svp-portal.backup-senha (600, dono svp-portal, ≥16 caracteres) e rode: systemctl enable --now svp-portal-backup.timer"; fi
echo "Painel operacional: veja o link de configuração da senha com: journalctl -u svp-ops-painel -n 20 --no-pager | grep 'Link de configuração' (uso único; repasse ao dono)."
echo "Portal local em http://127.0.0.1:4195/saude (nenhuma exposição pública foi feita)."
