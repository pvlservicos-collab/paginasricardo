#!/bin/sh
# Publicação feita na VPS (dez/2026), no lugar do build pago na Vercel.
# As funções (pasta api/) e os crons continuam na Vercel, com as variáveis de lá. Só o build sai de lá:
# 1. `vercel build` aqui: roda o build do projeto (painéis + páginas estáticas, lidas do banco da VPS) e empacota as funções;
# 2. `vercel deploy --prebuilt`: manda o resultado pronto para a produção (a Vercel não roda build nenhum);
# 3. marca no banco que as alterações feitas até o começo do build estão no ar (o painel mostra "no ar").
# Sem VERCEL_TOKEN: só atualiza o dist/ local (servidor de reserva da VPS) e não mexe no que está no ar.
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
export GERAR_ESTATICAS=1

if [ -n "${VERCEL_TOKEN:-}" ] && [ -n "${VERCEL_PROJECT_ID:-}" ] && [ -n "${VERCEL_ORG_ID:-}" ]; then
  # configurações do projeto (as mesmas da Vercel; nada de "vercel pull", que baixaria as variáveis para o disco)
  mkdir -p .vercel
  cat > .vercel/project.json <<EOT
{"projectId":"$VERCEL_PROJECT_ID","orgId":"$VERCEL_ORG_ID","settings":{"framework":null,"buildCommand":"node scripts/build.mjs","installCommand":"true","outputDirectory":"dist","rootDirectory":null,"devCommand":null,"nodeVersion":"24.x"}}
EOT
  rm -rf .vercel/output
  echo "[$(date -u +%FT%TZ)] vercel build"
  if ! vercel build --prod --yes --token "$VERCEL_TOKEN" >"$ESTADO/vercel-build.log" 2>&1; then tail -25 "$ESTADO/vercel-build.log"; exit 1; fi
  echo "[$(date -u +%FT%TZ)] vercel deploy --prebuilt --prod"
  if ! URL=$(vercel deploy --prebuilt --prod --yes --token "$VERCEL_TOKEN" 2>"$ESTADO/vercel-deploy.log"); then tail -25 "$ESTADO/vercel-deploy.log"; exit 1; fi
  echo "$URL" | tail -1
else
  echo "[$(date -u +%FT%TZ)] build local (sem VERCEL_TOKEN: nada vai para a Vercel)"
  node scripts/build.mjs
  [ -n "${PUBLICAR_SO_VPS:-}" ] || exit 0
fi

MARCAR_GERADO=1 VERCEL_ENV=production node -e "import('./lib/publicacao.mjs').then(m=>m.marcarGerado(new Date(process.argv[1]))).then(()=>process.exit(0),e=>{console.error(e.message);process.exit(1)})" "$INICIO"
echo "[$(date -u +%FT%TZ)] publicado (alterações até $INICIO)"
