#!/usr/bin/env bash
# Monitor do portal: se /saude falhar duas vezes seguidas, reinicia SOMENTE o serviço do portal e registra no journal.
set -u
H=$(grep -m1 '^SVP_PORTAL_HOST=' /etc/svp-portal.env 2>/dev/null | cut -d= -f2)
URL="http://${H:-127.0.0.1}:${SVP_PORTAL_PORT:-4195}/saude"
ok() { curl -fsS --max-time 5 "$URL" >/dev/null 2>&1; }
ok && exit 0
sleep 5
ok && exit 0
logger -t svp-portal-saude "falha em $URL; reiniciando svp-portal.service"
systemctl restart svp-portal.service
