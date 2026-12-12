// Servidor do painel na VPS (dez/2026): faz o papel da Vercel para tudo o que é dinâmico.
//
// A Vercel continua recebendo os domínios (o DNS aponta para ela), mas só entrega os arquivos estáticos que a VPS
// gera e manda pronto (vps/publicar.sh), e repassa o resto para cá (vps/vercel-fino.mjs). Este servidor:
//   - lê o vercel.json do repositório e aplica as mesmas regras, na mesma ordem da Vercel:
//     redirects → headers → arquivo do dist/ (com cleanUrls) → rewrites (função da pasta api/, arquivo ou outro site) → 404;
//   - roda as funções da pasta api/ (export GET/POST/... com Request e Response da web), sem limite de tempo;
//   - entende quem está atrás da Vercel: o domínio original vem em x-forwarded-host e o IP do visitante em
//     x-vercel-forwarded-for (a Vercel manda os dois quando repassa).
// Sozinho (DNS direto na VPS, sem Vercel na frente) ele também serve tudo, inclusive as páginas do dist/_p/.
import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pathToRegexp } from 'path-to-regexp';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(RAIZ, 'dist');
const PORTA = Number(process.env.PORT) || 3020;
const HOST_ESCUTA = process.env.HOST || '127.0.0.1';
const CONFIG = JSON.parse(await fs.readFile(path.join(RAIZ, 'vercel.json'), 'utf8'));
const TIPOS = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', xml: 'application/xml', svg: 'image/svg+xml', png: 'image/png',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', ico: 'image/x-icon', mp4: 'video/mp4',
  webm: 'video/webm', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', pdf: 'application/pdf', webmanifest: 'application/manifest+json',
};

/* ---------------- regras do vercel.json ---------------- */
// Cada source vira uma regex (path-to-regexp, a mesma sintaxe da Vercel). "has"/"missing" de host são regex inteiras
// e os grupos com nome viram parâmetros (ex.: :host).
function compilar(regra) {
  const chaves = [];
  const re = pathToRegexp(regra.source, chaves, { strict: true });
  return { ...regra, re, chaves };
}
const REDIRECTS = (CONFIG.redirects || []).map(compilar);
const REWRITES = (CONFIG.rewrites || []).map(compilar);
const HEADERS = (CONFIG.headers || []).map(compilar);

function casar(regra, caminho, host) {
  const m = regra.re.exec(caminho);
  if (!m) return null;
  const params = {};
  regra.chaves.forEach((k, i) => { if (m[i + 1] !== undefined) params[k.name] = m[i + 1]; });
  for (const c of regra.has || []) {
    if (c.type !== 'host') return null;
    const mm = new RegExp(`^(?:${c.value})$`).exec(host);
    if (!mm) return null;
    Object.assign(params, mm.groups || {});
  }
  for (const c of regra.missing || []) {
    if (c.type === 'host' && new RegExp(`^(?:${c.value})$`).test(host)) return null;
  }
  return params;
}
// troca :nome e :nome* pelos valores (os repetidos já vêm com as barras)
const preencher = (destino, params) => destino.replace(/:([A-Za-z0-9_]+)\*?/g, (t, nome) => (nome in params ? params[nome] : t));
// a Vercel repassa a query original junto (a do destino tem prioridade)
function juntarQuery(destino, queryOriginal) {
  const [base, hash = ''] = destino.split('#');
  const u = new URL(base, 'http://x.invalid');
  for (const [k, v] of new URLSearchParams(queryOriginal)) if (!u.searchParams.has(k)) u.searchParams.append(k, v);
  const ext = /^https?:\/\//.test(base);
  const q = u.searchParams.toString();
  return (ext ? `${u.origin}${u.pathname}` : u.pathname) + (q ? '?' + q : '') + (hash ? '#' + hash : '');
}

/* ---------------- arquivos do dist/ ---------------- */
async function acharArquivo(caminho) {
  let limpo;
  try { limpo = decodeURIComponent(caminho); } catch { return null; }
  if (limpo.includes('\0') || limpo.split('/').includes('..')) return null;
  const tentativas = limpo.endsWith('/') ? [limpo + 'index.html'] : [limpo, limpo + '.html', limpo + '/index.html'];
  for (const t of tentativas) {
    const p = path.join(DIST, t);
    if (!p.startsWith(DIST)) continue;
    // abre já aqui: se a publicação trocar o dist/ no meio, a resposta segue inteira com o arquivo que foi aberto
    let f;
    try {
      f = await fs.open(p);
      const s = await f.stat();
      if (s.isFile()) return { p, s, f };
      await f.close();
    } catch { await f?.close().catch(() => {}); }
  }
  return null;
}
function servirArquivo(req, res, { p, s, f }, cabecalhos, status = 200) {
  const ext = path.extname(p).slice(1).toLowerCase();
  const etag = `W/"${s.size.toString(16)}-${Math.floor(s.mtimeMs).toString(16)}"`;
  const h = { 'Content-Type': TIPOS[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate', 'Access-Control-Allow-Origin': '*', ETag: etag,
    'Last-Modified': s.mtime.toUTCString(), ...cabecalhos };
  if (status === 200 && req.headers['if-none-match'] === etag) { f.close().catch(() => {}); res.writeHead(304, h); res.end(); return; }
  res.writeHead(status, { ...h, 'Content-Length': s.size });
  if (req.method === 'HEAD') { f.close().catch(() => {}); res.end(); return; }
  const corpo = f.createReadStream(); // fecha o arquivo sozinho no fim
  corpo.on('error', () => res.destroy());
  res.on('close', () => corpo.destroy());
  corpo.pipe(res);
}
async function naoAchou(req, res, cabecalhos) {
  const a = await acharArquivo('/404.html');
  if (a) return servirArquivo(req, res, a, { ...cabecalhos, 'Cache-Control': 'public, max-age=0, must-revalidate' }, 404);
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...cabecalhos }).end('Página não encontrada.');
}

/* ---------------- funções da pasta api/ ---------------- */
const modulos = new Map();
async function carregarFuncao(nome) {
  if (modulos.has(nome)) return modulos.get(nome);
  let mod = null;
  for (const t of [`${nome}.js`, `${nome}.mjs`, `${nome}/index.js`, `${nome}/index.mjs`]) {
    const p = path.join(RAIZ, 'api', t);
    if (!p.startsWith(path.join(RAIZ, 'api'))) break;
    try { await fs.access(p); mod = await import(pathToFileURL(p).href); break; } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  modulos.set(nome, mod);
  return mod;
}
const SEM_CORPO = new Set(['GET', 'HEAD']);
async function rodarFuncao(req, res, urlInterna, ctx, cabecalhos) {
  const u = new URL(urlInterna, 'http://x.invalid');
  const nome = u.pathname.replace(/^\/api\//, '').replace(/\/+$/, '');
  if (!nome || nome.split('/').some((x) => !x || x.startsWith('.'))) return naoAchou(req, res, cabecalhos);
  const mod = await carregarFuncao(nome);
  if (!mod) return naoAchou(req, res, cabecalhos);
  const metodo = req.method.toUpperCase();
  const fn = mod[metodo] || (metodo === 'HEAD' ? mod.GET : null) || mod.default;
  if (typeof fn !== 'function') { res.writeHead(405, { 'Content-Type': 'application/json', ...cabecalhos }).end('{"erro":"Método não permitido."}'); return; }

  // a função enxerga o domínio e o IP originais, como na Vercel
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v == null || k === 'connection' || k === 'keep-alive' || k === 'transfer-encoding') continue;
    headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  }
  headers.set('host', ctx.host);
  headers.set('x-forwarded-host', ctx.host);
  headers.set('x-forwarded-proto', 'https');
  headers.set('x-real-ip', ctx.ip);
  headers.set('x-forwarded-for', ctx.ip);
  const request = new Request(`https://${ctx.host}${u.pathname}${u.search}`, {
    method: metodo, headers,
    body: SEM_CORPO.has(metodo) ? undefined : Readable.toWeb(req), duplex: 'half',
  });
  // Conexão viva: a Vercel corta o repasse se a VPS não mandar o 1º byte em 120 s. Nas rotas de MANTER_VIVA (Gemini da
  // Fábrica, até 4 min), depois de 100 s a resposta sai como 200 JSON com espaços a cada 20 s (JSON aceita espaço antes)
  // e "x-manter-viva: 1"; o status real vai no corpo ({"erro": ...}) e a tela da Fábrica confere isso.
  let vivo = null;
  if (MANTER_VIVA.has(u.pathname.replace(/\/+$/, ''))) {
    vivo = setTimeout(() => {
      if (res.headersSent) return;
      res.writeHead(200, { ...cabecalhos, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Manter-Viva': '1' });
      res.write(' ');
      vivo = setInterval(() => res.write(' '), 20000);
    }, Number(process.env.MANTER_VIVA_MS) || 100000);
  }
  let resposta;
  try {
    resposta = await fn(request);
  } catch (e) {
    console.error(JSON.stringify({ tipo: 'erro', onde: 'servidor-vps', rota: u.pathname, msg: e.message, pilha: String(e.stack || '').slice(0, 600) }));
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json', ...cabecalhos }).end('{"erro":"Erro inesperado."}');
    else res.end('{"erro":"Erro inesperado."}');
    return;
  } finally {
    clearTimeout(vivo); clearInterval(vivo);
  }
  if (!(resposta instanceof Response)) resposta = new Response(resposta == null ? null : String(resposta));
  if (res.headersSent) { // já em conexão viva: só o corpo (com "erro" se não deu certo)
    let corpo = await resposta.text().catch(() => '');
    if (!resposta.ok && !/"erro"/.test(corpo)) corpo = JSON.stringify({ erro: `Erro ${resposta.status}` });
    res.end(corpo);
    return;
  }
  enviarResposta(req, res, resposta, cabecalhos);
}
const MANTER_VIVA = new Set((process.env.MANTER_VIVA || '/api/fabrica').split(','));

function enviarResposta(req, res, resposta, cabecalhos, { tirar = [] } = {}) {
  const h = {};
  resposta.headers.forEach((v, k) => { if (k !== 'set-cookie' && !tirar.includes(k)) h[k] = v; });
  const cookies = resposta.headers.getSetCookie ? resposta.headers.getSetCookie() : [];
  if (cookies.length) h['set-cookie'] = cookies;
  // cabeçalhos do vercel.json valem por cima (como na Vercel)
  for (const [k, v] of Object.entries(cabecalhos)) h[k.toLowerCase()] = v;
  res.writeHead(resposta.status, h);
  if (!resposta.body || req.method === 'HEAD') { res.end(); return; }
  Readable.fromWeb(resposta.body).on('error', () => res.destroy()).pipe(res);
}

/* ---------------- outro site (rewrite externo) ---------------- */
async function repassar(req, res, destino, ctx, cabecalhos) {
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (['host', 'connection', 'keep-alive', 'transfer-encoding', 'accept-encoding'].includes(k) || v == null) continue;
    headers[k] = Array.isArray(v) ? v.join(', ') : v;
  }
  headers['x-forwarded-host'] = ctx.host;
  headers['x-vercel-forwarded-for'] = ctx.ip;
  const metodo = req.method.toUpperCase();
  let r;
  try {
    r = await fetch(destino, { method: metodo, headers, redirect: 'manual', body: SEM_CORPO.has(metodo) ? undefined : Readable.toWeb(req), duplex: 'half', signal: AbortSignal.timeout(120000) });
  } catch (e) {
    console.error(JSON.stringify({ tipo: 'erro', onde: 'servidor-vps', repasse: destino.slice(0, 120), msg: e.message }));
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8', ...cabecalhos }).end('Falha ao buscar o conteúdo.');
    return;
  }
  // o fetch já descompactou o corpo: não repassa tamanho nem compressão originais
  enviarResposta(req, res, r, cabecalhos, { tirar: ['content-encoding', 'content-length', 'transfer-encoding', 'connection'] });
}

/* ---------------- cada requisição ---------------- */
function contexto(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  const ipVercel = String(req.headers['x-vercel-forwarded-for'] || '').split(',')[0].trim();
  const ipXff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return { host, ip: (ipVercel || ipXff || req.socket.remoteAddress || '').slice(0, 64) };
}

async function atender(req, res) {
  const ctx = contexto(req);
  const bruto = req.url || '/';
  const i = bruto.indexOf('?');
  let caminho = i < 0 ? bruto : bruto.slice(0, i);
  const query = i < 0 ? '' : bruto.slice(i + 1);
  if (!caminho.startsWith('/')) caminho = '/' + caminho;

  // trailingSlash: false e cleanUrls: true (308, como a Vercel)
  if (CONFIG.trailingSlash === false && caminho.length > 1 && caminho.endsWith('/')) {
    res.writeHead(308, { Location: caminho.replace(/\/+$/, '') + (query ? '?' + query : '') }).end(); return;
  }
  if (CONFIG.cleanUrls && /\.html$/i.test(caminho) && !caminho.startsWith('/api/') && !caminho.startsWith('/_p/')) {
    const semExt = caminho.replace(/(\/index)?\.html$/i, '') || '/';
    res.writeHead(308, { Location: semExt + (query ? '?' + query : '') }).end(); return;
  }

  // 1) redirects
  for (const r of REDIRECTS) {
    const params = casar(r, caminho, ctx.host);
    if (!params) continue;
    const destino = juntarQuery(preencher(r.destination, params), query);
    res.writeHead(r.statusCode || (r.permanent ? 308 : 307), { Location: destino }).end(); return;
  }
  // 2) headers que valem para este caminho
  const cabecalhos = {};
  for (const r of HEADERS) if (casar(r, caminho, ctx.host)) for (const { key, value } of r.headers) cabecalhos[key] = value;

  // 3) arquivo do dist/
  if (!caminho.startsWith('/api/')) {
    const a = await acharArquivo(caminho);
    if (a) return servirArquivo(req, res, a, cabecalhos);
  }
  // função chamada direto (/api/...)
  if (caminho.startsWith('/api/')) return rodarFuncao(req, res, caminho + (query ? '?' + query : ''), ctx, cabecalhos);

  // 4) rewrites, na ordem
  for (const r of REWRITES) {
    const params = casar(r, caminho, ctx.host);
    if (!params) continue;
    const destino = juntarQuery(preencher(r.destination, params), query);
    // sem o Vercel Blob (Vercel cancelada), imagem que não está no disco não existe
    if (/\.blob\.vercel-storage\.com\//.test(destino) && !process.env.BLOB_READ_WRITE_TOKEN) return naoAchou(req, res, cabecalhos);
    if (/^https?:\/\//.test(destino)) return repassar(req, res, destino, ctx, cabecalhos);
    const [dCaminho] = destino.split('?');
    if (dCaminho.startsWith('/api/')) return rodarFuncao(req, res, destino, ctx, cabecalhos);
    const a = await acharArquivo(dCaminho);
    if (a) return servirArquivo(req, res, a, cabecalhos);
    return naoAchou(req, res, cabecalhos); // rewrite para arquivo que não existe = 404 (igual à Vercel)
  }
  return naoAchou(req, res, cabecalhos);
}

const servidor = http.createServer((req, res) => {
  atender(req, res).catch((e) => {
    console.error(JSON.stringify({ tipo: 'erro', onde: 'servidor-vps', url: (req.url || '').slice(0, 200), msg: e.message }));
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Erro inesperado.');
    else res.destroy();
  });
});
servidor.requestTimeout = 0; // funções longas (fábrica, backup) não têm limite aqui
servidor.headersTimeout = 60000;
servidor.keepAliveTimeout = 65000;
servidor.listen(PORTA, HOST_ESCUTA, () => console.log(JSON.stringify({ tipo: 'evento', acao: 'servidor_vps_no_ar', porta: PORTA, rewrites: REWRITES.length })));

// Reinício sem derrubar quem está no meio: para de aceitar gente nova (o nginx passa para a outra instância),
// termina o que está em andamento e sai (no máximo 60 s).
process.on('SIGTERM', () => {
  servidor.close(() => process.exit(0));
  servidor.closeIdleConnections();
  setInterval(() => servidor.closeIdleConnections(), 500).unref();
  setTimeout(() => process.exit(0), 60000).unref();
});
