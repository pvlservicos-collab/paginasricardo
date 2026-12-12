// Tira do HTML o que não precisa estar dentro dele (rodar de dentro de painel-r1):
//   node --env-file=.env.local scripts/tirar-peso.mjs [--publicar] slug...
// 1. links diretos para o Vercel Blob -> endereço do nosso domínio
// 2. fotos em base64 (inclusive dentro de JavaScript) -> arquivos WebP com o mesmo tamanho em pixels
// 3. PDF embutido (<script type="application/pdf;base64">) -> arquivo
// Sem --publicar só grava o resultado em %TEMP%/leve/<slug>.html para conferir. Publicar guarda backup antes.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import os from 'node:os'; import sharp from 'sharp';
import { put } from '../lib/deposito.mjs'; import { carregarConfig } from '../lib/servidor.mjs';
import { htmlAtual, guardarBackup } from '../lib/otimizar.mjs'; import { atualizarPagina } from '../lib/operacoes.mjs';
const args = process.argv.slice(2), publicar = args.includes('--publicar'), slugs = args.filter((a) => !a.startsWith('--'));
const saida = path.join(os.tmpdir(), 'leve'); fs.mkdirSync(saida, { recursive: true });
const sha = (b) => crypto.createHash('sha1').update(b).digest('hex').slice(0, 16);
const subir = (nome, buf, tipo) => put(nome, buf, { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: tipo }).then(() => '/' + nome);

export async function tirarPeso(h, log = []) {
  // JavaScript guardado inteiro em base64 (eval(atob)): abre, tira as fotos de dentro e fecha de novo
  const pacote = /var s="([A-Za-z0-9+\/=]{60000,})";\(0,eval\)\(new TextDecoder\(\)\.decode\(/.exec(h);
  if (pacote) { const js = Buffer.from(pacote[1], 'base64').toString('utf8'); if (js.includes(';base64,')) h = h.replace(pacote[1], Buffer.from(await tirarPeso(js, log), 'utf8').toString('base64')); }
  const blob = h.match(/https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com(?=\/wp-content\/)/g) || [];
  if (blob.length) { h = h.replace(/https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com(?=\/wp-content\/)/g, ''); log.push(`${blob.length} link(s) da Vercel`); }
  const pdf = /<script id="([\w-]+)" type="application\/pdf;base64">([\s\S]*?)<\/script>/.exec(h);
  if (pdf) {
    const ini = h.indexOf('(function(){try{var el=document.getElementById(\'' + pdf[1] + "')"), fim = h.indexOf('})()', ini);
    const buf = Buffer.from(pdf[2].replace(/\s/g, ''), 'base64');
    if (ini > 0 && fim > ini && buf.subarray(0, 4).toString() === '%PDF') {
      const url = await subir(`wp-content/uploads/pdf/${sha(buf)}.pdf`, buf, 'application/pdf');
      h = (h.slice(0, ini) + `'${url}'` + h.slice(fim + 4)).replace(pdf[0], () => ''); log.push(`PDF ${Math.round(buf.length / 1024)} KB -> ${url}`);
    }
  }
  const unicas = [...new Set(h.match(/data:image\/(?:webp|png|jpe?g|gif|avif);base64,[A-Za-z0-9+/=]{8000,}/g) || [])]; let de = 0, para = 0; const novas = new Map();
  for (const m of unicas) {
    if (h.includes('/*topo*/url(' + m) || h.includes('srcset="' + m)) continue; // foto do topo embutida de propósito (pinta junto com a página)
    const tipo = /image\/([a-z]+)/.exec(m)[1]; const buf = Buffer.from(m.slice(m.indexOf(',') + 1), 'base64'); let out = buf, ext = tipo.replace('jpeg', 'jpg');
    const meta = await sharp(buf).metadata();
    if (tipo !== 'webp' && tipo !== 'gif' && tipo !== 'avif') { const w = await sharp(buf).rotate().webp({ quality: 80, effort: 5 }).toBuffer(); if (w.length < buf.length) { out = w; ext = 'webp'; } }
    const url = await subir(`wp-content/uploads/x/b64/${sha(out)}.${ext}`, out, 'image/' + ext.replace('jpg', 'jpeg')); novas.set(url, meta); de += m.length; para += out.length;
    h = h.split(m).join(url);
  }
  if (unicas.length) {
    log.push(`${unicas.length} foto(s) ${Math.round(de / 1024)} KB de texto -> ${Math.round(para / 1024)} KB em arquivo`);
    const corpo = Math.max(0, h.indexOf('<body')), segunda = h.indexOf('<img', h.indexOf('<img', corpo) + 4); const corte = Math.max(corpo + 0.1 * h.length, segunda); // as 2 primeiras fotos costumam estar na 1ª tela
    h = h.replace(/<img\b[^>]*\bsrc="(\/wp-content\/uploads\/x\/b64\/[0-9a-f]{16}\.\w+)"[^>]*>/g, (t, u, pos) => {
      const d = novas.get(u); if (!d) return t;
      if (!/\sstyle\s*=/.test(t) && !(/\swidth=/.test(t) && /\sheight=/.test(t))) t = t.replace(/^<img/, `<img style="aspect-ratio:auto ${d.width}/${d.height}"`); // guarda o lugar da foto até ela chegar
      if (pos > corte && !/\sloading=/.test(t) && !/fetchpriority/.test(t)) t = t.replace(/^<img/, '<img loading="lazy" decoding="async"');
      return t;
    });
  }
  return h;
}
if (path.basename(process.argv[1]) === 'tirar-peso.mjs') {
  const cfg = await carregarConfig();
  for (const s of slugs) {
    const p = cfg.paginas.find((x) => x.slug === s); if (!p) { console.log(s, 'não achei'); continue; }
    const html = await htmlAtual(p), log = []; const novo = await tirarPeso(html, log);
    fs.writeFileSync(path.join(saida, s + '.html'), novo);
    if (publicar && novo !== html) {
      if ((await htmlAtual(p)) !== html) { console.log(s, 'mudou no meio, pulei'); continue; }
      await guardarBackup(p, html); await atualizarPagina(s, { html: novo }, { login: 'claude', papel: 'admin', origem: 'claude', ip: 'local' });
    }
    console.log(s, Math.round(html.length / 1024) + ' -> ' + Math.round(novo.length / 1024) + ' KB', publicar && novo !== html ? 'PUBLICADA' : '', '|', log.join(' · '));
  }
  process.exit(0);
}
