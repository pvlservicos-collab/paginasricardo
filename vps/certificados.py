#!/usr/bin/env python3
"""HTTPS (Let's Encrypt) dos domínios de vps/dominios.txt, emitido ANTES do DNS sair da Vercel.

Para cada domínio sem certificado bom (ou a menos de 30 dias de vencer) abre um pedido e espera um destes sinais:
  1. o TXT _acme-challenge.DOMINIO com o valor do pedido apareceu no DNS (dá para fazer com o site ainda na Vercel); ou
  2. o domínio já chega nesta VPS (o próprio pedido responde em http://DOMINIO/.well-known/acme-challenge/...).
Quando aparece, emite, grava em /etc/painel-r1/certs/DOMINIO/ e recarrega o nginx. Depois da virada, a renovação é
sempre pelo caminho 2, sem ninguém mexer em nada. Os TXT pendentes ficam em /etc/painel-r1/certs/txt-pendentes.txt.
Usa a conta que o certbot desta VPS já tem na Let's Encrypt. Serviço: painel-certificados.

  certificados.py            fica rodando (serviço)
  certificados.py situacao   mostra a situação de cada domínio
"""
import datetime, glob, http.client, json, os, subprocess, sys, time
import dns.message, dns.query, dns.rdatatype, dns.resolver
import josepy as jose
from acme import challenges, client, crypto_util, messages
from cryptography import x509
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CERTS = '/etc/painel-r1/certs'
WEB = '/var/www/acme-painel/.well-known/acme-challenge'
PENDENTES = f'{CERTS}/txt-pendentes.txt'
DIRETORIO = 'https://acme-v02.api.letsencrypt.org/directory'
RENOVAR_DIAS = 30
agora = lambda: datetime.datetime.now(datetime.timezone.utc)


def dominios():
    with open(f'{RAIZ}/vps/dominios.txt', encoding='utf8') as f:
        return [l.strip() for l in f if l.strip() and not l.startswith('#')]


def validade(h):
    """Dias que faltam no certificado definitivo; -1 = ainda é o provisório."""
    try:
        with open(f'{CERTS}/{h}/fullchain.pem', 'rb') as f:
            c = x509.load_pem_x509_certificate(f.read())
    except (OSError, ValueError):
        return -1
    return -1 if c.issuer == c.subject else (c.not_valid_after_utc - agora()).days


def gravar(caminho, texto, modo=0o600):
    tmp = caminho + '.novo'
    with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, modo), 'w') as f:
        f.write(texto)
    os.replace(tmp, caminho)


def conectar():
    d = glob.glob('/etc/letsencrypt/accounts/acme-v02.api.letsencrypt.org/directory/*')[0]
    with open(d + '/private_key.json') as f:
        chave = jose.JWK.from_json(json.load(f))
    with open(d + '/regr.json') as f:
        conta = messages.RegistrationResource.from_json(json.load(f))
    rede = client.ClientNetwork(chave, account=conta, user_agent='painel-certificados')
    return client.ClientV2(client.ClientV2.get_directory(DIRETORIO, rede), rede), chave


# ---- DNS: pergunta direto aos servidores oficiais da zona, sem cache no meio ----
_ns = {}
def oficiais(h):
    if h not in _ns or time.time() - _ns[h][0] > 3600:
        zona = dns.resolver.zone_for_name(h)
        ips = [a.address for ns in dns.resolver.resolve(zona, 'NS') for a in dns.resolver.resolve(ns.target, 'A')]
        _ns[h] = (time.time(), ips)
    return _ns[h][1]


def perguntar(nome, tipo, h, quantos=2):
    """Uma resposta (lista de textos) por servidor oficial consultado."""
    saida = []
    for ip in oficiais(h)[::max(1, len(oficiais(h)) // quantos)][:quantos]:
        r = dns.query.udp(dns.message.make_query(nome, tipo), ip, timeout=4)
        saida.append([b''.join(x.strings).decode() if tipo == 'TXT' else x.to_text()
                      for rr in r.answer if rr.rdtype == dns.rdatatype.from_text(tipo) for x in rr])
    return saida


def chega_aqui(h, token, esperado):
    for ips, alvo in zip(perguntar(h, 'A', h), perguntar(h, 'CNAME', h)):
        if not ips and alvo and 'vercel' not in alvo[0]:  # CNAME para o nome da VPS
            ips = [x.address for x in dns.resolver.resolve(alvo[0], 'A')]
        if not ips:
            return False  # ainda é CNAME para a Vercel
        c = http.client.HTTPConnection(ips[0], 80, timeout=5)
        try:
            c.request('GET', f'/.well-known/acme-challenge/{token}', headers={'Host': h})
            r = c.getresponse()
            if r.status != 200 or r.read(500).decode(errors='replace').strip() != esperado:
                return False
        except OSError:
            return False
        finally:
            c.close()
    return True


def novo_pedido(acme, chave, h):
    k = ec.generate_private_key(ec.SECP256R1())
    pem = k.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    ordem = acme.new_order(crypto_util.make_csr(pem, [h]))
    autz = ordem.authorizations[0]
    p = {'ordem': ordem, 'pem': pem.decode(), 'vence': autz.body.expires, 'valido': autz.body.status == messages.STATUS_VALID}
    for d in autz.body.challenges:
        if isinstance(d.chall, challenges.DNS01):
            p['dns'], p['txt'] = d, d.chall.validation(chave)
        elif isinstance(d.chall, challenges.HTTP01):
            p['http'], p['token'] = d, d.chall.encode('token')
            p['resposta'] = d.chall.validation(chave)
            gravar(f'{WEB}/{p["token"]}', p['resposta'], 0o644)
    return p


def emitir(acme, chave, h, p, como):
    print(f'{h}: emitindo ({como})')
    if como != 'já validado':
        d = p['dns'] if como == 'TXT' else p['http']
        acme.answer_challenge(d, d.chall.response(chave))
    pronto = acme.poll_and_finalize(p['ordem'], datetime.datetime.now() + datetime.timedelta(seconds=90))
    gravar(f'{CERTS}/{h}/privkey.pem.prox', p['pem'])
    gravar(f'{CERTS}/{h}/fullchain.pem.prox', pronto.fullchain_pem)
    os.replace(f'{CERTS}/{h}/privkey.pem.prox', f'{CERTS}/{h}/privkey.pem')
    os.replace(f'{CERTS}/{h}/fullchain.pem.prox', f'{CERTS}/{h}/fullchain.pem')
    subprocess.run(['nginx', '-t', '-q'], check=True)
    subprocess.run(['systemctl', 'reload', 'nginx'], check=True)
    print(f'{h}: certificado no ar, vence em {validade(h)} dias')


def anotar(pedidos):
    linhas = [f'_acme-challenge.{h}\tTXT\t{p["txt"]}\t(vale até {p["vence"]:%d/%m/%Y %H:%M} UTC)' for h, p in pedidos.items() if 'txt' in p]
    gravar(PENDENTES, '\n'.join(linhas) + ('\n' if linhas else ''))


def servico():
    acme = chave = None
    pedidos, espera = {}, {}
    while True:
        faltam = [h for h in dominios() if validade(h) < RENOVAR_DIAS]
        mudou = False
        for h in list(pedidos):
            if h not in faltam:
                del pedidos[h]; mudou = True
        for h in faltam:
            if time.time() < espera.get(h, 0):
                continue
            try:
                if acme is None:
                    acme, chave = conectar()
                p = pedidos.get(h)
                if p is None or p['vence'] < agora():
                    p = pedidos[h] = novo_pedido(acme, chave, h); mudou = True
                como = None
                if p['valido']:
                    como = 'já validado'
                elif chega_aqui(h, p['token'], p['resposta']):
                    como = 'domínio na VPS'
                elif all(p['txt'] in r for r in perguntar(f'_acme-challenge.{h}', 'TXT', h)):
                    como = 'TXT'
                if como:
                    try:
                        emitir(acme, chave, h, p, como)
                    finally:
                        pedidos.pop(h, None); mudou = True  # deu certo ou não, este pedido acabou
            except Exception as e:
                # 5 recusas por hora no mesmo domínio bloqueiam: espera 15 min depois de cada erro
                print(f'{h}: {type(e).__name__}: {str(e)[:300]}')
                espera[h] = time.time() + (15 * 60 if h not in pedidos else 60)
        if mudou:
            anotar(pedidos)
        # vigiando a virada: a cada 5 s; tudo em dia: de hora em hora
        time.sleep(5 if faltam else 3600)


def situacao():
    for h in dominios():
        d = validade(h)
        print(f'{h:45} {"certificado pronto, " + str(d) + " dias" if d >= 0 else "aguardando TXT ou virada do DNS"}')


if __name__ == '__main__':
    situacao() if sys.argv[1:] == ['situacao'] else servico()
