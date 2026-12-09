// Apaga da Vercel os deploys antigos do projeto (cada um guarda as ~1.300 páginas e a Vercel cobra o armazenamento).
// Ficam os N mais novos (padrão 10) e nunca sai o que está no ar nem um que ainda esteja sendo montado.
//   node vps/faxina-vercel.mjs [N]      (usa VERCEL_TOKEN, VERCEL_PROJECT_ID e VERCEL_ORG_ID)
const MANTER = Math.max(3, Number(process.argv[2]) || 10);
const { VERCEL_TOKEN: TOKEN, VERCEL_PROJECT_ID: PROJETO, VERCEL_ORG_ID: TIME } = process.env;
if (!TOKEN || !PROJETO || !TIME) { console.error('faltam VERCEL_TOKEN, VERCEL_PROJECT_ID ou VERCEL_ORG_ID'); process.exit(1); }
const api = (caminho, opcoes = {}) => fetch(`https://api.vercel.com${caminho}${caminho.includes('?') ? '&' : '?'}teamId=${TIME}`, {
  ...opcoes, headers: { Authorization: `Bearer ${TOKEN}` }, signal: AbortSignal.timeout(30000),
});

// o que está no ar agora
const rp = await api(`/v9/projects/${PROJETO}`);
if (!rp.ok) throw new Error('projeto: ' + rp.status);
const noAr = new Set(Object.values((await rp.json()).targets || {}).map((t) => t?.id).filter(Boolean));

const todos = [];
for (let ate = '', i = 0; i < 50; i++) {
  const r = await api(`/v6/deployments?projectId=${PROJETO}&limit=100${ate}`);
  if (!r.ok) throw new Error('lista: ' + r.status);
  const j = await r.json();
  todos.push(...j.deployments);
  if (!j.pagination?.next) break;
  ate = `&until=${j.pagination.next}`;
}
todos.sort((a, b) => b.created - a.created);
const prontos = todos.filter((d) => d.state === 'READY' && d.target === 'production');
// VERCEL_DEPLOYS_FIXOS (ids separados por vírgula): nunca saem (ex.: o último deploy de antes da virada, para voltar)
const fixos = String(process.env.VERCEL_DEPLOYS_FIXOS || '').split(',').map((s) => s.trim()).filter(Boolean);
const ficam = new Set([...prontos.slice(0, MANTER).map((d) => d.uid), ...noAr, ...fixos]);
const saem = todos.filter((d) => !ficam.has(d.uid) && ['READY', 'ERROR', 'CANCELED'].includes(d.state));
if (!noAr.size && saem.length) { console.error('não achei o deploy que está no ar; não apago nada'); process.exit(1); }

// A Vercel limita as exclusões (429). Sem --esperar: para e o resto sai na próxima publicação (não segura o flock do publicar.sh).
// Com --esperar: aguarda a liberação (x-ratelimit-reset / retry-after) e continua.
const ESPERAR = process.argv.includes('--esperar');
let apagados = 0;
for (let i = 0; i < saem.length; i++) {
  const d = saem[i];
  const r = await api(`/v13/deployments/${d.uid}`, { method: 'DELETE' });
  if (r.ok) { apagados++; continue; }
  if (r.status !== 429) { console.error('não apagou', d.uid, r.status); continue; }
  if (!ESPERAR) { console.error(`limite da Vercel (429): ${saem.length - i} ficam para a próxima`); break; }
  const reset = r.headers.get('x-ratelimit-reset') ? Number(r.headers.get('x-ratelimit-reset')) * 1000 - Date.now() : NaN;
  const espera = Math.min(Math.max(reset || Number(r.headers.get('retry-after')) * 1000 || 60000, 5000), 15 * 60000);
  await new Promise((ok) => setTimeout(ok, espera));
  i--;
}
console.log(JSON.stringify({ tipo: 'faxina-vercel', total: todos.length, ficaram: todos.length - apagados, apagados }));
