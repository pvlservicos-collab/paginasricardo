// Onde ficam os arquivos (imagens de /wp-content/, backups, partes de vídeo da Fábrica).
// Mesma interface do @vercel/blob (put, list, del), para o resto do código não mudar.
//
// - Na VPS o disco é o principal: ARQUIVOS_DIR (padrão /var/lib/painel-r1/blob). O nginx entrega o /wp-content/ dali.
// - Enquanto existir BLOB_READ_WRITE_TOKEN, cada arquivo também vai para o Vercel Blob, porque os domínios que ainda
//   passam pela Vercel leem de lá. Se a cópia falhar, o arquivo fica salvo no disco e o vps/copiar-imagens.mjs manda depois.
// - Sem o token (Vercel cancelada), tudo segue só com o disco.
// - Fora da VPS (scripts no computador) não há disco: vai para o Blob, e a VPS busca em até 10 min.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { put as putBlob, list as listBlob, del as delBlob } from '@vercel/blob';

const PADRAO = '/var/lib/painel-r1/blob';
export const DIR = process.env.ARQUIVOS_DIR || (process.platform === 'linux' && fs.existsSync(PADRAO) ? PADRAO : '');
const TOKEN = process.env.BLOB_READ_WRITE_TOKEN || '';
export const temDeposito = Boolean(DIR || TOKEN);
export const PASTAS_SO_DISCO = ['fabrica-tmp/']; // passageiro: nem precisa ir para a Vercel
const soDisco = (p) => PASTAS_SO_DISCO.some((x) => p.startsWith(x));

// aceita "pasta/arquivo.ext", "/pasta/arquivo.ext" ou o endereço completo no Blob
export function caminhoDe(x) {
  let p = String(x || '');
  if (/^https?:\/\//i.test(p)) p = decodeURIComponent(new URL(p).pathname);
  return p.replace(/^\/+/, '');
}
function noDisco(pathname) {
  const p = path.join(DIR, pathname);
  if (!pathname || pathname.includes('\0') || !p.startsWith(DIR + path.sep)) throw new Error('Caminho de arquivo inválido.');
  return p;
}
const aviso = (onde, pathname, e) => console.error(JSON.stringify({ tipo: 'erro', onde, caminho: pathname, msg: e.message }));

export async function put(caminho, corpo, { addRandomSuffix = false, contentType, cacheControlMaxAge, multipart } = {}) {
  let pathname = caminhoDe(caminho);
  const opc = { access: 'public', contentType, cacheControlMaxAge, multipart, token: TOKEN };
  if (!DIR) {
    if (!TOKEN) throw new Error('Sem lugar para guardar arquivos (ARQUIVOS_DIR ou BLOB_READ_WRITE_TOKEN).');
    return putBlob(pathname, corpo, { ...opc, addRandomSuffix, allowOverwrite: !addRandomSuffix });
  }
  if (addRandomSuffix) {
    const ext = path.posix.extname(pathname);
    pathname = `${pathname.slice(0, pathname.length - ext.length)}-${crypto.randomBytes(24).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 30)}${ext}`;
  }
  const destino = noDisco(pathname), tmp = `${destino}.parcial-${crypto.randomBytes(6).toString('hex')}`;
  await fs.promises.mkdir(path.dirname(destino), { recursive: true });
  try {
    await fs.promises.writeFile(tmp, corpo);
    await fs.promises.rename(tmp, destino); // nunca aparece pela metade
  } catch (e) { await fs.promises.rm(tmp, { force: true }); throw e; }
  if (TOKEN && !soDisco(pathname)) {
    try { await putBlob(pathname, corpo, { ...opc, addRandomSuffix: false, allowOverwrite: true }); }
    catch (e) { aviso('deposito-copia-vercel', pathname, e); }
  }
  return { pathname, url: '/' + pathname };
}

// Na VPS devolve tudo de uma vez (sem paginação); cada item tem pathname, url, size e uploadedAt.
export async function list({ prefix = '', cursor, limit = 1000 } = {}) {
  if (!DIR) return listBlob({ prefix, cursor, limit, token: TOKEN });
  const raiz = path.join(DIR, prefix.includes('/') ? prefix.slice(0, prefix.lastIndexOf('/')) : '');
  const itens = await fs.promises.readdir(raiz, { recursive: true, withFileTypes: true }).catch((e) => { if (e.code === 'ENOENT') return []; throw e; });
  const blobs = [];
  for (const i of itens) {
    if (!i.isFile() || /\.parcial-[a-z0-9-]+$/.test(i.name)) continue;
    const p = path.join(i.parentPath, i.name);
    const pathname = path.relative(DIR, p).split(path.sep).join('/');
    if (!pathname.startsWith(prefix)) continue;
    const s = await fs.promises.stat(p).catch(() => null);
    if (s) blobs.push({ pathname, url: '/' + pathname, size: s.size, uploadedAt: s.mtime });
  }
  return { blobs, hasMore: false, cursor: undefined };
}

export async function del(quais) {
  const lista = (Array.isArray(quais) ? quais : [quais]).map(caminhoDe).filter(Boolean);
  if (DIR) for (const p of lista) await fs.promises.rm(noDisco(p), { force: true });
  const naVercel = lista.filter((p) => !soDisco(p));
  if (TOKEN && naVercel.length) {
    try { await delBlob(naVercel, { token: TOKEN }); }
    catch (e) { if (!DIR) throw e; aviso('deposito-apagar-vercel', naVercel[0], e); }
  }
}

// Conteúdo de um arquivo (Buffer) ou null se não existir.
export async function ler(qual) {
  if (DIR) {
    try { return await fs.promises.readFile(noDisco(caminhoDe(qual))); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  if (!/^https:\/\//.test(String(qual))) return null;
  const r = await fetch(qual, { cache: 'no-store' });
  return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}
