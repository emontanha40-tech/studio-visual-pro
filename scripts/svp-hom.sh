#!/usr/bin/env bash
# Operação da homologação do SVP, sem intervenção manual além da chave (scripts/svp-chave.sh).
# Uso: bash scripts/svp-hom.sh chave-web | iniciar | validar | status | gerar | parar
# Roda SÓ na cópia de homologação (nunca na pasta da produção "studio-visual-pro"). Porta 4183, orçamento total US$ 2,00.
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(basename "$(pwd -P)")" != "studio-visual-pro" ] || { echo "RECUSADO: esta é a pasta da produção. Use a cópia svp-homologacao."; exit 2; }
export PORT="${PORT:-4183}" PROD_DIR=/nonexistent SVP_ORCAMENTO_USD="${SVP_ORCAMENTO_USD:-1.00}" SVP_ORCAMENTO_TOTAL_USD="${SVP_ORCAMENTO_TOTAL_USD:-2.00}" SVP_ORCAMENTO_TOKENS="${SVP_ORCAMENTO_TOKENS:-200000}"
export SVP_CHROMIUM_PATH="${SVP_CHROMIUM_PATH:-$(ls -d "$HOME"/.cache/ms-playwright/chromium-*/chrome-linux*/chrome 2>/dev/null | tail -1)}"
# Só a Anthropic entra na homologação (único provedor com limite de saída medido): nenhuma outra chave herdada do terminal vale.
unset GEMINI_API_KEY OPENAI_API_KEY FAL_KEY SVP_IA_MCP_URL SVP_IA_MCP_TOKEN
ARQ="${SVP_KEY_FILE:-$HOME/.config/svp/anthropic.key}"
IP="$(tailscale ip -4 2>/dev/null | head -1 || true)"; IP="${IP:-127.0.0.1}"
URL="http://$IP:$PORT"
vivo() { [ -f homologacao.pid ] && kill -0 "$(cat homologacao.pid)" 2>/dev/null && [ "$(readlink "/proc/$(cat homologacao.pid)/cwd" 2>/dev/null)" = "$(pwd -P)" ]; }
validar() {
  [ -s "$ARQ" ] || { echo "Sem chave: rode  bash scripts/svp-chave.sh  (única etapa humana)."; return 1; }
  local cod; cod="$(printf 'header = "x-api-key: %s"\nheader = "anthropic-version: 2023-06-01"\n' "$(cat "$ARQ")" | curl -s -o /dev/null -w '%{http_code}' -K - https://api.anthropic.com/v1/models || true)"
  echo "Anthropic (chave do arquivo): HTTP $cod"; [ "$cod" = "200" ]
}
case "${1:-}" in
  chave-web)
    # Formulário de uso único (Tailscale): o proprietário cola a chave pelo navegador do Dell/iPhone, sem terminal.
    pkill -f "scripts/svp-chave-web.mjs" 2>/dev/null || true
    setsid nohup node scripts/svp-chave-web.mjs --port "${PORT_CHAVE:-4184}" > chave-web.log 2>&1 &
    sleep 2; cat chave-web.log ;;
  validar) validar ;;
  iniciar)
    validar
    if vivo; then echo "Já está no ar (PID $(cat homologacao.pid))."; else
      ss -ltn 2>/dev/null | grep -q ":$PORT " && { echo "Porta $PORT ocupada por outro serviço. Nada foi iniciado."; exit 3; }
      COM_IA=1 setsid nohup bash scripts/homologacao.sh > homologacao-start.log 2>&1 &
      for _ in $(seq 1 180); do curl -fsS "$URL/api/slides-pro/status" >/dev/null 2>&1 && break; sleep 1; done
    fi
    curl -fsS "$URL/api/slides-pro/status" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log("modo:",j.modo,"| IAs:",Object.keys(j.provedores).join(",")||"nenhuma","| orçamento:",JSON.stringify(j.orcamento))})'
    echo "Homologação: $URL/   Revisão: $URL/revisao" ;;
  status)
    vivo && echo "no ar (PID $(cat homologacao.pid))" || echo "parada"
    curl -fsS "$URL/api/slides-pro/status" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);console.log("modo:",j.modo,"| orçamento:",JSON.stringify(j.orcamento))}catch{console.log("sem resposta")}})' || true ;;
  gerar) node scripts/gerar-esperanca-viva.mjs --url "$URL" ;;
  parar)
    if vivo; then kill "$(cat homologacao.pid)" && rm -f homologacao.pid && echo "Homologação parada (só o PID da cópia)."; else echo "Nada a parar."; fi ;;
  *) echo "Uso: bash scripts/svp-hom.sh chave-web | iniciar | validar | status | gerar | parar"; exit 1 ;;
esac
