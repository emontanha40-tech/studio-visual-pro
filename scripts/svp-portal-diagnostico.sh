#!/usr/bin/env bash
# Diagnóstico periódico do portal (somente leitura). Saída: linhas OK/ALERTA e JSON em /var/lib/svp-ops/relatorios/. Exit 1 se houver ALERTA.
# Nunca imprime segredos. Roda no timer semanal (deploy/svp-portal-diagnostico.timer) e sob demanda.
set -u
REL=${SVP_RELATORIOS:-/var/lib/svp-ops/relatorios}; mkdir -p "$REL" 2>/dev/null || REL=/tmp
AL=0; LINHAS=()
ok()   { echo "OK     $1"; LINHAS+=("\"OK: $1\""); }
alerta(){ echo "ALERTA $1"; LINHAS+=("\"ALERTA: $1\""); AL=1; }
systemctl is-active --quiet svp-portal.service && ok "serviço svp-portal ativo" || alerta "serviço svp-portal inativo"
H=$(grep -m1 '^SVP_PORTAL_HOST=' /etc/svp-portal.env 2>/dev/null | cut -d= -f2); H=${H:-127.0.0.1} # endereço interno do portal
curl -fsS --max-time 5 "http://$H:4195/saude" >/dev/null 2>&1 && ok "/saude responde" || alerta "/saude não responde"
# Escuta só em loopback (nunca pública)
if ss -ltn 2>/dev/null | grep -E '[:.]4195\s' | grep -vqE "127\.0\.0\.1:4195|\[::1\]:4195|${H//./\\.}:4195"; then alerta "porta 4195 escuta fora de loopback"; else ok "4195 só em loopback"; fi
# Permissões de arquivos sensíveis
for f in /etc/svp-portal.env /etc/svp-portal.backup-senha; do
  [ -e "$f" ] || { alerta "$f ausente"; continue; }
  m=$(stat -c %a "$f"); [ "$m" = 600 ] || [ "$m" = 640 ] && ok "$f modo $m" || alerta "$f modo $m (esperado 600)"
done
# Pasta dos pedidos: fechada para grupo e outros. Com o briefing público, só a conta da equipe (SVP) e a do portal entram (ACL).
ACL=$(getfacl -cp /var/lib/svp-portal 2>/dev/null)
if echo "$ACL" | grep -qx 'other::---' && echo "$ACL" | grep -qx 'group::---' && ! echo "$ACL" | grep -qE '^group:[^:]+:|^user:' ; then ok "dados fechados"
elif echo "$ACL" | grep -qx 'other::---' && echo "$ACL" | grep -qx 'group::---' && ! echo "$ACL" | grep -E '^(group:[^:]+:|user:[^:]+:)' | grep -qvE '^user:(ubuntu|svp-portal):'; then ok "dados fechados (equipe e portal)"
else alerta "/var/lib/svp-portal com acesso além da equipe e do portal"; fi
# Backup recente (< 36 h) e arquivos cifrados
ULT=$(ls -1t /var/backups/svp-portal/*.svpbk 2>/dev/null | head -1)
if [ -n "$ULT" ] && [ $(( $(date +%s) - $(stat -c %Y "$ULT") )) -lt 129600 ]; then ok "backup cifrado recente ($(basename "$ULT"))"; else alerta "sem backup cifrado nas últimas 36 h"; fi
# ClamAV e assinaturas (< 3 dias)
if command -v clamscan >/dev/null; then
  ok "clamscan $(clamscan --version | cut -d/ -f1)"
  D=$(ls -1t /var/lib/clamav/*.c[vl]d 2>/dev/null | head -1)
  if [ -n "$D" ] && [ $(( $(date +%s) - $(stat -c %Y "$D") )) -lt 259200 ]; then ok "assinaturas atualizadas"; else alerta "assinaturas do ClamAV com mais de 3 dias"; fi
else alerta "ClamAV não instalado"; fi
# Recursos
USO=$(df --output=pcent /var/lib 2>/dev/null | tail -1 | tr -dc 0-9); [ "${USO:-0}" -lt 85 ] && ok "disco ${USO}%" || alerta "disco ${USO}%"
# Serviços existentes não podem ter mudado: apenas registra o estado
for p in 4173 4180 4181 4183 8787; do ss -ltn 2>/dev/null | grep -q ":$p " && echo "INFO   porta $p em uso (não gerenciada aqui)" || echo "INFO   porta $p livre"; done
printf '{"em":"%s","alertas":%s,"itens":[%s]}\n' "$(date -u +%FT%TZ)" "$AL" "$(IFS=,; echo "${LINHAS[*]}")" > "$REL/diagnostico-$(date +%F).json"
exit $AL
