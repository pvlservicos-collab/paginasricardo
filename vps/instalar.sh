#!/bin/sh
# Instala (ou refaz) o painel na VPS. Rodar como root:  sh /opt/painel-r1/vps/instalar.sh [--com-crons]
# - usuário Linux "painel" (sem root), código em /opt/painel-r1 (clone do GitHub, repositório público)
# - variáveis em /etc/painel-r1/env (as mesmas da Vercel de produção + as da VPS; chmod 600)
# - serviço painel-r1 (vps/servidor.mjs na porta 3020, só localhost), nginx repassa srv2157937.hstgr.cloud para ele
# - timer painel-atualizar (git a cada 2 min) e, com --com-crons, os timers que substituem os Vercel Cron.
#   Os crons só podem ser ligados quando os da Vercel saírem (senão rodam duas vezes): vps/vercel-fino.mjs já não leva crons.
set -eu
RAIZ=/opt/painel-r1
id painel >/dev/null 2>&1 || useradd --system --home "$RAIZ" --shell /usr/sbin/nologin painel
mkdir -p /var/lib/painel-r1 && chown painel:painel /var/lib/painel-r1
if [ ! -d "$RAIZ/.git" ]; then
  mkdir -p "$RAIZ" && chown painel:painel "$RAIZ"
  runuser -u painel -- git clone -q https://github.com/pvlservicos-collab/paginasricardo.git "$RAIZ"
fi
cd "$RAIZ" && runuser -u painel -- npm ci --omit=dev --no-audit --no-fund --silent
command -v vercel >/dev/null || npm i -g vercel@54 --silent
[ -r /etc/painel-r1/env ] || { echo "falta /etc/painel-r1/env"; exit 1; }
chown root:painel /etc/painel-r1/env && chmod 640 /etc/painel-r1/env

cat > /etc/systemd/system/painel-r1.service <<'EOT'
[Unit]
Description=Painel R1 (páginas, painéis e APIs; antes na Vercel) - vps/servidor.mjs
After=network.target postgresql.service pgbouncer.service

[Service]
Type=simple
User=painel
WorkingDirectory=/opt/painel-r1
EnvironmentFile=/etc/painel-r1/env
Environment=PAINEL_ENV_CARREGADO=1
ExecStart=/usr/bin/node vps/servidor.mjs
Restart=always
RestartSec=2
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true
MemoryMax=1500M

[Install]
WantedBy=multi-user.target
EOT

cat > /etc/systemd/system/painel-atualizar.service <<'EOT'
[Unit]
Description=Painel R1: atualiza pelo GitHub e publica (vps/atualizar.sh)
[Service]
Type=oneshot
ExecStart=/bin/sh /opt/painel-r1/vps/atualizar.sh
EOT
cat > /etc/systemd/system/painel-atualizar.timer <<'EOT'
[Unit]
Description=Painel R1: olha o GitHub a cada 2 min
[Timer]
OnBootSec=1min
OnUnitActiveSec=2min
[Install]
WantedBy=timers.target
EOT

# tarefas que eram Vercel Cron (horários em UTC, como na Vercel)
cron() { # nome, OnCalendar, caminho
  cat > "/etc/systemd/system/painel-cron-$1.service" <<EOT
[Unit]
Description=Painel R1: cron $1 ($3)
[Service]
Type=oneshot
User=painel
EnvironmentFile=/etc/painel-r1/env
ExecStart=/bin/sh /opt/painel-r1/vps/cron.sh $3
EOT
  cat > "/etc/systemd/system/painel-cron-$1.timer" <<EOT
[Unit]
Description=Painel R1: cron $1
[Timer]
OnCalendar=$2
AccuracySec=1s
[Install]
WantedBy=timers.target
EOT
}
cron publicar '*-*-* *:*:00 UTC' '/api/publicar'
cron backup '*-*-* 03:00:00 UTC' '/api/backup'
cron pagespeed 'Mon *-*-* 09:00:00 UTC' '/api/pagespeed?cron=1'
cron criacao '*-*-* *:00/15:00 UTC' '/api/criacao/sincronizar'

systemctl daemon-reload
systemctl enable --now painel-r1 painel-atualizar.timer
if [ "${1:-}" = "--com-crons" ]; then
  for c in publicar backup pagespeed criacao; do systemctl enable --now "painel-cron-$c.timer"; done
fi
systemctl --no-pager --lines=0 status painel-r1 | head -3
