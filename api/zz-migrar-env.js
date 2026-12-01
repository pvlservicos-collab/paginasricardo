// TEMPORÁRIO (01/12/2026): leva para a VPS as variáveis "sensíveis" da Vercel, que a CLI não devolve.
// Responde só com o conteúdo criptografado para a chave pública da VPS (RSA-OAEP + AES-256-GCM): a chave privada
// existe apenas em /root/migrar-env.key na VPS. Quem chamar isto sem ela recebe só um bloco ilegível.
// Apagar este arquivo logo depois da cópia.
import crypto from 'node:crypto';

const PUB = `-----BEGIN PUBLIC KEY-----
MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEA3QneYvJvP0eRp6bWNCN9
S4JwMVOod+zLYSpddL/gvIeF9HeC3tybW2MYIA/5fk1g18QaHxoc4Mwxu3e49V/6
yG4MLg7fJR265ONA6aqDSpb81GEdkEbwlDvF5jPT1slDlcNnvrc+gmMooQMC4qHT
YpHDcdiNsyQVRDtPESfZHektyZwr0CCuqINxMw6h5H+Jd6fnyNtfnH6HWPeAonF/
Vgc4cuN5Q9xGNf+HY5Hpv/HkQcj+aSd123C6yIfcuDDy/3CdKy06HbBU2Pwsxjb1
GhHmeZl7UYjx6G8ZTA5c60kTBzdLnWmKrIdpFsGYjVXEXykSqHQNBu3cRW80+lh6
wtzEOPFwUvoWwFQKT6TDBwMTCS6Y6jibLHMfAtsDdcdGXTQ8+8sHhm2BM/F52ehc
pJB0zoKkOVHJttc2LOIrKVepnQU7UddcRM6tA8v0M/TeJfUVQkC52dI/JhIwW2XG
mAopQY34B67PKmoQL7CrqFHB72Cqoa18FVCJMReReRXfAgMBAAE=
-----END PUBLIC KEY-----`;
const NOMES = ['ANTHROPIC_API_KEY', 'ELEVENLABS_API_KEY', 'GEMINI_API_KEY', 'GEMINI_MODELO', 'ROTA_SEGREDO', 'ROTA_ADMIN_CHAVE'];

export function GET() {
  const dados = Buffer.from(JSON.stringify(Object.fromEntries(NOMES.map((n) => [n, process.env[n] || '']))));
  const chave = crypto.randomBytes(32), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chave, iv);
  const enc = Buffer.concat([c.update(dados), c.final()]);
  const corpo = {
    chave: crypto.publicEncrypt({ key: PUB, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, chave).toString('base64'),
    iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), dados: enc.toString('base64'),
  };
  return new Response(JSON.stringify(corpo), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
