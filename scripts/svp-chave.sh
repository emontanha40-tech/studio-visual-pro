#!/usr/bin/env bash
# Inserção segura da chave da Anthropic para a HOMOLOGAÇÃO do SVP (única etapa humana).
# A chave é digitada sem eco, validada (só o código HTTP aparece) e gravada fora do repositório, com permissão 600,
# em ~/.config/svp/anthropic.key. Nunca vai ao chat, ao Git, a logs ou à linha de comando de outro processo.
set -euo pipefail
ARQ="${SVP_KEY_FILE:-$HOME/.config/svp/anthropic.key}"
read -rsp "Cole a chave NOVA da Anthropic (nada aparece) e aperte Enter: " K; echo
K="$(printf '%s' "$K" | tr -d '[:space:]"'"'")"
case "$K" in sk-ant-*) ;; *) echo "Formato inesperado (esperado sk-ant-...). Nada foi gravado."; exit 1;; esac
# Valida sem expor a chave em argumentos de processo (cabeçalho via stdin) e sem custo (listagem de modelos).
COD="$(printf 'header = "x-api-key: %s"\nheader = "anthropic-version: 2023-06-01"\n' "$K" | curl -s -o /dev/null -w '%{http_code}' -K - https://api.anthropic.com/v1/models || true)"
if [ "$COD" != "200" ]; then echo "A Anthropic recusou a chave (HTTP $COD). Nada foi gravado."; exit 1; fi
umask 077; mkdir -p "$(dirname "$ARQ")"; chmod 700 "$(dirname "$ARQ")"
printf '%s' "$K" > "$ARQ"; chmod 600 "$ARQ"; unset K
echo "Chave válida (HTTP 200) e gravada em $ARQ (permissão 600, fora do repositório). Pode fechar este terminal."
