# Painel de Páginas · Grupo R1

Painel para gerenciar as páginas do Ricardo Nunes: ver todas em grade, lista ou funil (com o criativo ao lado para comparar a copy), conferir se estão no ar, ver métricas por página, ativar/desativar, trocar a URL e trocar o HTML colando direto no painel.

**Endereço:** https://ricardonunes.grupor1.com/painel · os usuários ficam no banco (veja *Usuários e segurança*).

## Como funciona

- **Banco de dados (Neon Postgres) + Vercel Blob**, conectados ao projeto em Vercel → Storage. A Vercel cria sozinha as variáveis (`DATABASE_URL` e `BLOB_READ_WRITE_TOKEN`); não precisa configurar nada à mão.
- Tudo o que o painel muda (HTML, URL, ativar/desativar, pixel, Clarity, criativo) é gravado no banco e **entra no ar em segundos, sem deploy**. As imagens dos criativos ficam no Blob.
- Na primeira vez que o site roda com o banco, ele copia para o banco o que está em `paginas/` e `criativos/`. Depois disso, **quem manda é o banco**: mudar arquivos em `paginas/` no GitHub não altera mais as páginas no ar (use o painel).
- As páginas são entregues pela função `api/servir.js` (região São Paulo, `gru1`), com cache de 60 s na CDN (alterações aparecem no site em até ~1 min) e de 5 s na memória. O visitante recebe o HTML pronto, sem nenhum código do painel.
- O build só envolve o HTML colado num documento completo (`<!doctype>`, `<head>`), levando para o `<head>` as tags `<meta>`/`<link>` do topo, e acrescenta o Pixel da Meta (no `<head>`) e o Clarity (no fim do `<body>`), se configurados. O conteúdo da página não é alterado.
- O Clarity só baixa no primeiro toque, rolagem ou tecla do visitante, ou 3 segundos depois de a página terminar de abrir (o que vier primeiro).
- **Atenção:** o pixel tem *permissões de tráfego* na Meta (Gerenciador de Eventos → Configurações → Permissões de tráfego). Ele só dispara nos domínios liberados lá — libere `ricardonunes.grupor1.com` lá.
- As visitas podem ser contadas **no servidor** (`middleware.desligado.js`, desligado enquanto não houver Redis — ele gastava uma execução por visita sem gravar nada). Nenhum script de métrica é colocado na página.

## Estrutura

```
paginas/            ← suas páginas (.html) + paginas.json (título, URL, ativa, ordem, criativo)
public/wp-content/  ← imagens e vídeos das páginas (mesmos caminhos do WordPress)
criativos/          ← imagens dos anúncios (só o painel vê, não são publicadas)
painel/             ← o painel (HTML, CSS e JS)
api/                ← funções do painel na Vercel
lib/                ← regras compartilhadas
scripts/            ← build, servidor local e download de imagens
middleware.desligado.js ← contador de visitas no servidor (renomeie para middleware.js ao ligar o Redis)
vercel.json
```

**Subir página nova:** coloque o `.html` em `paginas/` e faça o push. Ela aparece no painel ativa, com a URL igual ao nome do arquivo (ex.: `black10x-v6.html` → `/black10x-v6`). Também dá para criar pelo botão **Nova página**.

## Imagens (Vercel Blob)

- Todas as imagens e vídeos do site ficam no **Vercel Blob** (pasta `wp-content/uploads/`). O site entrega `/wp-content/uploads/...` direto do Blob (rewrite no `vercel.json`), então as páginas usam sempre o mesmo endereço.
- No painel, **Imagens**: arraste, cole (Ctrl+V) ou escolha; JPG/PNG viram WEBP automaticamente; depois é só **Copiar link** e usar na página. Apagar só é permitido ao admin e quando nenhuma página usa a imagem.
- Os **criativos** (Funil) também ficam no Blob; o banco guarda o link.
- `public/wp-content/` no repositório é só uma cópia de segurança. Para subir essa pasta de novo para o Blob: `npm run imagens` (usa o `BLOB_READ_WRITE_TOKEN` do `.env.local`).

## Conector do Claude (MCP)

- Endereço: `https://ricardonunes.grupor1.com/api/mcp` (no Claude: Configurações → Conectores → Adicionar conector personalizado). Tutorial em PDF na pasta do projeto.
- Login por OAuth: o Claude abre `/api/oauth/autorizar`, a pessoa entra com o usuário do painel e o Claude recebe um token de 1 h (renovado sozinho por até 30 dias). O Claude nunca vê a senha; trocar a senha derruba as conexões.
- Ferramentas: `listar_opcoes`, `listar_paginas`, `ver_pagina`, `criar_pagina` (exige o domínio escolhido pelo usuário), `atualizar_pagina` (HTML, título, URL, domínio, ativa, pixel, Clarity), `excluir_pagina` (exige `confirmar=true`), `analisar_imagens` (no app × domínios externos), `migrar_imagens` (traz as externas para o Blob e troca os links), `importar_imagem`, `listar_imagens`.
- Mesmas regras e permissões do painel (lib/operacoes.mjs); tudo vai para a tabela `eventos` com `origem: claude`; limite de 300 alterações por hora por usuário; download de imagens bloqueia endereços internos (anti-SSRF) e só aceita JPG/PNG/WEBP/GIF/AVIF.

## API de Conversões da Meta e Google Tag Manager

- **API de Conversões:** se existir a variável `META_CAPI_TOKEN_<id do pixel>` na Vercel (secreta), cada PageView sai também pelo servidor (`/api/capi`), com o mesmo `eventID` do pixel do navegador (a Meta deduplica). A página só manda um beacon de ~300 bytes logo após abrir; o token nunca vai para a página. Para testar no Gerenciador de Eventos, crie `META_CAPI_TEST_CODE` com o código da aba "Testar eventos" (e apague depois).
- **Google Tag Manager:** cadastre o ID (GTM-XXXXXXX) em **Domínios e pixels** e escolha por página (lista verde). O `dataLayer` existe desde o início; o `gtm.js` baixa junto com o pixel e o Clarity (1º gesto ou 6 s após abrir). Se o GTM também tiver o pixel da Meta, deixe a página "sem pixel" para não contar em dobro.

## Domínios, pixels e Clarity

- Cada página tem o seu domínio, pixel e Clarity (listas suspensas no card da página, com “+ Adicionar…”). Os cadastros e os padrões ficam em **Domínios e pixels** no painel.
- Abrir a página por outro domínio leva ao domínio certo (308, mantendo as UTMs).
- Um domínio só pode ser escolhido para uma página quando já estiver apontado para o app (DNS + Vercel → Domains).

## Publicar

O projeto na Vercel é o **paginasricardo**, ligado a este repositório e ao banco Neon (Vercel → Storage).
Cada `git push` na `main` publica o código do painel. As páginas em si **não** dependem de deploy: ficam no banco.

### Tudo na VPS (dez/2026): a Vercel só entrega os estáticos e repassa

O DNS continua na Vercel (não dá para mudar), mas ela não roda build, função nem cron. Tudo isso fica na VPS do banco
(`/opt/painel-r1`, usuário `painel`). A Vercel guarda só o `dist/` (painéis + páginas estáticas, entregues pela CDN, o que
mantém a nota do PageSpeed) e repassa `/api/*` e o resto dinâmico para `https://srv2157937.hstgr.cloud` (nginx → servidor do painel).

- **`vps/publicar.sh`**: gera o `dist/` na VPS (páginas lidas do banco) e, com `VERCEL_TOKEN` em `/etc/painel-r1/env`, manda para a
  Vercel só o `dist/` + o `vercel.json` fino (`vps/vercel-fino.mjs`: sem funções, sem crons, `/api/*` → VPS) com
  `vercel build` + `vercel deploy --prebuilt --prod`. Depois apaga os deploys antigos (`vps/faxina-vercel.mjs`, ficam 10).
  O painel dispara pela publicação em lote (`PUBLICAR_LOCAL=1` → timer `painel-cron-publicar`).
- **`vps/atualizar.sh`** (timer `painel-atualizar`, 2 min): puxa a `main`, reinstala dependências se o lock mudou, reinicia e publica.
  É o que substitui o deploy por `git push` (o `vercel.json` tem `git.deploymentEnabled: false`).
- **`vps/servidor.mjs`** (serviço `painel-r1`, 127.0.0.1:3020, exposto pelo nginx de srv2157937.hstgr.cloud): aplica este
  `vercel.json` e roda a pasta `api/`, sem limite de tempo nem de tamanho de envio.
- **Crons** (timers systemd, `vps/cron.sh`): publicação (1 min), backup (03:00 UTC), PageSpeed (segunda 09:00 UTC), criativos (15 min).
- **Domínio direto na VPS (sem a Vercel na frente), pronto desde 12/12/2026:** `vps/dominios.txt` é a lista e `sh /opt/painel-r1/vps/dominios.sh` (root)
  monta tudo: nginx por domínio, instância reserva na 3021 (reinício sem pausa), cópia do `/wp-content/` em `/var/lib/painel-r1/blob`
  (timer `painel-imagens`, 10 min) e o HTTPS (`vps/certificados.py`, serviço `painel-certificados`), que emite antes da virada por TXT
  ou sozinho quando o domínio passa a chegar na VPS. Situação: `python3 /opt/painel-r1/vps/certificados.py situacao`.
- **Arquivos (imagens, backups, Fábrica):** `lib/deposito.mjs`. O principal é o disco da VPS (`/var/lib/painel-r1/blob`); enquanto houver
  `BLOB_READ_WRITE_TOKEN`, cada envio também vai para o Vercel Blob, que os domínios ainda na Vercel usam.
- **Para desligar a Vercel** (só depois de todos os domínios apontarem para a VPS): em `/etc/painel-r1/env`, apagar `VERCEL_TOKEN` e
  `BLOB_READ_WRITE_TOKEN`, pôr `PUBLICAR_SO_VPS=1` (manter `VERCEL=1` e `VERCEL_ENV`, que ligam cookies seguros e a publicação) e
  reiniciar `painel-r1` e `painel-r1-reserva`. Antes, resolver uma cópia do backup fora da VPS: hoje a de fora é a do Blob.
- Variáveis em `/etc/painel-r1/env` (root:painel 640): as da Vercel + `BANCO_URL` da VPS + `VERCEL_TOKEN`. Variável nova vai para lá
  (`systemctl restart painel-r1`), não para a Vercel.

**Instalar/refazer:** `sh /opt/painel-r1/vps/instalar.sh --virada` (timers + nginx).
**Voltar para a Vercel:** reverter o commit da virada (volta `crons` e tira `git.deploymentEnabled`), dar push com um deploy
pela Vercel (`vercel deploy --prod` a partir da `main`), e `systemctl disable --now painel-cron-{publicar,backup,pagespeed,criativos}.timer`.

## Usuários e segurança

- Papéis: **admin** (tudo) e **editor** (sem as funções marcadas “em construção”: Funil e Métricas). A permissão é conferida no servidor em todas as rotas.
- Criar usuário ou trocar a senha (gera uma senha forte e mostra uma única vez; no banco fica só o hash):
  ```bash
  node scripts/usuarios.mjs <login> <admin|editor> [email] [nome]
  ```
  Precisa do `DATABASE_URL` no arquivo `.env.local` (nunca vai para o GitHub). Trocar a senha encerra as sessões abertas do usuário.
- Senhas com hash scrypt; mesma mensagem para usuário inexistente e senha errada.
- 5 erros por conta ou 20 por IP em 15 min bloqueiam novas tentativas.
- Sessão guardada no banco; cookie `__Host-r1s` HttpOnly + Secure + SameSite=Strict (nada em localStorage/sessionStorage). Expira após 12 h sem uso ou 7 dias; o código da sessão é trocado a cada 30 min; “Sair” apaga a sessão no servidor.
- Alterações só são aceitas vindas do próprio painel (checagem de origem contra CSRF); sem CORS.
- Entradas validadas (tamanho, formato, links só http/https, domínio sem endereços internos).
- Cabeçalhos: CSP rígida no painel, `frame-ancestors 'none'`, HSTS, nosniff, Referrer-Policy.
- Prévias de páginas rodam isoladas (sandbox): o código colado não acessa o painel nem a sessão.
- Tudo que muda fica registrado na tabela `eventos` (quem, quando, IP) e no log da Vercel; erros têm um código para achar no log.
- Backup: o Neon guarda o histórico do banco e permite restaurar para um ponto anterior (console do Neon → Restore).
- Backup próprio (`lib/backup.mjs`, timer `/api/backup` na VPS todo dia às 00:00 de Brasília): banco inteiro (páginas, configurações, e-mails, leads, usuários, eventos) comprimido e criptografado (AES-256-GCM, variável `BACKUP_KEY`) no Vercel Blob, em `backups-db/`. Ficam o diário de hoje e o de ontem, e um mensal por mês (últimos 12). Sem a `BACKUP_KEY` o backup não roda e o arquivo não abre: guarde uma cópia dela fora da Vercel. Ler ou restaurar: `node scripts/backup.mjs listar | baixar | restaurar`.
- O mesmo cron faz a faxina: apaga sessões, tentativas e tokens vencidos e pedaços de vídeo esquecidos da Fábrica.
- O cadastro de conectores (`/api/oauth/registrar`) aceita no máximo 20 por hora por IP.

### Métricas (opcional, recomendado)

- **Visitas por página:** Vercel → seu projeto → **Storage → Create → Upstash (Redis)** → ligue ao projeto, renomeie `middleware.desligado.js` para `middleware.js` e faça redeploy. As variáveis são criadas sozinhas. A contagem começa a partir daí. Não conta robôs, o teste do Google, as prévias do painel, nem você navegando logado no painel.
- **Leads por página:** HubSpot → Settings → Integrations → **Private Apps** → crie um app com o escopo `forms` e coloque o token em `HUBSPOT_TOKEN`. O painel lê os envios do formulário que está em cada página e separa pela URL onde a pessoa se inscreveu.
- **Nota do Google (PageSpeed):** o botão **Medir** funciona sem chave, mas o Google limita o uso. Para não ter limite, crie uma chave da *PageSpeed Insights API* no Google Cloud e coloque em `PAGESPEED_API_KEY`.

### Domínio, Pixel da Meta e Clarity

Para as páginas ficarem em `lp.grupor1.com`, adicione o domínio em Vercel → Settings → Domains e, no painel, clique em **Domínio** e informe `https://lp.grupor1.com` (é o endereço que o painel usa para conferir se as páginas estão no ar).

Na mesma janela ficam o **Pixel da Meta** (hoje `554651949023828`) e o **Microsoft Clarity** (hoje `yy6pgr4e6u`). Valem para todas as páginas, inclusive as novas. Deixe em branco para tirar. Ao salvar, as páginas são publicadas de novo (≈30 s).

## O que o painel faz

- **Páginas (grade):** prévia ao vivo de cada página (celular ou computador), status, visitas, leads e conversão.
- **Lista:** tudo numa tabela, com tempo de resposta e a nota do Google no celular e no PC.
- **Funil:** as páginas uma abaixo da outra, na ordem que você escolher (setas ↑ ↓). Para cada uma: prévia no celular, a copy da página (faixa do topo, título, subtítulo, botões e seções) e, à direita, o criativo do anúncio. Arraste a imagem, clique para escolher ou cole com Ctrl/Cmd+V com o mouse em cima. Ao lado vai a copy do anúncio e o link.
- **Métricas:** visitas por dia, leads, conversão, % no celular, origens (utm_source) e nota do Google.
- **Ativar/desativar:** a chave em cada página. Desativada, a URL mostra “página indisponível” ou leva para outra página que você escolher em **Ajustes**.
- **Trocar URL:** em **Ajustes**. A URL antiga continua levando para a nova (mantendo as UTMs), para não quebrar anúncios que já estão rodando.
- **Trocar o HTML:** botão **HTML** → apague, cole o novo, **Salvar e publicar**. Dá para pré-visualizar antes e carregar um arquivo `.html`.
- **Duplicar** (a cópia nasce desativada) e **Excluir** (o histórico fica no GitHub).

Todo o histórico de mudanças fica nos commits do GitHub. Para desfazer algo, basta reverter o commit.

## Rodar no computador

```bash
npm install
npm run dev
```

Abra `http://localhost:3000/painel`. No modo local, as alterações são gravadas direto na pasta do projeto.

## Painéis dos Raio-X (/raioxtributariodash, /raiox-xequemate2dash, /tributario-raioxdash, /raioxmaquinadevendasdash)

- Um painel por quiz, cada um no seu endereço (quiz + `dash`, mesmo login), com menu no canto superior direito para ir de um ao outro: **Raio-X Tributário** (`/raioxtributario` e variações `-v2`), **Raio-X Xeque-Mate** (`/raiox-xequemate`, `/raiox-xequemate2`), **Tributário Raio-X** (`/tributario-raiox*`) e **Raio-X Máquina de Vendas** (`/raioxmaquinadevendas`, formato `engrenagens`: nota de 0 a 100% em cada uma das 7 engrenagens, sem R$; o RD começa desligado para ele). Todos gravam em `/api/raiox/envio`; o painel separa pelo endereço da página (`PROJETOS` em `lib/raiox.mjs`). Quiz novo: acrescente lá.
- **Integrações → RD Station Marketing** (só admin): cole a Chave de API (token público) da conta e clique em "Salvar e ligar". Cada diagnóstico com e-mail vira uma conversão no RD (uma vez por lead) com nome, e-mail, WhatsApp, faturamento, funcionários, estado e UTMs. Faturamento e funcionários vão para os campos personalizados `cf_faturamento` e `cf_numero_de_funcionarios` (crie no RD ou troque os nomes na tela). "Enviar leads antigos" manda os que chegaram antes. Código em `lib/rdstation.mjs`.
