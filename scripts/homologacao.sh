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
# Isolamento: da produção vêm SÓ as chaves de IA (nunca banco, pastas ou portas). Arquivo legível só pelo usuário.
CHAVES='^(ANTHROPIC_API_KEY|GEMINI_API_KEY|OPENAI_API_KEY|FAL_KEY|SVP_IA_MCP_URL|SVP_IA_MCP_TOKEN|SVP_IA_MCP_TOOL_[A-Z]+|SLIDES_PRO_[A-Z_]*MODEL|SVP_PRECO_[A-Z]+_(IN|OUT)|SVP_ORCAMENTO_USD|SVP_REGRA_[A-Z]+)='
# Chave guardada pelo scripts/svp-chave.sh (fora do repositório): só entra no ambiente DESTE processo.
if [ "${COM_IA:-0}" = "1" ] && [ -z "${ANTHROPIC_API_KEY:-}" ] && [ -s "${SVP_KEY_FILE:-$HOME/.config/svp/anthropic.key}" ]; then
  ANTHROPIC_API_KEY="$(cat "${SVP_KEY_FILE:-$HOME/.config/svp/anthropic.key}")"; export ANTHROPIC_API_KEY
fi
# Chaves vêm do .env da produção (servidor) OU, sem produção por perto (nuvem/AWS), de ANTHROPIC_API_KEY já definida no ambiente.
if [ "${COM_IA:-0}" = "1" ] && { [ -f "$PROD/.env" ] || [ -n "${ANTHROPIC_API_KEY:-}" ]; }; then
  ( umask 077; if [ -f "$PROD/.env" ]; then grep -E "$CHAVES" "$PROD/.env" > .env || true; else : > .env; fi )
  echo "IA: ligada ($(grep -cE '_KEY=|MCP_URL=' .env || true) chave(s) no .env da cópia; a chave de ANTHROPIC_API_KEY pode vir só do ambiente; valores não exibidos). Chamadas reais e pagas."
  export SVP_QA_IA="${SVP_QA_IA:-1}" SVP_ORCAMENTO_TOKENS="${SVP_ORCAMENTO_TOKENS:-200000}" SVP_QA_IA_MAX="${SVP_QA_IA_MAX:-24}" SVP_QA_TENTATIVAS="${SVP_QA_TENTATIVAS:-1}" SLIDES_PRO_IMAGENS_MAX="${SLIDES_PRO_IMAGENS_MAX:-0}"
  # Limite financeiro ANTES de qualquer chamada: teto em US$ por geração. Provedor sem preço configurado fica de fora.
  # Preço padrão só para o modelo padrão de texto e visão (claude-sonnet-5-5: US$ 2 entrada / US$ 10 saída por 1 milhão, tabela de 03/11/2026).
  export SVP_ORCAMENTO_USD="${SVP_ORCAMENTO_USD:-1.00}"
  # Teto TOTAL acumulado (todas as gerações, sobrevive a reinícios): razão JSONL na cópia. Bloqueia a chamada que passaria do total.
  export SVP_ORCAMENTO_TOTAL_USD="${SVP_ORCAMENTO_TOTAL_USD:-2.00}" SVP_LEDGER_PATH="${SVP_LEDGER_PATH:-$PWD/data/orcamento-homologacao.jsonl}"
  if ! grep -qE '^(SLIDES_PRO_ANTHROPIC_MODEL|SVP_QA_ANTHROPIC_MODEL)=' .env && [ -z "${SVP_PRECO_ANTHROPIC_IN:-}" ] && ! grep -q '^SVP_PRECO_ANTHROPIC_IN=' .env; then
    export SVP_PRECO_ANTHROPIC_IN=2 SVP_PRECO_ANTHROPIC_OUT=10
  fi
  for P in ANTHROPIC GEMINI OPENAI; do
    if grep -q "^${P}_API_KEY=" .env && ! grep -q "^SVP_PRECO_${P}_IN=" .env && [ -z "$(eval echo \${SVP_PRECO_${P}_IN:-})" ]; then
      echo "Aviso: ${P} sem preço configurado (SVP_PRECO_${P}_IN/_OUT): com teto em US$ ele não será chamado."
    fi
  done
  echo "Teto por geração: US\$ ${SVP_ORCAMENTO_USD} · TOTAL acumulado: US\$ ${SVP_ORCAMENTO_TOTAL_USD} e ${SVP_ORCAMENTO_TOKENS} tokens · QA por IA em até ${SVP_QA_IA_MAX} peças · ${SVP_QA_TENTATIVAS} rodada(s) de correção · fundos por IA: ${SLIDES_PRO_IMAGENS_MAX}."
else
  rm -f .env
  echo "IA: desligada (modo local, sem custo). Para ligar: COM_IA=1 bash scripts/homologacao.sh"
fi
# Dados da homologação ficam nesta cópia (nunca no banco ou nas pastas da produção).
mkdir -p data output/homologacao
export STUDIO_DB_PATH="$PWD/data/homologacao.db" SLIDES_PRO_DIR="$PWD/output/homologacao"
TS="$(command -v tailscale || echo /Applications/Tailscale.app/Contents/MacOS/Tailscale)"
IP="$("$TS" ip -4 2>/dev/null | head -1 || true)"
NOME="$("$TS" status --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).Self.DNSName.replace(/\.$/,""))}catch{}})' || true)"
# Sem Tailscale (nuvem/AWS): usa BIND_HOST se informado, senão só loopback (127.0.0.1). Nada fica público por padrão.
if [ -z "$IP" ]; then IP="${BIND_HOST:-127.0.0.1}"; echo "Aviso: sem Tailscale; escutando em $IP (defina BIND_HOST para outro endereço privado)."; fi

echo "== 5/5 Subindo em http://$IP:$PORTA"
export PORT="$PORTA" BIND_HOST="$IP" ALLOWED_HOSTS="$IP,$IP:$PORTA${NOME:+,$NOME,$NOME:$PORTA}"
node server.mjs > homologacao.log 2>&1 &
PID=$!
echo "$PID" > homologacao.pid
for _ in $(seq 1 30); do curl -fsS "http://$IP:$PORTA/api/slides-pro/status" >/dev/null 2>&1 && break; sleep 1; done
if curl -fsS "http://$IP:$PORTA/api/time" >/dev/null; then
  echo ""
  echo "PRONTO (processo $PID, log em homologacao.log)"
  echo "  Criar kit visual:  http://$IP:$PORTA/"
  [ -n "$NOME" ] && echo "  Pelo nome:         http://$NOME:$PORTA/"
  echo "  Suporte e time:    http://$IP:$PORTA/time"
  echo "  Fluxo clássico:    http://$IP:$PORTA/classico"
  echo "  Revisão/aprovação: http://$IP:$PORTA/revisao"
  curl -fsS "http://$IP:$PORTA/api/slides-pro/status" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log("  IAs de texto ativas: "+(Object.keys(j.provedores).join(", ")||"nenhuma (modo local)"))})' || true
  echo "Para parar: kill $PID"
else
  echo "Falhou ao subir; veja homologacao.log"; kill "$PID" 2>/dev/null || true; exit 1
fi
