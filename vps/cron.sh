#!/bin/sh
# Tarefa agendada da VPS (vps/instalar.sh): hoje só a publicação em lote, que era Vercel Cron. Chama a rota local com o mesmo
# cabeçalho que a Vercel mandava (Authorization: Bearer CRON_SECRET).
#   vps/cron.sh "/api/publicar"
set -eu
if [ -z "${CRON_SECRET:-}" ] && [ -r /etc/painel-r1/env ]; then set -a; . /etc/painel-r1/env; set +a; fi
curl -sS -m 900 -o /dev/null -w "%{http_code} $1\n" -H "Authorization: Bearer $CRON_SECRET" "http://127.0.0.1:${PORT:-3020}$1"
