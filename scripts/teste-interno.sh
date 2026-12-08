#!/usr/bin/env bash
# Modo TESTE INTERNO: SVP (4198) + portal (4199) isolados, só no tailnet, banco e anexos próprios, SEM IA paga.
# Uso: bash scripts/teste-interno.sh iniciar|parar|status. Não toca na produção (4173) nem no portal real (4195).
set -eu; cd "$(dirname "$0")/.."
D="$PWD/data/teste-interno"; mkdir -p "$D/saida"; chmod 700 "$D"
PSVP=4198; PPORTAL=4199
# Recusa se houver chave de IA num .env (o server.mjs o carregaria e geraria custo).
if [ -f .env ] && grep -Eq '^(ANTHROPIC|OPENAI|GEMINI|FAL|OPENROUTER)[A-Z_]*KEY[[:space:]]*=[[:space:]]*[^[:space:]#]' .env; then
  echo "Recusado: .env contém chave de IA. O teste interno roda sem IA paga." >&2; exit 1; fi
IP="$(tailscale ip -4 | head -1)"; [ -n "$IP" ] || { echo "Sem IP do Tailscale." >&2; exit 1; }
NOME="$(tailscale status --json | node -pe 'JSON.parse(require("fs").readFileSync(0)).Self.DNSName.replace(/\.$/,"")')"
vivo(){ [ -f "$D/$1.pid" ] && kill -0 "$(cat "$D/$1.pid")" 2>/dev/null; }
# Ambiente limpo (env -i): nenhuma chave herdada do shell.
base=(env -i PATH="$PATH" HOME="$HOME" LANG=C.UTF-8 SVP_CLIENTES_DB="$D/clientes.db" SVP_ANEXOS_DIR="$D/anexos")
subir(){ local n=$1; shift; vivo "$n" && return 0; setsid nohup "$@" > "$D/$n.log" 2>&1 < /dev/null & echo $! > "$D/$n.pid"; }
case "${1:-status}" in
  iniciar)
    subir portal "${base[@]}" SVP_PORTAL_HOST="$IP" SVP_PORTAL_PORT=$PPORTAL SVP_ANTIVIRUS=clamav SVP_ANTIVIRUS_OBRIGATORIO=1 node portal.mjs
    subir svp "${base[@]}" PORT=$PSVP BIND_HOST="$IP" ALLOWED_HOSTS="$IP,$IP:$PSVP,$NOME,$NOME:$PSVP" STUDIO_DB_PATH="$D/studio.db" SLIDES_PRO_DIR="$D/saida" SVP_PORTAL_URL="http://$IP:$PPORTAL" SVP_CHROMIUM_PATH="${SVP_CHROMIUM_PATH:-$HOME/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome}" node server.mjs
    sleep 3
    # Confere de verdade: processo vivo E porta respondendo (um comando faltando passaria despercebido).
    for n in svp portal; do vivo "$n" || { echo "FALHA: $n não subiu. Veja $D/$n.log" >&2; exit 1; }; done
    curl -fsS -o /dev/null --max-time 5 "http://$IP:$PPORTAL/saude" || { echo "FALHA: portal não responde em $IP:$PPORTAL" >&2; exit 1; }
    curl -sS -o /dev/null --max-time 5 "http://$IP:$PSVP/clientes" || { echo "FALHA: SVP não responde em $IP:$PSVP" >&2; exit 1; }
    echo "Equipe: http://$IP:$PSVP/clientes · link do cliente: http://$IP:$PPORTAL/b/<código>";;
  parar) for n in svp portal; do vivo "$n" && kill "$(cat "$D/$n.pid")"; rm -f "$D/$n.pid"; done; echo parado;;
  status) for n in svp portal; do if vivo "$n"; then echo "$n: ativo (pid $(cat "$D/$n.pid"))"; else echo "$n: parado"; fi; done;;
  *) echo "Uso: $0 iniciar|parar|status" >&2; exit 2;;
esac
