#!/bin/sh
# Faz a VPS atender os domínios direto, sem a Vercel na frente. Rodar como root: sh /opt/painel-r1/vps/dominios.sh
# Lê vps/dominios.txt e monta o nginx (/etc/nginx/sites-available/painel-dominios), a 2ª instância do servidor (reserva,
# para reiniciar sem pausa), a cópia local das imagens e o emissor de certificados (vps/certificados.py).
# Pode rodar quantas vezes quiser. Não muda nada do que a Vercel entrega nem dos outros sites da VPS.
set -eu
RAIZ=/opt/painel-r1
CERTS=/etc/painel-r1/certs
IMAGENS=/var/lib/painel-r1/blob
DOMINIOS=$(grep -vE '^[[:space:]]*(#|$)' "$RAIZ/vps/dominios.txt" | tr -d '\r')

# ---- instância reserva ----
sed -e 's/^Description=.*/Description=Painel R1: instância reserva (atende enquanto a principal reinicia)/' \
    -e '/^EnvironmentFile=/a Environment=RESERVA=1' \
    -e 's#^ExecStart=.*#ExecStart=/usr/bin/env PORT=3021 /usr/bin/node vps/servidor.mjs#' \
    -e 's/^MemoryMax=.*/MemoryMax=800M/' /etc/systemd/system/painel-r1.service > /etc/systemd/system/painel-r1-reserva.service

# ---- cópia das imagens ----
install -d -o painel -g painel "$IMAGENS" "$IMAGENS/wp-content"
cat > /etc/systemd/system/painel-imagens.service <<'EOT'
[Unit]
Description=Painel R1: copia as imagens novas do Vercel Blob (vps/copiar-imagens.mjs)
[Service]
Type=oneshot
User=painel
WorkingDirectory=/opt/painel-r1
EnvironmentFile=/etc/painel-r1/env
ExecStart=/usr/bin/node vps/copiar-imagens.mjs
EOT
cat > /etc/systemd/system/painel-imagens.timer <<'EOT'
[Unit]
Description=Painel R1: copia as imagens a cada 10 min
[Timer]
OnBootSec=3min
OnUnitInactiveSec=10min
[Install]
WantedBy=timers.target
EOT

# ---- certificados: provisório (autoassinado) só para o nginx subir; o emissor troca pelo definitivo ----
install -d -m 700 "$CERTS"
install -d /var/www/acme-painel/.well-known/acme-challenge
for H in $DOMINIOS; do
  [ -s "$CERTS/$H/fullchain.pem" ] && continue
  install -d -m 700 "$CERTS/$H"
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 -subj "/CN=$H" \
    -keyout "$CERTS/$H/privkey.pem" -out "$CERTS/$H/fullchain.pem" 2>/dev/null
done
cat > /etc/systemd/system/painel-certificados.service <<'EOT'
[Unit]
Description=Painel R1: emite e renova o HTTPS dos domínios (vps/certificados.py)
After=network-online.target nginx.service
[Service]
ExecStart=/usr/bin/python3 -u /opt/painel-r1/vps/certificados.py
Restart=always
RestartSec=60
[Install]
WantedBy=multi-user.target
EOT

# ---- nginx ----
cat > /etc/nginx/painel-dominio.conf <<'EOT'
# Regras comuns dos domínios do painel (gerado por vps/dominios.sh)
include /etc/letsencrypt/options-ssl-nginx.conf;
ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;
http2 on;
client_max_body_size 100m;
server_tokens off;
gzip on; gzip_vary on; gzip_proxied any; gzip_comp_level 5; gzip_min_length 1024;
gzip_types text/plain text/css application/json application/javascript text/javascript application/xml image/svg+xml model/gltf-binary;

# se um dia ligarem a nuvem laranja da Cloudflare, o IP do visitante continua certo
include /etc/nginx/painel-cloudflare.conf;

# Visitante chega direto: domínio e IP saem da conexão (nada que ele mande nesses cabeçalhos vale)
proxy_http_version 1.1;
proxy_set_header Connection "";
proxy_set_header Host $host;
proxy_set_header X-Forwarded-Host $host;
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Vercel-Forwarded-For "";
proxy_read_timeout 900s;
proxy_send_timeout 900s;
proxy_next_upstream error;

# imagens, fontes e vídeos: direto do disco; o que ainda não foi copiado, o servidor busca no Blob
location ^~ /wp-content/ {
    root /var/lib/painel-r1/blob;
    try_files $uri @painel;
    add_header Cache-Control "public, max-age=2592000, stale-while-revalidate=86400" always;
    add_header Access-Control-Allow-Origin "*" always;
    add_header Content-Security-Policy "default-src 'none'; media-src 'self'; style-src 'unsafe-inline'; img-src 'self'" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()" always;
}
location @painel { proxy_pass http://painel_r1; }
# respostas que chegam aos poucos (Fábrica, conector do Claude, terminal)
location /api/ { proxy_pass http://painel_r1; proxy_buffering off; }
location / { proxy_pass http://painel_r1; }
EOT
{
  echo "# IPs da Cloudflare (https://www.cloudflare.com/ips/): só deles vale o CF-Connecting-IP"
  for R in 173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 \
    197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22 \
    2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32; do echo "set_real_ip_from $R;"; done
  echo "real_ip_header CF-Connecting-IP;"
} > /etc/nginx/painel-cloudflare.conf
{
  echo "# Gerado por /opt/painel-r1/vps/dominios.sh (lista em vps/dominios.txt); não editar à mão"
  echo "upstream painel_r1 { server 127.0.0.1:3020 max_fails=1 fail_timeout=2s; server 127.0.0.1:3021 backup; keepalive 16; }"
  echo "server {"
  echo "    listen 80; listen [::]:80;"
  echo "    server_name $(echo $DOMINIOS);"
  echo "    location ^~ /.well-known/acme-challenge/ { root /var/www/acme-painel; default_type text/plain; try_files \$uri =404; }"
  echo "    location / { return 308 https://\$host\$request_uri; }"
  echo "}"
  for H in $DOMINIOS; do
    echo "server { listen 443 ssl; listen [::]:443 ssl; server_name $H; ssl_certificate $CERTS/$H/fullchain.pem; ssl_certificate_key $CERTS/$H/privkey.pem; include /etc/nginx/painel-dominio.conf; }"
  done
} > /etc/nginx/sites-available/painel-dominios
# o que a Vercel repassa (srv2157937.hstgr.cloud) também usa a reserva durante os reinícios
N=/etc/nginx/sites-enabled/criadordechat
if grep -q 'proxy_pass http://127.0.0.1:3020;' "$N" 2>/dev/null; then
  cp -a "$N" /root/nginx-criadordechat.antes-dominios
  sed -i 's#proxy_pass http://127.0.0.1:3020;#proxy_pass http://painel_r1;#g' "$N"
fi
NOVO=; [ -e /etc/nginx/sites-enabled/painel-dominios ] || { NOVO=1; ln -s ../sites-available/painel-dominios /etc/nginx/sites-enabled/painel-dominios; }
if ! nginx -t 2>/tmp/painel-nginx.log; then
  cat /tmp/painel-nginx.log
  [ -z "$NOVO" ] || { rm -f /etc/nginx/sites-enabled/painel-dominios; [ ! -e /root/nginx-criadordechat.antes-dominios ] || cp -a /root/nginx-criadordechat.antes-dominios "$N"; }
  echo "nginx recusou a configuração; o que está no ar não mudou"; exit 1
fi

systemctl daemon-reload
systemctl enable --now painel-r1-reserva painel-imagens.timer
systemctl reload nginx
systemctl enable painel-certificados
systemctl restart painel-certificados
echo "domínios prontos na VPS:"; echo "$DOMINIOS"
