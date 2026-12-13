#!/usr/bin/env bash
# Modo TESTE INTERNO (COM_IA=1 liga IAs com teto, lendo /etc/svp-ia.env): SVP (4198) + portal (4199) isolados, só no tailnet, banco e anexos próprios, SEM IA paga.
# Uso: bash scripts/teste-interno.sh iniciar|parar|status. Não toca na produção (4173) nem no portal real (4195).
set -eu; cd "$(dirname "$0")/.."
D="$PWD/data/teste-interno"; mkdir -p "$D/saida"; chmod 700 "$D"
PSVP=4198; PPORTAL=4199
# Recusa se houver chave de IA num .env (o server.mjs o carregaria e geraria custo).
if [ "${COM_IA:-0}" != 1 ] && [ -f .env ] && grep -Eq '^(ANTHROPIC|OPENAI|GEMINI|FAL|OPENROUTER)[A-Z_]*KEY[[:space:]]*=[[:space:]]*[^[:space:]#]' .env; then
  echo "Recusado: .env contém chave de IA. O teste interno roda sem IA paga." >&2; exit 1; fi
IP="$(tailscale ip -4 | head -1)"; [ -n "$IP" ] || { echo "Sem IP do Tailscale." >&2; exit 1; }
NOME="$(tailscale status --json | node -pe 'JSON.parse(require("fs").readFileSync(0)).Self.DNSName.replace(/\.$/,"")')"
vivo(){ [ -f "$D/$1.pid" ] && kill -0 "$(cat "$D/$1.pid")" 2>/dev/null; }
# Ambiente limpo (env -i): nenhuma chave herdada do shell.
base=(env -i PATH="$PATH" HOME="$HOME" LANG=C.UTF-8 SVP_CLIENTES_DB="$D/clientes.db" SVP_ANEXOS_DIR="$D/anexos")
# COM_IA=1: liga IAs/MCP SÓ nesta instância de teste, lendo um arquivo que o DONO cria no servidor (modo 600; nunca no Git):
#   /etc/svp-ia.env  (ANTHROPIC_API_KEY=… GEMINI_API_KEY=… OPENAI_API_KEY=… SVP_IA_MCP_URL=… SVP_IA_MCP_TOKEN=… SVP_ORCAMENTO_TOTAL_USD=… etc.)
# Só variáveis de uma lista permitida são repassadas; os valores nunca são impressos. Teto padrão: US$ 1,00 (razão próprio do teste).
IA=()
if [ "${COM_IA:-0}" = 1 ]; then
  F="${SVP_IA_ENV:-/etc/svp-ia.env}"
  [ -f "$F" ] || { echo "COM_IA=1 exige $F (modo 600) criado pelo dono." >&2; exit 1; }
  [ "$(stat -c %a "$F")" = 600 ] || { echo "$F precisa estar com modo 600." >&2; exit 1; }
  while IFS= read -r l; do
    case "$l" in ANTHROPIC_API_KEY=*|GEMINI_API_KEY=*|OPENAI_API_KEY=*|FAL_KEY=*|PEXELS_API_KEY=*|SVP_IA_MCP_URL=*|SVP_IA_MCP_TOKEN=*|SVP_IA_MCP_TOOL_*=*|SVP_PRECO_*=*|SVP_ORCAMENTO_*=*|SVP_REGRA_*=*|SLIDES_PRO_*=*|SVP_QA_*=*) IA+=("$l");; esac
  done < "$F"
  tem(){ case " ${IA[*]:-} " in *" $1="*) return 0;; esac; return 1; }
  tem SVP_ORCAMENTO_TOTAL_USD || IA+=("SVP_ORCAMENTO_TOTAL_USD=1.00")   # teto total do teste (US$)
  tem SVP_ORCAMENTO_USD || IA+=("SVP_ORCAMENTO_USD=1.00")               # teto por geração (US$)
  # Com teto em US$, provedor sem preço NÃO é chamado. Padrão da Anthropic (US$/milhão de tokens: 2 entrada, 10 saída, como em homologacao.sh; confirme no painel do provedor).
  if tem ANTHROPIC_API_KEY && ! tem SVP_PRECO_ANTHROPIC_IN; then IA+=("SVP_PRECO_ANTHROPIC_IN=2" "SVP_PRECO_ANTHROPIC_OUT=10"); fi
  for P in ANTHROPIC GEMINI OPENAI FAL; do
    if { tem "${P}_API_KEY" || tem "${P}_KEY"; } && ! tem "SVP_PRECO_${P}_IN" && [ "$P" != ANTHROPIC ]; then
      echo "Aviso: $P tem chave mas sem preço (SVP_PRECO_${P}_IN/_OUT em $F): com teto em US\$ ele NÃO será chamado." >&2
    fi
  done
  IA+=("SVP_LEDGER_PATH=$D/orcamento-ia.jsonl")
fi
subir(){ local n=$1; shift; vivo "$n" && return 0; setsid nohup "$@" > "$D/$n.log" 2>&1 < /dev/null & echo $! > "$D/$n.pid"; }
case "${1:-status}" in
  iniciar)
    subir portal "${base[@]}" SVP_PORTAL_HOST="$IP" SVP_PORTAL_PORT=$PPORTAL SVP_ANTIVIRUS=clamav SVP_ANTIVIRUS_OBRIGATORIO=1 node portal.mjs
    subir svp "${base[@]}" PORT=$PSVP BIND_HOST="$IP" ALLOWED_HOSTS="$IP,$IP:$PSVP,$NOME,$NOME:$PSVP" STUDIO_DB_PATH="$D/studio.db" SLIDES_PRO_DIR="$D/saida" SVP_PORTAL_URL="http://$IP:$PPORTAL" SVP_CHROMIUM_PATH="${SVP_CHROMIUM_PATH:-$HOME/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome}" ${IA[@]+"${IA[@]}"} node server.mjs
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
