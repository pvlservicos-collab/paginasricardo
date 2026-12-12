#!/bin/sh
# Atualização automática do painel na VPS: a cada 2 min (timer painel-atualizar) olha a main do GitHub.
# Se mudou: atualiza o código, reinstala as dependências quando o package-lock mudou, reinicia o servidor
# e publica de novo (os painéis estáticos do dist/ também vêm do código).
set -eu
RAIZ=/opt/painel-r1
USUARIO=painel
cd "$RAIZ"
runuser -u "$USUARIO" -- git fetch -q origin main
LOCAL=$(runuser -u "$USUARIO" -- git rev-parse HEAD)
REMOTO=$(runuser -u "$USUARIO" -- git rev-parse origin/main)
[ "$LOCAL" = "$REMOTO" ] && exit 0
LOCK_ANTES=$(runuser -u "$USUARIO" -- git rev-parse HEAD:package-lock.json)
runuser -u "$USUARIO" -- git reset -q --hard origin/main
if [ "$LOCK_ANTES" != "$(runuser -u "$USUARIO" -- git rev-parse HEAD:package-lock.json)" ]; then
  runuser -u "$USUARIO" -- npm ci --omit=dev --no-audit --no-fund --silent
fi
# um de cada vez: enquanto um reinicia, o nginx manda para o outro (upstream painel_r1)
for P in painel-r1:3020 painel-r1-reserva:3021; do
  systemctl cat "${P%:*}" >/dev/null 2>&1 || continue
  systemctl restart "${P%:*}"
  I=0; until [ "$(curl -s -m 5 -o /dev/null -w '%{http_code}' "http://127.0.0.1:${P#*:}/painel")" = 200 ]; do
    I=$((I+1)); [ "$I" -lt 30 ] || { echo "${P%:*} não respondeu depois de reiniciar; parei"; exit 1; }
    sleep 1
  done
  sleep 3
done
echo "atualizado: $LOCAL -> $REMOTO"
runuser -u "$USUARIO" -- /bin/sh "$RAIZ/vps/publicar.sh"
