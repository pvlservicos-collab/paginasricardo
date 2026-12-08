#!/bin/sh
# Instala (ou refaz) o painel na VPS. Rodar como root:  sh /opt/painel-r1/vps/instalar.sh [--virada]
# - usuário Linux "painel" (sem root), código em /opt/painel-r1 (clone do GitHub, repositório público)
# - variáveis em /etc/painel-r1/env (todas as da Vercel + as da VPS + VERCEL_TOKEN; root:painel 640)
# - serviço painel-r1 (vps/servidor.mjs na porta 3020, só localhost): roda a pasta api/ e a publicação em lote
# - timer painel-atualizar (git a cada 2 min, no lugar do deploy por push)
# - com --virada: os timers que eram Vercel Cron (publicação, backup, PageSpeed, criativos) e o nginx de
#   srv2157937.hstgr.cloud repassando tudo para o servidor (a Vercel manda para lá o que não é arquivo estático).
set -eu
RAIZ=/opt/painel-r1
id painel >/dev/null 2>&1 || useradd --system --home /var/lib/painel-r1 --shell /usr/sbin/nologin painel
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
# a publicação que ele dispara (vps/publicar.sh) não morre se o serviço reiniciar no meio
KillMode=process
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

# o que era Vercel Cron (horários em UTC, como no vercel.json antigo)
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
cron criativos '*-*-* *:00/15:00 UTC' '/api/criacao/sincronizar'

systemctl daemon-reload
systemctl enable --now painel-r1 painel-atualizar.timer
if [ "${1:-}" = "--virada" ]; then
  systemctl enable --now painel-cron-publicar.timer painel-cron-backup.timer painel-cron-pagespeed.timer painel-cron-criativos.timer
  # nginx: tudo o que a Vercel repassa vai para o servidor do painel (antes só /api/mcp; o criadordechat segue na 3010)
  N=/etc/nginx/sites-enabled/criadordechat
  if grep -q 'location / { return 404; }' "$N"; then
    cp -a "$N" "/root/nginx-criadordechat.antes-virada"
    sed -i 's#location / { return 404; }#location / { proxy_pass http://127.0.0.1:3020; include /etc/nginx/painel-r1-proxy.conf; }#' "$N"
    nginx -t && systemctl reload nginx
  fi
fi
systemctl --no-pager --lines=0 status painel-r1 | head -3
