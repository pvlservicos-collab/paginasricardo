// Gera o vercel.json "fino" que vai junto com o dist/ para a Vercel (vps/publicar.sh).
// A Vercel fica só com o que não custa: entregar os arquivos estáticos (páginas em /_p/, painéis, 404) pela CDN.
// Todo o resto (funções da pasta api/ e o que caía nelas) é repassado para a VPS.
//   node vps/vercel-fino.mjs <pasta-de-saida>   (lê o vercel.json do repositório)
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ORIGEM = (process.env.VPS_ORIGEM || 'https://srv2157937.hstgr.cloud').replace(/\/+$/, '');

export async function vercelFino() {
  const j = JSON.parse(await fs.readFile(path.join(RAIZ, 'vercel.json'), 'utf8'));
  const paraVps = (d) => (d.startsWith('/api/') ? ORIGEM + d : d);
  const rewrites = [
    // funções chamadas direto (fetch('/api/...') dos painéis): sem função na Vercel, vão para a VPS
    { source: '/api/:caminho*', destination: `${ORIGEM}/api/:caminho*` },
    ...j.rewrites.map((r) => ({ ...r, destination: paraVps(r.destination) })),
  ];
  return {
    $schema: j.$schema,
    framework: null,
    // nada de build na Vercel: o dist/ chega pronto da VPS
    buildCommand: 'true',
    installCommand: 'true',
    outputDirectory: 'dist',
    cleanUrls: j.cleanUrls,
    trailingSlash: j.trailingSlash,
    redirects: j.redirects,
    headers: j.headers,
    rewrites,
    // push no git não gera deploy na Vercel; quem publica é a VPS
    git: { deploymentEnabled: false },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const saida = process.argv[2];
  if (!saida) { console.error('uso: node vps/vercel-fino.mjs <pasta-de-saida>'); process.exit(1); }
  await fs.mkdir(saida, { recursive: true });
  await fs.writeFile(path.join(saida, 'vercel.json'), JSON.stringify(await vercelFino(), null, 2) + '\n');
  console.log('vercel.json fino gerado em ' + saida);
}
