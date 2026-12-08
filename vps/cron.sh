#!/bin/sh
# Tarefas agendadas da VPS (vps/instalar.sh): eram os Vercel Cron (publicação em lote, backup, PageSpeed, criativos).
# Chamam a rota no servidor local com o mesmo cabeçalho que a Vercel mandava (Authorization: Bearer CRON_SECRET).
# O domínio vai em x-forwarded-host porque o cron do PageSpeed monta links com ele.
#   vps/cron.sh "/api/publicar"
set -eu
if [ -z "${CRON_SECRET:-}" ] && [ -r /etc/painel-r1/env ]; then set -a; . /etc/painel-r1/env; set +a; fi
curl -sS -m 900 -o /dev/null -w "%{http_code} $1\n" -H "Authorization: Bearer $CRON_SECRET" -H "x-forwarded-host: ricardonunes.grupor1.com" "http://127.0.0.1:${PORT:-3020}$1"
