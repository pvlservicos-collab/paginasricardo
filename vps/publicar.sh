#!/bin/sh
# Publicação das páginas feita na VPS (dez/2026), no lugar do build pago na Vercel.
# 1. gera o dist/ (painéis + páginas estáticas do banco) aqui mesmo;
# 2. com VERCEL_TOKEN, manda o dist/ pronto para a Vercel (vercel build + deploy --prebuilt, sem build lá),
#    junto com o vercel.json fino (vps/vercel-fino.mjs): a Vercel só entrega os estáticos e repassa o resto para cá;
# 3. marca no banco que as alterações até o começo do build estão no ar (o painel mostra "no ar").
# Chamado pelo painel (lib/publicacao.mjs, PUBLICAR_LOCAL) e pelo vps/atualizar.sh. Um de cada vez (flock).
set -eu
RAIZ=/opt/painel-r1
ESTADO=/var/lib/painel-r1
export HOME="$ESTADO"  # a CLI da Vercel guarda config no HOME (fora do repositório)
if [ -z "${PAINEL_ENV_CARREGADO:-}" ] && [ -r /etc/painel-r1/env ]; then set -a; . /etc/painel-r1/env; set +a; fi
mkdir -p "$ESTADO"
exec 9>"$ESTADO/publicar.lock"
if ! flock -w 600 9; then echo "outra publicação travada há 10 min; desisti"; exit 1; fi

cd "$RAIZ"
INICIO=$(date -u +%Y-%m-%dT%H:%M:%SZ)
echo "[$(date -u +%FT%TZ)] build"
# VERCEL_ENV=preview: o build não marca "no ar" sozinho (só depois que o deploy der certo)
GERAR_ESTATICAS=1 VERCEL_ENV=preview node scripts/build.mjs

if [ -n "${VERCEL_TOKEN:-}" ] && [ -n "${VERCEL_PROJECT_ID:-}" ] && [ -n "${VERCEL_ORG_ID:-}" ]; then
  D="$ESTADO/deploy"
  rm -rf "$D/dist" "$D/.vercel/output"
  mkdir -p "$D/.vercel"
  cp -a dist "$D/dist"
  node vps/vercel-fino.mjs "$D" >/dev/null
  cat > "$D/.vercel/project.json" <<EOT
{"projectId":"$VERCEL_PROJECT_ID","orgId":"$VERCEL_ORG_ID","settings":{"framework":null,"buildCommand":"true","installCommand":"true","outputDirectory":"dist","rootDirectory":null,"devCommand":null,"nodeVersion":"24.x"}}
EOT
  cd "$D"
  echo "[$(date -u +%FT%TZ)] vercel build"
  vercel build --prod --yes --token "$VERCEL_TOKEN" >/dev/null 2>"$ESTADO/vercel-build.log" || { tail -20 "$ESTADO/vercel-build.log"; exit 1; }
  echo "[$(date -u +%FT%TZ)] vercel deploy --prebuilt"
  URL=$(vercel deploy --prebuilt --prod --yes --token "$VERCEL_TOKEN" 2>"$ESTADO/vercel-deploy.log") || { tail -20 "$ESTADO/vercel-deploy.log"; exit 1; }
  echo "$URL" | tail -1
  cd "$RAIZ"
elif [ -z "${PUBLICAR_SO_VPS:-}" ]; then
  # sem token da Vercel, o que está no ar continua sendo o que a Vercel tem: não marca "publicado"
  echo "[$(date -u +%FT%TZ)] dist da VPS atualizado (sem VERCEL_TOKEN: nada enviado à Vercel)"
  exit 0
fi

VERCEL_ENV=production node -e "import('./lib/publicacao.mjs').then(m=>m.marcarGerado(new Date(process.argv[1]))).then(()=>process.exit(0),e=>{console.error(e.message);process.exit(1)})" "$INICIO"
echo "[$(date -u +%FT%TZ)] publicado (alterações até $INICIO)"
