// Mantém iguais o disco da VPS (principal, lib/deposito.mjs) e o Vercel Blob, enquanto o Blob existir.
// O painel já grava nos dois; isto cobre o resto: arquivo enviado de fora da VPS (scripts no computador) e cópia que falhou.
// Timer painel-imagens (10 min). Só copia o que falta ou está mais novo do outro lado; não apaga nada
// (quem apaga é o deposito.mjs, nos dois lados).   node vps/copiar-imagens.mjs
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { list as listBlob, put as putBlob } from '@vercel/blob';
import { DIR, PASTAS_SO_DISCO, list } from '../lib/deposito.mjs';

const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!DIR) { console.error('sem pasta de arquivos (ARQUIVOS_DIR)'); process.exit(1); }
if (!token) { console.log('sem BLOB_READ_WRITE_TOKEN: o disco já é o único lugar'); process.exit(0); }
const FOLGA = 120e3; // o painel grava no disco e logo depois no Blob: até 2 min de diferença é o mesmo envio
const TIPOS = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', woff2: 'font/woff2', glb: 'model/gltf-binary', pdf: 'application/pdf', css: 'text/css', js: 'text/javascript' };

const noBlob = new Map();
let cursor;
do {
  const r = await listBlob({ cursor, limit: 1000, token });
  for (const b of r.blobs) if (!PASTAS_SO_DISCO.some((x) => b.pathname.startsWith(x))) noBlob.set(b.pathname, b);
  cursor = r.hasMore ? r.cursor : undefined;
} while (cursor);
const noDisco = new Map((await list()).blobs.filter((b) => !PASTAS_SO_DISCO.some((x) => b.pathname.startsWith(x))).map((b) => [b.pathname, b]));

const tarefas = [];
for (const [nome, b] of noBlob) {
  const d = noDisco.get(nome);
  if (!d || +new Date(b.uploadedAt) - +d.uploadedAt > FOLGA) tarefas.push(['baixar', nome, b]);
}
for (const [nome, d] of noDisco) {
  const b = noBlob.get(nome);
  if (Date.now() - +d.uploadedAt < FOLGA) continue; // pode estar sendo enviado agora
  if (!b || +d.uploadedAt - +new Date(b.uploadedAt) > FOLGA) tarefas.push(['enviar', nome, d]);
}
const feito = { baixar: 0, enviar: 0 };
let falhas = 0;
async function um([acao, nome, x]) {
  const p = path.join(DIR, nome);
  try {
    if (!p.startsWith(DIR + path.sep)) throw new Error('caminho inválido');
    if (acao === 'enviar') {
      const r = await putBlob(nome, await fs.readFile(p), { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: TIPOS[path.extname(nome).slice(1).toLowerCase()] || 'application/octet-stream', token });
      if (!r) throw new Error('não enviou');
      const agora = new Date(); await fs.utimes(p, agora, agora);
    } else {
      const r = await fetch(x.url, { signal: AbortSignal.timeout(120000), cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length !== x.size) throw new Error('tamanho diferente');
      await fs.mkdir(path.dirname(p), { recursive: true });
      const tmp = `${p}.parcial-${process.pid}`;
      await fs.writeFile(tmp, buf);
      const quando = new Date(x.uploadedAt);
      await fs.utimes(tmp, quando, quando);
      await fs.rename(tmp, p);
    }
    feito[acao]++;
  } catch (e) { falhas++; console.error(acao, nome, e.message); }
}
for (let i = 0; i < tarefas.length; i += 6) await Promise.all(tarefas.slice(i, i + 6).map(um));
console.log(`arquivos: ${noDisco.size} no disco, ${noBlob.size} no Blob; baixados ${feito.baixar}, enviados ${feito.enviar}, falhas ${falhas}`);
process.exit(falhas ? 1 : 0);
