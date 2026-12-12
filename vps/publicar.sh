#!/bin/sh
# Publicação feita na VPS (dez/2026). A Vercel não roda build nem função nenhuma: só entrega os arquivos estáticos
# pela CDN (o DNS aponta para ela) e repassa todo o resto para a VPS.
# 1. gera o dist/ (painéis + páginas estáticas lidas do banco) aqui mesmo;
# 2. com VERCEL_TOKEN, manda o dist/ pronto para a Vercel junto com o vercel.json fino (vps/vercel-fino.mjs):
#    vercel build (só converte as regras; sem a pasta api/) + vercel deploy --prebuilt --prod;
# 3. marca no banco que as alterações até o começo do build estão no ar (o painel mostra "no ar");
# 4. apaga da Vercel os deploys antigos (cada um guarda ~1.300 páginas e é cobrado como armazenamento); ficam os 10 últimos.
# Sem VERCEL_TOKEN: só atualiza o dist/ local e não mexe no que está no ar.
# Chamado pelo painel (lib/publicacao.mjs, PUBLICAR_LOCAL) e pelo vps/atualizar.sh. Um de cada vez (flock).
set -eu
RAIZ=/opt/painel-r1
ESTADO=/var/lib/painel-r1
MANTER=10
export HOME="$ESTADO"  # a CLI da Vercel guarda config no HOME (fora do repositório)
if [ -z "${PAINEL_ENV_CARREGADO:-}" ] && [ -r /etc/painel-r1/env ]; then set -a; . /etc/painel-r1/env; set +a; fi
mkdir -p "$ESTADO"
exec 9>"$ESTADO/publicar.lock"
if ! flock -w 600 9; then echo "outra publicação travada há 10 min; desisti"; exit 1; fi

cd "$RAIZ"
INICIO=$(date -u +%Y-%m-%dT%H:%M:%SZ)
echo "[$(date -u +%FT%TZ)] build"
# gera à parte e troca as pastas numa operação só: quem está abrindo uma página nunca pega o dist/ pela metade
DIST_DIR="$RAIZ/dist.novo" GERAR_ESTATICAS=1 node scripts/build.mjs
if [ -d dist ]; then mv --exchange -T dist.novo dist; rm -rf dist.novo; else mv -T dist.novo dist; fi

if [ -n "${VERCEL_TOKEN:-}" ] && [ -n "${VERCEL_PROJECT_ID:-}" ] && [ -n "${VERCEL_ORG_ID:-}" ]; then
  # pasta só com o dist/ e o vercel.json fino: sem a pasta api/, a Vercel não cria função nenhuma
  D="$ESTADO/deploy"
  rm -rf "$D"
  mkdir -p "$D/.vercel"
  cp -a dist "$D/dist"
  node vps/vercel-fino.mjs "$D" >/dev/null
  cat > "$D/.vercel/project.json" <<EOT
{"projectId":"$VERCEL_PROJECT_ID","orgId":"$VERCEL_ORG_ID","settings":{"framework":null,"buildCommand":"true","installCommand":"true","outputDirectory":"dist","rootDirectory":null,"devCommand":null,"nodeVersion":"24.x"}}
EOT
  cd "$D"
  echo "[$(date -u +%FT%TZ)] vercel build"
  if ! vercel build --prod --yes --token "$VERCEL_TOKEN" >"$ESTADO/vercel-build.log" 2>&1; then tail -25 "$ESTADO/vercel-build.log"; exit 1; fi
  if [ -d .vercel/output/functions ] && [ -n "$(ls -A .vercel/output/functions)" ]; then echo "o build fino gerou funções; parei"; exit 1; fi
  echo "[$(date -u +%FT%TZ)] vercel deploy --prebuilt --prod"
  if ! URL=$(vercel deploy --prebuilt --prod --yes --token "$VERCEL_TOKEN" 2>"$ESTADO/vercel-deploy.log"); then tail -25 "$ESTADO/vercel-deploy.log"; exit 1; fi
  echo "$URL" | tail -1
  cd "$RAIZ"
else
  echo "[$(date -u +%FT%TZ)] sem VERCEL_TOKEN: só o dist/ local foi atualizado"
  [ -n "${PUBLICAR_SO_VPS:-}" ] || exit 0
fi

MARCAR_GERADO=1 VERCEL_ENV=production node -e "import('./lib/publicacao.mjs').then(m=>m.marcarGerado(new Date(process.argv[1]))).then(()=>process.exit(0),e=>{console.error(e.message);process.exit(1)})" "$INICIO"
echo "[$(date -u +%FT%TZ)] publicado (alterações até $INICIO)"

# faxina na Vercel: só os MANTER deploys mais novos ficam (o que está no ar é sempre o mais novo)
if [ -n "${VERCEL_TOKEN:-}" ]; then
  node vps/faxina-vercel.mjs "$MANTER" || echo "faxina dos deploys antigos falhou (tenta de novo na próxima publicação)"
fi
