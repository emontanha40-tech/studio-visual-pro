#!/usr/bin/env bash
# Sobe o SVP de HOMOLOGAÇÃO ao lado da produção, sem tocar nela:
#  - roda a partir de uma cópia separada (git worktree) da branch claude/slides-pro-habilidades;
#  - usa a porta 4180 (a produção continua na 4173);
#  - escuta só no IP privado do Tailscale (nada público).
# Uso (no servidor, dentro da cópia de homologação):  bash scripts/homologacao.sh
# Opcional: COM_IA=1 copia o .env da produção (chamadas de IA reais e pagas: só com orçamento definido).
set -euo pipefail
cd "$(dirname "$0")/.."
PORTA="${PORT:-4180}"
PROD="${PROD_DIR:-../studio-visual-pro}"

echo "== 1/5 Conferências"
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' || { echo "Precisa do Node 22 ou mais novo."; exit 1; }
if ffmpeg -hide_banner -encoders 2>/dev/null | grep -q libx264; then echo "FFmpeg com libx264: ok"; else echo "AVISO: sem FFmpeg/libx264 (brew install ffmpeg). Vídeos do kit virão como aviso."; fi

echo "== 2/5 Dependências"
npm ci --no-audit --no-fund
npx --yes playwright-core@1.65.1 install chromium >/dev/null 2>&1 || npx --yes playwright@1.65.1 install chromium >/dev/null 2>&1 || echo "AVISO: não consegui instalar o Chromium do Playwright; peças PNG/PDF e vídeos podem falhar."

echo "== 3/5 Verificação"
npm run check >/dev/null && echo "npm run check: ok"

echo "== 4/5 Configuração"
if [ "${COM_IA:-0}" = "1" ] && [ -f "$PROD/.env" ]; then cp "$PROD/.env" .env; echo "IA: usando o .env da produção (chamadas reais)."; else echo "IA: desligada (modo local, sem custo). Para ligar: COM_IA=1 bash scripts/homologacao.sh"; fi
TS="$(command -v tailscale || echo /Applications/Tailscale.app/Contents/MacOS/Tailscale)"
IP="$("$TS" ip -4 2>/dev/null | head -1 || true)"
NOME="$("$TS" status --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).Self.DNSName.replace(/\.$/,""))}catch{}})' || true)"
[ -n "$IP" ] || { echo "Não achei o IP do Tailscale. Abra o Tailscale e rode de novo."; exit 1; }

echo "== 5/5 Subindo em http://$IP:$PORTA"
export PORT="$PORTA" BIND_HOST="$IP" ALLOWED_HOSTS="$IP,$IP:$PORTA${NOME:+,$NOME,$NOME:$PORTA}"
node server.mjs > homologacao.log 2>&1 &
PID=$!
for _ in $(seq 1 30); do curl -fsS "http://$IP:$PORTA/api/slides-pro/status" >/dev/null 2>&1 && break; sleep 1; done
if curl -fsS "http://$IP:$PORTA/api/time" >/dev/null; then
  echo ""
  echo "PRONTO (processo $PID, log em homologacao.log)"
  echo "  Criar kit visual:  http://$IP:$PORTA/"
  [ -n "$NOME" ] && echo "  Pelo nome:         http://$NOME:$PORTA/"
  echo "  Suporte e time:    http://$IP:$PORTA/time"
  echo "  Fluxo clássico:    http://$IP:$PORTA/classico"
  echo "Para parar: kill $PID"
else
  echo "Falhou ao subir; veja homologacao.log"; kill "$PID" 2>/dev/null || true; exit 1
fi
