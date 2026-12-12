// Cópia local do /wp-content/ que fica no Vercel Blob: o nginx entrega direto do disco quando o domínio aponta para a VPS,
// e nada se perde se a Vercel sair. O que ainda não foi copiado cai no servidor, que busca no Blob.
// Timer painel-imagens (10 min). Só baixa o que é novo ou mudou; o que foi apagado no Blob sai daqui também.
//   node vps/copiar-imagens.mjs
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { list } from '@vercel/blob';

const DESTINO = process.env.IMAGENS_DIR || '/var/lib/painel-r1/blob';
const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!token) { console.log('sem BLOB_READ_WRITE_TOKEN: a cópia local já é a definitiva'); process.exit(0); }

const blobs = [];
let cursor;
do {
  const r = await list({ prefix: 'wp-content/', cursor, limit: 1000, token });
  blobs.push(...r.blobs);
  cursor = r.hasMore ? r.cursor : undefined;
} while (cursor);
if (!blobs.length) { console.error('o Blob voltou vazio; não mexi na cópia'); process.exit(1); }

const manter = new Set();
const baixar = [];
for (const b of blobs) {
  const p = path.join(DESTINO, b.pathname);
  if (!p.startsWith(DESTINO + path.sep)) continue;
  manter.add(p);
  const s = await fs.stat(p).catch(() => null);
  // a data do arquivo local é a do envio ao Blob: igual = já está em dia
  if (!s || s.size !== b.size || Math.abs(s.mtimeMs - +new Date(b.uploadedAt)) > 2000) baixar.push({ b, p });
}
let falhas = 0;
async function um({ b, p }) {
  try {
    const r = await fetch(b.url, { signal: AbortSignal.timeout(60000), cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length !== b.size) throw new Error('tamanho diferente');
    await fs.mkdir(path.dirname(p), { recursive: true });
    const tmp = `${p}.parcial-${process.pid}`;
    await fs.writeFile(tmp, buf);
    const quando = new Date(b.uploadedAt);
    await fs.utimes(tmp, quando, quando);
    await fs.rename(tmp, p);
  } catch (e) { falhas++; console.error(b.pathname, e.message); }
}
for (let i = 0; i < baixar.length; i += 8) await Promise.all(baixar.slice(i, i + 8).map(um));

// apagados no Blob; muitos de uma vez parece lista incompleta, então não apaga
const locais = (await fs.readdir(path.join(DESTINO, 'wp-content'), { recursive: true, withFileTypes: true }).catch(() => []))
  .filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
const sobrando = locais.filter((p) => !manter.has(p));
if (sobrando.length > Math.max(50, locais.length * 0.1)) console.error(`${sobrando.length} arquivos a mais na cópia; não apaguei nenhum`);
else for (const p of sobrando) await fs.rm(p, { force: true });
console.log(`imagens: ${blobs.length} no Blob, ${baixar.length - falhas} copiada(s), ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
