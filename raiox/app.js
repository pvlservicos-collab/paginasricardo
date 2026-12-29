(() => {
  // API na mesma origem (painel-r1 na Vercel: api/raiox/*). Login por cookie HttpOnly, nada guardado no navegador.
  const API = '/api/raiox';
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  let papel = null;

  // ---------- rótulos (iguais aos do quiz) ----------
  const REGIMES = {simples: 'Simples Nacional', presumido: 'Lucro Presumido', real: 'Lucro Real'};
  const SETORES = {comercio_varejo:'Comércio varejista',comercio_atacado:'Atacado/Distribuição',supermercado:'Supermercado',farmacia:'Farmácia',
    autopecas:'Autopeças',posto_combustivel:'Posto de combustível',industria_geral:'Indústria geral',frigorifico:'Frigorífico',grafica:'Gráfica',
    mineracao:'Mineração',energia_renovavel:'Energia renovável',tecnologia:'Tecnologia/Software',servicos_gerais:'Serviços gerais',
    representacao:'Representação comercial',advocacia:'Advocacia',contabilidade:'Contabilidade',consultoria:'Consultoria',publicidade:'Publicidade',
    financeiro:'Serviços financeiros',hospital:'Hospital/Clínica',odontologia:'Odontologia',laboratorio:'Laboratório',estetica:'Estética',
    academia:'Academia',veterinaria:'Veterinária/Petshop',construcao:'Construção civil',incorporadora:'Incorporadora',concretagem:'Concretagem',
    saneamento:'Saneamento',transporte:'Transporte/Logística',educacao:'Educação',hotelaria:'Hotelaria/Turismo',eventos:'Eventos',
    agronegocio:'Agronegócio',outro:'Outro'};
  const FAIXAS = [[50000,'Até R$ 50 mil'],[100000,'R$ 50 a 100 mil'],[200000,'R$ 100 a 200 mil'],[500000,'R$ 200 a 500 mil'],
    [1000000,'R$ 500 mil a 1 mi'],[2000000,'R$ 1 a 2 mi'],[3999999,'R$ 2 a 4 mi'],[Infinity,'Acima de R$ 4 mi']];
  const AUD = {fezRevisao:'Revisão fiscal nos últimos 3 anos',acompanhaDAS:'Acompanha o DAS todo mês',acompanhaDARF:'Confere DARF e DCTF todo mês',
    confereFat:'Confere faturamento × notas',sabeAnexo:'Sabe o Anexo do Simples',usaFatorR:'Conhece o Fator R',
    verificaCreditosPIS:'Verifica créditos de PIS/COFINS',temCertidao:'Certidão negativa em dia',distribuiLucros:'Distribui lucro formalmente'};
  const OPER = {auditoria:'Nunca fez auditoria tributária',divida:'Tem dívida fiscal ativa',interestadual:'Compra ou vende entre estados',
    ativo:'Tem máquinas e equipamentos',lucros:'Distribui lucros aos sócios',ecommerce_op:'Vende fora do estabelecimento',importa:'Importa',
    exporta:'Exporta',filiais:'Filiais em outros estados',subvencao:'Benefício de ICMS estadual',poder_publico:'Presta para o poder público',
    construcao_op:'Obra ou empreitada',pd:'Investe em P&D'};

  // ---------- quizzes curtos (Xeque-Mate e tributario-raiox): mesmas perguntas, respostas em faixas ----------
  const REG2 = {...REGIMES, naosei: 'Não sabe'};
  const SET2 = {comercio: 'Comércio', industria: 'Indústria', servicos: 'Serviços', misto: 'Comércio e serviços'};
  // [valor do quiz, rótulo, piso, meio]
  const FAT2 = [['Menor que 100 mil por mês', 'Até R$ 100 mil', 0, 50000], ['100 mil a 200 mil por mês', 'R$ 100 a 200 mil', 100000, 150000],
    ['200 mil a 499 mil por mês', 'R$ 200 a 499 mil', 200000, 350000], ['500 mil a 999 mil por mês', 'R$ 500 a 999 mil', 500000, 750000],
    ['1 milhão a 3 milhões por mês', 'R$ 1 a 3 mi', 1e6, 2e6], ['3 milhões a 6 milhões por mês', 'R$ 3 a 6 mi', 3e6, 4.5e6], ['Maior que 6 milhões por mês', 'Acima de R$ 6 mi', 6e6, 6e6]];
  const FUNC2 = [['Não tenho funcionários', 'Nenhum', 0], ['1-9', '1 a 9', 1], ['10-20', '10 a 20', 10], ['21-50', '21 a 50', 21], ['51-100', '51 a 100', 51], ['100+', 'Mais de 100', 101]];
  const CURTO = {
    cnpjs: {'1': 'Um', '2': 'Dois ou três', '4': 'Quatro ou mais'},
    cliente: {empresa: 'Outras empresas', consumidor: 'Consumidor final', ambos: 'Os dois'},
    revisao: {'12m': 'Nos últimos 12 meses', '1a': 'Há mais de 1 ano', nunca: 'Nunca', naosei: 'Não sabe'},
    dono: {roda: 'Roda normal', cai: 'Roda, mas o resultado cai', para: 'Para'},
    margem: {'3': 'Menos de R$ 5', '7.5': 'R$ 5 a 10', '15': 'R$ 10 a 20', '25': 'Mais de R$ 20', naosei: 'Não sabe'},
    folha: {baixa: 'Menos de 15%', perto: '15% a 28%', ok: 'Mais de 28%', naosei: 'Não sabe'},
  };
  const PERGUNTAS = [['regime', 'Regime'], ['setor', 'O que faz'], ['uf', 'Estado'], ['funcionarios', 'Funcionários'], ['margem', 'Lucro de cada R$ 100'],
    ['folha', 'Folha + pró-labore'], ['cnpjs', 'CNPJs'], ['cliente', 'Vende para'], ['revisao', 'Última revisão do regime'], ['dono', 'Se o dono sumir 15 dias'], ['faturamento', 'Faturamento']];

  // ---------- Raio-X Máquina de Vendas (/raioxmaquinadevendas): 7 engrenagens, nota de 0 a 100% em cada ----------
  // Iguais ao quiz: id, nome, raio e posição no desenho, 4 perguntas (respostas 0 a 3). O quiz manda perfil.g1..g7 (nota),
  // media, travadas, rangendo, pior (id), cargo e "respostas" (7 grupos de 4 dígitos, na ordem dos ids).
  const ENG = [
    {id: 1, nome: 'Mentalidade', r: 58, x: -90.6, y: -119.4, qs: ['Sei, em números, onde quero que a empresa esteja no fim de 2027.', 'Separo tempo toda semana para pensar a empresa, não só para apagar incêndio.', 'Invisto todo ano, em tempo e dinheiro, para aprender a tocar a empresa.', 'Minha família sabe o que eu estou construindo e por quê.']},
    {id: 2, nome: 'Dono × Empresário', r: 46, x: -145.4, y: 22.7, qs: ['Se eu sumir por 30 dias, a empresa continua vendendo igual.', 'As decisões do dia a dia são tomadas sem passar por mim.', 'Olho as vendas e já sei como vai ficar o caixa do mês.', 'Tenho pró-labore definido e não misturo o dinheiro da empresa com o meu.']},
    {id: 3, nome: 'Gente', r: 92, x: 0, y: 10, qs: ['Contrato pelo perfil e pelos valores, não só pela pressa de preencher a vaga.', 'Meu time sabe dizer o que é inegociável aqui dentro.', 'Tenho líderes que resolvem problemas sem me chamar.', 'Meu time é treinado com frequência em produto e em venda.']},
    {id: 4, nome: 'Gestão', r: 56, x: -53.4, y: 156.6, qs: ['Tenho planejamento do ano com metas por mês e por vendedor.', 'Os processos estão escritos e qualquer pessoa nova consegue seguir.', 'Um sistema me mostra venda, margem e estoque sem eu pedir planilha.', 'Acompanho os números toda semana e cobro o time com dado, não com achismo.']},
    {id: 5, nome: 'Tributário', r: 40, x: 36.6, y: 208.6, qs: ['Revisei meu regime tributário nos últimos 12 meses.', 'Sei quanto do meu faturamento vai para imposto, em porcentagem.', 'Já sei como a reforma tributária de 2027 mexe na minha margem.', 'Meu contador me traz economia, não só a guia para pagar.']},
    {id: 6, nome: 'Marketing', r: 60, x: 150.4, y: 64.7, qs: ['Meu cliente sabe dizer em uma frase por que comprar de mim e não do concorrente.', 'Tenho um calendário de campanhas para os 12 meses do ano.', 'Faço ações que enchem a loja ou a agenda, não só post nas redes.', 'Sei quanto custa trazer um cliente e quanto ele me deixa de lucro.']},
    {id: 7, nome: 'Proibido perder venda', r: 54, x: 88.3, y: -116.1, qs: ['Fiz o raio-x da minha empresa e do concorrente: sei onde ganho e onde perco.', 'Meu vendedor tem autonomia para negociar até um limite sem me chamar.', 'Meu vendedor passa a maior parte do tempo vendendo, não cobrando boleto ou fazendo relatório.', 'Anoto toda venda perdida e o motivo, e o time discute isso toda semana.']}];
  const ORDEM_ENG = [5, 7, 6, 4, 3, 2, 1]; // ordem em que o quiz pergunta (Tributário é a 01)
  const ENG_ORD = ORDEM_ENG.map(id => ENG.find(g => g.id === id));
  const numEng = g => String(ORDEM_ENG.indexOf(g.id) + 1).padStart(2, '0');
  const CARGOS = {'Sócio ou Fundador': 'Sócio ou fundador', 'Presidente ou CEO': 'Presidente ou CEO', 'Diretor': 'Diretor', 'VP Ou C-Level': 'VP ou C-Level', 'Gerente': 'Gerente'};
  const cargoTxt = v => CARGOS[v] || v || '';
  const stEng = p => p < 40 ? 'jam' : p < 70 ? 'mid' : 'okk'; // mesma régua do quiz
  const ST_TXT = {jam: 'Travada', mid: 'Rangendo', okk: 'Girando'};
  const RES_TXT = {jam: 'Travando', mid: 'Rangendo', okk: 'Girando'};
  const notaEng = (e, id) => +e.perfil['g' + id] || 0;
  const notaMaq = e => +e.res.total || 0;
  // resultado da máquina, como o título do resultado no quiz: média < 40% ou 3+ travadas = travando
  const resMaq = e => notaMaq(e) < 40 || (+e.perfil.travadas || 0) >= 3 ? 'jam' : notaMaq(e) < 70 ? 'mid' : 'okk';
  const respostasDe = e => String(e.perfil.respostas || '').split('-'); // índice = id - 1
  const media = arr => arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
  // desenho da máquina (o mesmo do quiz): sc = {id: nota} ou null (sem dados / tela de login)
  function gearPath(r, n){
    const th = Math.max(6, r * .15), ri = r - th, step = Math.PI * 2 / n, p = [];
    for(let i = 0; i < n; i++){ const a = i * step;
      [[ri, a], [ri, a + step * .18], [r, a + step * .30], [r, a + step * .62], [ri, a + step * .74]].forEach(([rr, aa], k) => p.push((i === 0 && k === 0 ? 'M' : 'L') + (rr * Math.cos(aa)).toFixed(2) + ' ' + (rr * Math.sin(aa)).toFixed(2))); }
    return p.join('') + 'Z';
  }
  function gearSVG(g, cls, pct){
    const r = g.r, n = Math.max(9, Math.round(r / 5.2)), ri = r - Math.max(6, r * .15), hub = pct != null ? .46 : .30, sp = [];
    for(let i = 0; i < (r > 44 ? 5 : 4); i++){ const a = i * Math.PI * 2 / (r > 44 ? 5 : 4);
      sp.push(`<line x1="${(r * hub * Math.cos(a)).toFixed(1)}" y1="${(r * hub * Math.sin(a)).toFixed(1)}" x2="${(ri * .72 * Math.cos(a)).toFixed(1)}" y2="${(ri * .72 * Math.sin(a)).toFixed(1)}"/>`); }
    const fs = pct != null ? Math.max(11, r * .30) : Math.max(13, r * .34);
    return `<g class="g ${cls}" transform="translate(${g.x} ${g.y})"><title>${g.nome}${pct != null ? ': ' + pct + '%' : ''}</title>
      <g class="rot" style="--t:${(r / 92 * 24).toFixed(1)}s;--dir:${g.id === 3 || g.id === 5 ? 'normal' : 'reverse'}"><path class="body" d="${gearPath(r, n)}"/><circle r="${(ri * .78).toFixed(1)}"/>${sp.join('')}<circle class="hub" r="${(r * hub).toFixed(1)}"/></g>
      <text y="${pct != null ? -(r * .11).toFixed(1) : 0}" style="font-size:${fs.toFixed(0)}px">${numEng(g)}</text>
      ${pct != null ? `<text class="pct" y="${(r * .21).toFixed(1)}" style="font-size:${Math.max(8.5, r * .16).toFixed(1)}px">${pct}%</text>` : ''}</g>`;
  }
  // atributos no próprio SVG: na tela de login o CSS do .maq-svg não vale
  const TXT = 'text-anchor="middle" fill="rgba(255,255,255,.45)" font-family="Geist Mono,JetBrains Mono,monospace" font-size="10" letter-spacing="2.4"';
  function maquinaSVG(sc, med){
    const R = 284, C = 2 * Math.PI * R, len = C * .75, cor = med == null ? '#D9B54F' : {jam: 'var(--jam)', mid: 'var(--mid)', okk: 'var(--okk)'}[stEng(med)];
    const arco = med == null ? `<circle r="${R}" fill="none" stroke="${cor}" stroke-opacity=".45" stroke-width="3"/>`
      : `<circle class="anel" r="${R}" fill="none" stroke-dasharray="${len.toFixed(1)} ${C}" transform="rotate(135)"/><circle class="anel-v" r="${R}" fill="none" stroke="${cor}" stroke-dasharray="${(len * med / 100).toFixed(1)} ${C}" transform="rotate(135)"/>`;
    return `<svg viewBox="-310 -310 620 620" role="img" aria-label="Máquina de vendas com 7 engrenagens">${arco}
      <text class="t" y="-232" ${TXT}>MÁQUINA DE VENDAS</text>${med != null ? `<text class="t" y="250" ${TXT} style="font-size:13px;fill:#fff">MÉDIA ${med}%</text>` : `<text class="t" y="244" ${TXT}>07 ENGRENAGENS</text>`}
      <g transform="translate(-10 -33) scale(.94)">${ENG.map(g => gearSVG(g, sc ? stEng(sc[g.id]) : '', sc ? sc[g.id] : null)).join('')}</g></svg>`;
  }

  // ---------- Diagnóstico RGV Processos (/diagnosticoprocessos): maturidade e matriz processos × autonomia ----------
  // Opções iguais às do quiz (na ordem dele: do pior para o melhor nas perguntas de maturidade). O quiz manda perfil.nome
  // (empresa), as respostas, maturidade (Baixa/Média/Alta), quadrante (0 a 3), eixo_processos e eixo_autonomia (0 a 100).
  const DP = {
    cargo: ['Dono', 'Sócio', 'Diretor', 'Outro'],
    segmento: ['Serviços', 'Comércio/Varejo', 'Indústria', 'Tecnologia/Software', 'Construção Civil', 'Outro'],
    faturamento: ['Até R$ 50 mil', 'R$ 50 mil a R$ 100 mil', 'R$ 100 mil a R$ 300 mil', 'R$ 300 mil a R$ 1 milhão', 'Acima de R$ 1 milhão'],
    colaboradores: ['1 a 5', '6 a 15', '16 a 50', 'Mais de 50'],
    lideres: ['Não, tudo passa por mim', 'Sim, 1 líder', 'Sim, 2 ou mais'],
    papel: ['100% focado no operacional', 'Dividido entre operação e gestão estratégica', '100% focado no estratégico e crescimento'],
    chamados: ['Perdi a conta', 'De 5 a 15', 'Até 5', 'Nenhuma'], // do pior para o melhor
    documentacao: ['Nenhuma documentação formal', 'Anotações básicas e dispersas', 'POPs criados mas pouco seguidos', 'Processos mapeados, documentados e com indicadores'],
    indicadores: ['Não acompanho', 'Só o faturamento', 'Alguns, sem rotina', 'Sim, com reunião de resultado'],
    ausencia: ['A empresa para ou entra em caos', 'Funciona com muitos problemas e decisões travadas', 'Funciona, mas com queda de qualidade', 'Funciona normalmente, a equipe é autônoma'],
    tentativa: ['Nunca tentei', 'Comecei e parou', 'Contratei consultoria e não ficou', 'Funciona em parte'],
    dores: ['Retrabalho frequente', 'Centralização excessiva', 'Dificuldade em delegar/treinar', 'Falta de clareza de papéis/organograma', 'Custos operacionais e desperdício'],
  };
  const DP_PERG = [['cargo', 'Papel na empresa'], ['segmento', 'Segmento'], ['faturamento', 'Faturamento por mês'], ['colaboradores', 'Colaboradores'],
    ['lideres', 'Líderes abaixo do dono'], ['papel', 'Onde está o tempo do dono'], ['chamados', 'Chamados por dia para decidir'], ['documentacao', 'Processos documentados'],
    ['indicadores', 'Indicadores toda semana'], ['ausencia', 'Se o dono sumir 15 dias'], ['tentativa', 'Já tentou organizar antes']];
  // quadrantes do quiz: 0 = processos e autonomia altos; 1 = só autonomia; 2 = nenhum; 3 = só processos (limite 67)
  const QUAD = [
    {n: 'Empresa em rota', cls: 'okk', cor: 'var(--okk)', d: 'Processos escritos e um time que anda sem o dono.'},
    {n: 'Time no improviso', cls: 'mid', cor: 'var(--mid)', d: 'O time roda, mas cada um do seu jeito.'},
    {n: 'Empresa refém do dono', cls: 'jam', cor: 'var(--jam)', d: 'Pouco processo escrito e tudo passando pelo dono.'},
    {n: 'Processo na gaveta', cls: 'mid', cor: '#FBBF24', d: 'O processo existe no papel, mas a operação espera o dono.'}];
  const quadDe = e => { const q = +e.perfil.quadrante; return Number.isInteger(q) && q >= 0 && q <= 3 ? q : 2; };
  const doresDe = e => String(e.perfil.dores || '').split(' | ').filter(Boolean);
  const segDe = p => /^Outro/.test(p.segmento || '') ? 'Outro' : p.segmento || '';
  // faturamento do quiz em faixas: [valor do quiz, rótulo, piso, meio]
  const FAT_DP = [['Até R$ 50 mil', 'Até R$ 50 mil', 0, 25000], ['R$ 50 mil a R$ 100 mil', 'R$ 50 a 100 mil', 50000, 75000], ['R$ 100 mil a R$ 300 mil', 'R$ 100 a 300 mil', 100000, 200000],
    ['R$ 300 mil a R$ 1 milhão', 'R$ 300 mil a 1 mi', 300000, 650000], ['Acima de R$ 1 milhão', 'Acima de R$ 1 mi', 1e6, 1e6]];
  // matriz: X = autonomia (descentralização), Y = processos documentados; cada ponto é uma empresa
  function matrizSVG(L, cont){
    const S = 400, m = 34, X = v => m + v / 100 * S, Y = v => m + (1 - v / 100) * S, lim = 67, N = L.length;
    const canto = (q, x, y, anc) => `<g class="q"><text x="${x}" y="${y}" text-anchor="${anc}">${QUAD[q].n}</text><text class="n" x="${x}" y="${y + 34}" text-anchor="${anc}" style="fill:${QUAD[q].cor}">${cont[q]}</text><text class="p" x="${x}" y="${y + 52}" text-anchor="${anc}">${pct(cont[q], N)}% das empresas</text></g>`;
    const ret = (q, x0, y0, x1, y1) => `<g class="q"><rect x="${X(x0)}" y="${Y(y1)}" width="${X(x1) - X(x0)}" height="${Y(y0) - Y(y1)}" fill="${QUAD[q].cor}" fill-opacity=".07"/></g>`;
    const pontos = L.map((e, i) => { const q = quadDe(e), j = k => ((i * 2654435761 + k) % 7) - 3; // espalha um pouco quem caiu no mesmo lugar
      const x = Math.max(1, Math.min(99, (+e.perfil.eixo_autonomia || 0) + j(1))), y = Math.max(1, Math.min(99, (+e.perfil.eixo_processos || 0) + j(5)));
      return `<circle cx="${X(x).toFixed(1)}" cy="${Y(y).toFixed(1)}" r="5" fill="${QUAD[q].cor}" fill-opacity=".85"><title>${QUAD[q].n} · maturidade ${notaMaq(e)}%</title></circle>`; }).join('');
    return `<svg viewBox="0 0 ${S + 2 * m} ${S + 2 * m}" role="img" aria-label="Matriz processos × autonomia">
      ${ret(3, 0, lim, lim, 100)}${ret(0, lim, lim, 100, 100)}${ret(2, 0, 0, lim, lim)}${ret(1, lim, 0, 100, lim)}
      <line class="lim" x1="${X(lim)}" x2="${X(lim)}" y1="${Y(100)}" y2="${Y(0)}"/><line class="lim" x1="${X(0)}" x2="${X(100)}" y1="${Y(lim)}" y2="${Y(lim)}"/>
      <rect x="${X(0)}" y="${Y(100)}" width="${S}" height="${S}" fill="none" stroke="rgba(255,255,255,.14)"/>
      ${canto(3, X(0) + 12, Y(100) + 22, 'start')}${canto(0, X(100) - 12, Y(100) + 22, 'end')}${canto(2, X(0) + 12, Y(lim) + 22, 'start')}${canto(1, X(100) - 12, Y(lim) + 22, 'end')}
      ${pontos}
      <text class="eixo" x="${X(50)}" y="${S + 2 * m - 6}" text-anchor="middle">Autonomia do time →</text>
      <text class="eixo" transform="translate(12 ${Y(50)}) rotate(-90)" text-anchor="middle">Processos documentados →</text></svg>`;
  }

  // ---------- Plano de Voo 2027 (/seuplanodevoo): prontidão de 0 a 100% nas 6 áreas do plano ----------
  // O quiz manda perfil.nome (empresa), uf, segmento, funcionarios, faturamento (faixas do quiz), a1..a6 (nota de cada área),
  // situacao, assento, trava (área onde a rota trava, 1 a 6; 0 = nenhuma), checklist e respostas (25 dígitos 0/1/2 na ordem do quiz).
  const VOO = {
    areas: ['Comercial', 'Marketing', 'Financeiro', 'Imposto', 'Operações', 'Pessoas'],
    segmento: ['Varejo', 'Atacado e distribuição', 'Indústria', 'Serviços'],
    funcionarios: ['Até 10', '11 a 30', '31 a 100', '101 a 300', 'Mais de 300'],
    situacao: ['Em solo', 'Voo atrasado', 'Decola com restrições', 'Decolagem autorizada'], // do pior para o melhor
    assento: ['Depende do dono', 'Em organização', 'Estruturada', 'Pronta para escalar'],
  };
  const FAT_VOO = [['Até R$ 100 mil', 'Até R$ 100 mil', 0, 50000], ['R$ 100 a 200 mil', 'R$ 100 a 200 mil', 100000, 150000], ['R$ 200 a 500 mil', 'R$ 200 a 500 mil', 200000, 350000],
    ['R$ 500 mil a 1 milhão', 'R$ 500 mil a 1 mi', 500000, 750000], ['R$ 1 a 5 milhões', 'R$ 1 a 5 mi', 1e6, 3e6], ['Acima de R$ 5 milhões', 'Acima de R$ 5 mi', 5e6, 5e6]];
  // as 25 perguntas na ordem do quiz: [id no quiz, área (0 a 5), resumo]
  const VOO_PERG = [['r1', 0, 'Meta de venda mês a mês'], ['c2', 0, 'Margem de cada produto'], ['cli', 0, 'Dependência dos maiores clientes'], ['c5', 0, 'Funil de vendas por vendedor'],
    ['k1', 1, 'Calendário de vendas de 2027'], ['c4', 1, 'Como gera clientes novos'], ['m3', 1, 'Sabe por que o cliente escolhe o concorrente'], ['cac', 1, 'Custo de trazer um cliente'],
    ['d1', 2, 'Destino de 2027 em números'], ['d2', 2, 'Lucro líquido de 2026'], ['luc', 2, 'Lucro cresceu junto com as vendas'], ['f3', 2, 'Caixa de janeiro projetado'], ['pf', 2, 'Dinheiro da empresa separado'],
    ['f2', 3, 'Regime revisto para a reforma'], ['i2', 3, 'Imposto em % do faturamento'], ['i3', 3, 'Imposto dentro do preço'], ['i5', 3, 'Contador faz planejamento'],
    ['o1', 4, 'Estrutura aguenta o plano'], ['g3', 4, 'Processos documentados'], ['g2', 4, 'Números orientam as decisões'], ['o4', 4, 'Ações com o quê, quem e quando'],
    ['o2', 5, 'Responsável com nome em cada área'], ['o3', 5, 'Empresa roda sem o dono'], ['turn', 5, 'Segura as pessoas boas'], ['g1', 5, 'Reunião toda segunda-feira']];
  // checklist de decolagem do quiz (os itens que têm pergunta)
  const VOO_CK = [['d1', 'Destino de 2027 escrito em números'], ['d2', 'DRE 2026 fechada e 2027 projetada'], ['r1', 'Meta e super meta mês a mês'], ['k1', 'Calendário de 2027 com ações mês a mês'],
    ['luc', 'Lucro crescendo junto com as vendas'], ['f2', 'Regime tributário revisto para 2027'], ['o2', 'Responsável com nome para cada área'], ['o4', 'Plano de ação com o quê, quem e quando'], ['g1', 'Reunião toda segunda-feira na agenda']];
  const stVoo = p => p < 50 ? 'jam' : p < 80 ? 'mid' : 'okk'; // mesmas cores do quiz
  const ST_VOO = {jam: 'Sem plano', mid: 'Em parte', okk: 'Pronto'};
  const notaArea = (e, i) => +e.perfil['a' + (i + 1)] || 0;
  const situacaoDe = e => VOO.situacao.includes(e.perfil.situacao) ? e.perfil.situacao : VOO.situacao[notaMaq(e) >= 80 ? 3 : notaMaq(e) >= 60 ? 2 : notaMaq(e) >= 40 ? 1 : 0];
  const corSit = s => ['jam', 'mid', 'mid', 'okk'][VOO.situacao.indexOf(s)] || '';
  const travaDe = e => { const t = +e.perfil.trava; return t >= 1 && t <= 6 ? VOO.areas[t - 1] : 'Rota completa'; };
  const respVoo = (e, id) => { const i = VOO_PERG.findIndex(q => q[0] === id), d = String(e.perfil.respostas || '')[i]; return d === undefined || d === '' ? null : +d; };
  function vooSVG(med){
    const R = 150, C = 2 * Math.PI * R, len = C * .75, cor = med == null ? '#D9B54F' : `var(--${stVoo(med)})`;
    return `<svg viewBox="-180 -180 360 360" role="img" aria-label="Prontidão média do plano de 2027">
      <circle class="anel" r="${R}" stroke-dasharray="${len.toFixed(1)} ${C.toFixed(1)}" transform="rotate(135)"/>
      ${med != null ? `<circle class="anel-v" r="${R}" stroke="${cor}" stroke-dasharray="${(len * med / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(135)"/>` : ''}
      <g transform="translate(-22 -100) scale(1.83)" fill="${cor}"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" transform="rotate(90 12 12)"/></g>
      <text y="30" text-anchor="middle" style="font:800 64px var(--disp);fill:#fff">${med == null ? '—' : med + '%'}</text>
      <text class="t" y="64">PRONTIDÃO MÉDIA</text><text class="t" y="128">2026 → 2027</text></svg>`;
  }

  // ---------- projeto (cada quiz tem o seu dashboard; o menu do canto direito troca) ----------
  // cada dashboard tem o seu endereço, no padrão do quiz + "dash"
  let PROJS = [
    {id: 'tributario', nome: 'Raio-X Tributário', pagina: '/raioxtributario', dash: '/raioxtributariodash', formato: 'completo', n: 0},
    {id: 'xequemate', nome: 'Raio-X Xeque-Mate', pagina: '/raiox-xequemate2', dash: '/raiox-xequemate2dash', formato: 'curto', n: 0},
    {id: 'tributario-raiox', nome: 'Tributário Raio-X', pagina: '/tributario-raiox', dash: '/tributario-raioxdash', formato: 'curto', n: 0},
    {id: 'tributario-raiox-cidades', nome: 'Tributário Raio-X · Cidades', pagina: '/tributario-raiox-<cidade>', dash: '/tributario-raiox-cidadesdash', formato: 'curto', n: 0},
    {id: 'maquinadevendas', nome: 'Raio-X Máquina de Vendas', pagina: '/raioxmaquinadevendas', dash: '/raioxmaquinadevendasdash', formato: 'engrenagens', n: 0},
    {id: 'processos', nome: 'Diagnóstico RGV Processos', pagina: '/diagnosticoprocessos', dash: '/diagnosticoprocessosdash', formato: 'processos', n: 0},
    {id: 'planodevoo', nome: 'Plano de Voo 2027', pagina: '/seuplanodevoo', dash: '/seuplanodevoodash', formato: 'voo', n: 0}];
  const aqui = location.pathname.replace(/\/+$/, '').toLowerCase();
  let projeto = (PROJS.find(p => p.dash === aqui) || {}).id || (new URLSearchParams(location.search).get('p') || 'tributario').replace(/[^a-z-]/g, '');
  const proj = () => PROJS.find(p => p.id === projeto) || PROJS[0];
  // tela de login com a cara do quiz de cada dashboard
  const LOGIN = {
    xequemate: {faixa: 'Painel do Raio-X · Xeque-Mate Tributário', logo: '/raioxtributariodash/xm-logo.svg', alt: 'Xeque-Mate Tributário', tag: '',
      tit: 'Resultômetro do <em>Xeque-Mate</em>', sub: 'Diagnósticos e leads do Raio-X do Xeque-Mate Tributário, ao vivo.'},
    'tributario-raiox': {faixa: '', logo: '/raioxtributariodash/r1-logo.webp', alt: 'Grupo R1', tag: 'Raio-X Tributário',
      tit: 'Resultômetro do <em>Raio-X Tributário</em>', sub: 'Diagnósticos e leads do Raio-X Tributário, ao vivo.'},
    'tributario-raiox-cidades': {faixa: '', logo: '/raioxtributariodash/r1-logo.webp', alt: 'Grupo R1', tag: 'Raio-X Tributário · Cidades',
      tit: 'Resultômetro do <em>Raio-X Tributário</em>', sub: 'Diagnósticos e leads das páginas de cada cidade, ao vivo.'},
    maquinadevendas: {faixa: '', logo: '/raioxtributariodash/cne-logo.png', alt: 'Convocação Nacional dos Empresários', tag: 'Raio-X Máquina de Vendas',
      tit: 'Resultômetro da <em>Máquina de Vendas</em>', sub: 'Diagnósticos e leads do Raio-X das 7 engrenagens, ao vivo.', maquina: true,
      fontes: 'https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;500;600;700&family=DM+Serif+Display:ital@1&display=swap'},
    planodevoo: {faixa: '', logo: '/raioxtributariodash/r1-logo.webp', alt: 'Grupo R1', tag: 'Plano de Voo 2027',
      tit: 'Resultômetro do <em>Plano de Voo 2027</em>', sub: 'Diagnósticos do embarque do Plano de Voo 2027, ao vivo.'},
  };
  (function visualDoLogin(){
    document.body.classList.add('p-' + projeto); // BRG só aparece no Raio-X Tributário
    const t = LOGIN[projeto];
    if(!t) return;
    document.body.classList.add('t-' + projeto);
    $('#lgFaixa').textContent = t.faixa;
    $('#lgLogo').src = t.logo; $('#lgLogo').alt = t.alt;
    $('#lgTag').textContent = t.tag;
    $('#lgTit').innerHTML = t.tit;
    $('#lgSub').textContent = t.sub;
    if(t.fontes){ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = t.fontes; document.head.appendChild(l); }
    if(t.maquina) $('#lgLeao').insertAdjacentHTML('afterend', maquinaSVG(null, null)); // no lugar do leão, a máquina do quiz
    else $('#lgLeao').src = '/raioxtributariodash/leao.webp';
  })();
  const ehCurto = () => proj().formato === 'curto';
  const ehEngr = () => proj().formato === 'engrenagens';
  const ehProc = () => proj().formato === 'processos';
  const ehVoo = () => proj().formato === 'voo';
  // texto do valor somado de um grupo: R$ nos tributários, nota média nas engrenagens (res.total = nota da máquina)
  const somaTxt = (soma, q) => ehVoo() ? 'prontidão média ' + (q ? Math.round(soma / q) : 0) + '%' : ehProc() ? 'maturidade média ' + (q ? Math.round(soma / q) : 0) + '%' : ehEngr() ? 'nota média ' + (q ? Math.round(soma / q) : 0) + '%' : curto(soma) + ' identificados';
  const linhaFat = f => FAT2.find(x => x[0] === f) || FAT_DP.find(x => x[0] === f) || FAT_VOO.find(x => x[0] === f);
  // faturamento por mês em número: o quiz completo manda o valor; os curtos, a faixa (piso ou meio dela)
  const fatNum = (e, meio) => { const f = e.perfil.faturamento; if(typeof f === 'number' || /^\d+(\.\d+)?$/.test(f || '')) return +f;
    const l = linhaFat(f); return l ? l[meio ? 3 : 2] : 0; };
  const funcTxt = v => { if(v == null || v === '') return ''; const l = FUNC2.find(x => x[0] === v); return l ? l[1] : String(v); };
  const funcNum = v => { const l = FUNC2.find(x => x[0] === v); return l ? l[2] : +v || 0; };
  const respTxt = (k, v) => k === 'regime' ? REG2[v] || v : k === 'setor' ? SET2[v] || SETORES[v] || v : k === 'funcionarios' ? funcTxt(v)
    : k === 'faturamento' ? (linhaFat(v) || [0, v])[1] : (CURTO[k] || {})[String(v)] || v;

  const brl = v => 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR');
  const curto = v => { v = v || 0;
    if(v >= 1e9) return 'R$ ' + (v / 1e9).toFixed(1).replace('.', ',') + ' bi';
    if(v >= 1e6) return 'R$ ' + (v / 1e6).toFixed(1).replace('.', ',') + ' mi';
    if(v >= 1e3) return 'R$ ' + Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil';
    return brl(v); };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const diaBR = d => new Date(d).toLocaleDateString('en-CA', {timeZone: 'America/Sao_Paulo'}); // AAAA-MM-DD em Brasília
  const hojeBR = () => diaBR(Date.now());
  const ehTeste = e => Boolean(e.teste); // marcado no servidor (lib/raiox.mjs), que é quem vê nome e e-mail

  // ---------- odômetro ----------
  const DIG = '<div class="dig"><ol>' + [...Array(10)].map((_, i) => `<li>${i}</li>`).join('') + '</ol></div>';
  function montaOdo(el, grupos){
    el.innerHTML = grupos.map(g => (g.virg ? '<span class="virg">,</span>' : '') +
      `<div class="grupo ${g.cls || ''}"><div class="digs">${DIG.repeat(g.n)}</div>${g.rot ? `<small>${g.rot}</small>` : ''}</div>`).join('');
  }
  function poeOdo(el, digitos){ // digitos = string com o mesmo número de casas do odômetro
    const casas = $$('.dig', el), primeiro = digitos.search(/[1-9]/);
    casas.forEach((c, i) => {
      const d = +digitos[i] || 0;
      c.querySelector('ol').style.transform = `translateY(-${d * 10}%)`;
      c.classList.toggle('apagado', primeiro === -1 ? i < casas.length - 1 : i < primeiro);
    });
  }
  const odoTotal = $('#odoTotal'), odoPessoas = $('#odoPessoas');
  // O contador grande não fica parado: a partir do total real, sobe sozinho RITMO reais por minuto
  // (de segundo em segundo) desde que a tela abriu. Os cartões e as abas continuam com os números reais.
  const RITMO = 1000;
  let totalReal = 0;
  const abriu = Date.now();
  function mostraTotal(){
    const v = totalReal + RITMO * (Date.now() - abriu) / 60000;
    const cents = Math.round(v * 100), reais = Math.floor(cents / 100);
    poeOdo(odoTotal, String(Math.min(reais, 999999999999)).padStart(12, '0') + String(cents % 100).padStart(2, '0'));
  }
  setInterval(() => { if(!$('#app').classList.contains('esc')) mostraTotal(); }, 1000);
  montaOdo(odoTotal, [{n:3, rot:'Bilhões'}, {n:3, rot:'Milhões'}, {n:3, rot:'Mil'}, {n:3, rot:'Reais'}, {n:2, rot:'Centavos', cls:'cent', virg:true}]);
  odoPessoas.innerHTML = DIG.repeat(5);
  $$('.dig ol').forEach(o => o.style.height = '1000%'); // cada li = 10% da fita
  $$('.dig li').forEach(li => li.style.height = '10%');

  // ---------- tooltip ----------
  const tip = $('#tip');
  const mostraTip = (ev, html) => { tip.innerHTML = html; tip.classList.add('on');
    const x = Math.min(ev.clientX + 14, innerWidth - tip.offsetWidth - 10), y = ev.clientY + 16 + tip.offsetHeight > innerHeight ? ev.clientY - tip.offsetHeight - 12 : ev.clientY + 16;
    tip.style.left = x + 'px'; tip.style.top = y + 'px'; };
  const someTip = () => tip.classList.remove('on');

  // l.cls = cor de status (jam/mid/okk) por barra; topo = valor da barra cheia (padrão: a maior)
  function barras(el, linhas, {fmt = v => v, tipFn, neutra, topo} = {}){
    if(!linhas.length){ el.innerHTML = '<div class="vazio">Sem dados ainda.</div>'; return; }
    const max = topo || Math.max(...linhas.map(l => l.v)) || 1;
    el.innerHTML = linhas.map((l, i) => `<div class="barra${neutra ? ' neutra' : ''}${l.cls ? ' ' + l.cls : ''}" data-i="${i}"><span class="n">${esc(l.n)}</span><span class="q">${fmt(l.v, l)}</span><span class="t"><i style="width:${Math.max(l.v / max * 100, 1.5)}%"></i></span></div>`).join('');
    if(tipFn) $$('.barra', el).forEach(b => { b.onmousemove = ev => mostraTip(ev, tipFn(linhas[b.dataset.i])); b.onmouseleave = someTip; });
  }
  const conta = (lista, chave) => { const m = new Map(); lista.forEach(e => { const k = chave(e); if(k != null && k !== '') m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;

  // ---------- gráfico de linha (envios por dia) ----------
  function linha(el, lista, dias){
    const fim = new Date(hojeBR() + 'T12:00:00'), n = dias;
    const serie = [...Array(n)].map((_, i) => { const d = new Date(fim); d.setDate(d.getDate() - (n - 1 - i)); const k = d.toISOString().slice(0, 10);
      const doDia = lista.filter(e => diaBR(e.ts) === k); return {k, d, q: doDia.length, v: doDia.reduce((s, e) => s + e.res.total, 0)}; });
    const W = el.clientWidth || 700, H = 230, pl = 34, pr = 10, pt = 12, pb = 26;
    const max = Math.max(4, ...serie.map(s => s.q)), passo = Math.ceil(max / 4);
    const topo = passo * 4;
    const X = i => pl + (n === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1)), Y = q => pt + (1 - q / topo) * (H - pt - pb);
    const pts = serie.map((s, i) => [X(i), Y(s.q)]);
    const caminho = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const area = caminho + ` L${X(n - 1)} ${Y(0)} L${X(0)} ${Y(0)} Z`;
    const cada = Math.ceil(n / 7);
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Diagnósticos por dia">
      <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22C55E" stop-opacity=".35"/><stop offset="1" stop-color="#22C55E" stop-opacity="0"/></linearGradient></defs>
      ${[0, 1, 2, 3, 4].map(j => `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${Y(j * passo)}" y2="${Y(j * passo)}"/><text class="eixo" x="${pl - 8}" y="${Y(j * passo) + 3.5}" text-anchor="end">${j * passo}</text>`).join('')}
      ${serie.map((s, i) => i % cada === (n - 1) % cada ? `<text class="eixo" x="${X(i)}" y="${H - 6}" text-anchor="middle">${s.d.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit'})}</text>` : '').join('')}
      <path d="${area}" fill="url(#ga)"/><path d="${caminho}" fill="none" stroke="#22C55E" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <line id="cruz" y1="${pt}" y2="${H - pb}" stroke="rgba(255,255,255,.3)" stroke-dasharray="3 3" style="display:none"/>
      <circle id="ponto" r="5" fill="#22C55E" stroke="#0D0D0D" stroke-width="2" style="display:none"/>
    </svg>`;
    const svg = $('svg', el), cruz = $('#cruz', el), ponto = $('#ponto', el);
    svg.onmousemove = ev => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W;
      const i = Math.max(0, Math.min(n - 1, Math.round((x - pl) / ((W - pl - pr) / Math.max(n - 1, 1)))));
      cruz.setAttribute('x1', X(i)); cruz.setAttribute('x2', X(i)); cruz.style.display = '';
      ponto.setAttribute('cx', X(i)); ponto.setAttribute('cy', Y(serie[i].q)); ponto.style.display = '';
      mostraTip(ev, `<b>${serie[i].d.toLocaleDateString('pt-BR', {weekday: 'short', day: '2-digit', month: 'short'})}</b><br>${serie[i].q} diagnóstico${serie[i].q === 1 ? '' : 's'}<br>${somaTxt(serie[i].v, serie[i].q)}`); };
    svg.onmouseleave = () => { cruz.style.display = 'none'; ponto.style.display = 'none'; someTip(); };
  }

  // ---------- estado ----------
  let TODOS = [], periodo = 'tudo', aberto = null, semTeste = true;

  // ---------- cidades (Tributário Raio-X · Cidades: as páginas de cada cidade num dashboard separado do principal, com abas) ----------
  // /tributario-raiox-goiania (e as variações -d1-, -q1-, -cne-) = Goiânia. Cidade nova vira aba sozinha.
  const NOMES_CID = {goiania: 'Goiânia', imperatriz: 'Imperatriz', ipatinga: 'Ipatinga', 'juiz-de-fora': 'Juiz de Fora', 'pouso-alegre': 'Pouso Alegre',
    uberlandia: 'Uberlândia', maringa: 'Maringá', salvador: 'Salvador', 'feira-de-santana': 'Feira de Santana', fortaleza: 'Fortaleza', 'sao-paulo': 'São Paulo',
    brasilia: 'Brasília', 'belo-horizonte': 'Belo Horizonte', 'sao-luis': 'São Luís', belem: 'Belém', cuiaba: 'Cuiabá', florianopolis: 'Florianópolis'};
  const AGRUPA = {'tributario-raiox-cidades': p => { const m = /^\/tributario-raiox(?:-(?:d1|q1|cne))?-([a-z0-9-]+)$/.exec(p || ''); return m && !/^(d1|q1|cne)$/.test(m[1]) ? m[1] : 'principal'; }};
  const temCidades = () => Boolean(AGRUPA[projeto]);
  const cidadeDe = e => temCidades() ? AGRUPA[projeto](e.pagina) : '';
  const nomeCid = c => c === 'todas' ? 'Todas' : c === 'principal' ? 'Sem cidade' : NOMES_CID[c] || c.split('-').map(w => w.length > 2 ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
  let cidade = (new URLSearchParams(location.search).get('cidade') || 'todas').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'todas';
  const naCidade = l => !temCidades() || cidade === 'todas' ? l : l.filter(e => cidadeDe(e) === cidade);
  function desenhaCidades(){
    const box = $('#cidades');
    if(!temCidades()){ box.classList.add('esc'); return; }
    const base = TODOS.filter(e => !e.excluido && !(semTeste && ehTeste(e))), q = {};
    base.forEach(e => { const c = cidadeDe(e); q[c] = (q[c] || 0) + 1; });
    const lista = Object.keys(q).filter(c => c !== 'principal').sort((a, b) => q[b] - q[a] || nomeCid(a).localeCompare(nomeCid(b)));
    if(cidade !== 'todas' && cidade !== 'principal' && !lista.includes(cidade)) lista.push(cidade); // link de cidade que ainda não tem diagnóstico
    const abas = ['todas', ...(q.principal || cidade === 'principal' ? ['principal'] : []), ...lista];
    box.classList.toggle('esc', abas.length < 3 && cidade === 'todas'); // só a principal: não precisa de abas
    $('#cidLista').innerHTML = '<small>Cidade</small>' + abas.map(c => `<button type="button" role="tab" class="cid${c === cidade ? ' on' : ''}" data-cid="${esc(c)}" aria-selected="${c === cidade}">${esc(nomeCid(c))} <em>${(c === 'todas' ? base.length : q[c] || 0).toLocaleString('pt-BR')}</em></button>`).join('');
    const lst = $('#cidLista'), on = $('#cidLista .on'); // no celular a barra rola até a cidade escolhida (só ao abrir ou trocar)
    if(on && lst.dataset.rolou !== cidade){ lst.dataset.rolou = cidade; const d = on.getBoundingClientRect().left - lst.getBoundingClientRect().left; if(d < 0 || d + on.offsetWidth > lst.clientWidth) lst.scrollLeft += d - 12; }
    $$('#cidLista [data-cid]').forEach(b => b.onclick = () => {
      cidade = b.dataset.cid; aberto = null;
      const u = new URL(location.href); if(cidade === 'todas') u.searchParams.delete('cidade'); else u.searchParams.set('cidade', cidade); history.replaceState(null, '', u);
      desenha(); });
  }

  const ativos = () => naCidade(TODOS.filter(e => !e.excluido)); // lixeira (só admin recebe) fica fora de todas as contas
  const filtrados = () => {
    let l = semTeste ? ativos().filter(e => !ehTeste(e)) : ativos();
    if(periodo === 'hoje') l = l.filter(e => diaBR(e.ts) === hojeBR());
    else if(periodo !== 'tudo') { const lim = Date.now() - +periodo * 864e5; l = l.filter(e => +new Date(e.ts) >= lim); }
    return l;
  };

  function desenha(){
    desenhaCidades();
    const L = filtrados(), N = L.length;
    const total = L.reduce((s, e) => s + (e.res.total || 0), 0);
    totalReal = total; mostraTotal();
    poeOdo(odoPessoas, String(Math.min(N, 99999)).padStart(5, '0'));
    const semT = semTeste ? ativos().filter(e => !ehTeste(e)) : ativos();
    const hoje = semT.filter(e => diaBR(e.ts) === hojeBR()).length;
    $('#hojeTxt').textContent = '+' + hoje + ' hoje';
    const E = ehEngr(), P = ehProc(), V = ehVoo();
    $('#mediaTxt').textContent = E || P || V ? media(L.map(notaMaq)) + '%' : curto(N ? total / N : 0);
    $('#mediaRot').textContent = V ? 'prontidão média' : P ? 'maturidade média' : E ? 'nota média da máquina' : 'em média por empresa';
    $('#maiorTxt').textContent = V ? pct(L.filter(e => notaMaq(e) >= 80).length, N) + '%' : P ? pct(L.filter(e => quadDe(e) === 2).length, N) + '%' : E ? pct(L.filter(e => resMaq(e) === 'jam').length, N) + '%' : curto(Math.max(0, ...L.map(e => e.res.total || 0)));
    $('#maiorRot').textContent = V ? 'liberadas para decolar' : P ? 'reféns do dono' : E ? 'das máquinas travando' : 'maior diagnóstico';

    $('#kRec').textContent = curto(L.reduce((s, e) => s + e.res.recuperacao, 0));
    $('#kBen').textContent = curto(L.reduce((s, e) => s + e.res.beneficios, 0));
    $('#kEco').textContent = curto(L.reduce((s, e) => s + e.res.economia, 0));
    const comPct = L.filter(e => e.res.pct > 0 && e.res.pct < 100);
    $('#kPct').textContent = (comPct.length ? Math.round(comPct.reduce((s, e) => s + e.res.pct, 0) / comPct.length) : 0) + '%';
    $('#kDiv').textContent = pct(L.filter(e => +e.perfil.divida).length, N) + '%';
    $('#kEco2').textContent = curto(L.reduce((s, e) => s + (e.res.economia || 0), 0));
    $('#kRec2').textContent = curto(L.reduce((s, e) => s + (e.res.recuperacao || 0), 0));
    $('#kQ2').textContent = L.filter(ehQualif).length.toLocaleString('pt-BR');
    $('#kQp2').textContent = pct(L.filter(ehQualif).length, N) + '%';
    $('#kOpp2').textContent = (N ? L.reduce((s, e) => s + (e.res.nOpps || 0), 0) / N : 0).toFixed(1).replace('.', ',');

    const dias = periodo === '7' ? 7 : periodo === 'hoje' ? 7 : periodo === '30' ? 30 :
      Math.min(90, Math.max(14, L.length ? Math.ceil((Date.now() - Math.min(...L.map(e => +new Date(e.ts)))) / 864e5) + 1 : 14));
    linha($('#gLinha'), L, dias);
    $('#linhaLeg').textContent = 'últimos ' + dias + ' dias';

    const tipQ = l => `<b>${esc(l.n)}</b><br>${l.v} empresa${l.v === 1 ? '' : 's'} · ${pct(l.v, N)}%<br>${somaTxt(l.soma, l.v)}`;
    const agrupa = (fn, ordem) => { const m = new Map(); L.forEach(e => { const k = fn(e); if(!k) return; const o = m.get(k) || {n: k, v: 0, soma: 0}; o.v++; o.soma += e.res.total; m.set(k, o); });
      const arr = [...m.values()]; return ordem ? ordem.map(k => m.get(k)).filter(Boolean) : arr.sort((a, b) => b.v - a.v); };
    const C = ehCurto();
    barras($('#bFat'), C || E || P || V ? agrupa(e => faixaDe(e.perfil.faturamento), (P ? FAT_DP : V ? FAT_VOO : FAT2).map(f => f[1])) : agrupa(e => (FAIXAS.find(([lim]) => +e.perfil.faturamento <= lim) || [])[1], FAIXAS.map(f => f[1])), {tipFn: tipQ});
    barras($('#bReg'), agrupa(e => REG2[e.perfil.regime] || e.perfil.regime, Object.values(REG2)), {tipFn: tipQ});
    barras($('#bSet'), agrupa(e => setorDe(e.perfil)).slice(0, 8), {tipFn: tipQ});
    barras($('#bUf'), agrupa(e => e.perfil.estado || e.perfil.uf).slice(0, 8), {tipFn: tipQ});
    if(C || E || P || V){
      barras($('#bFunc'), P ? agrupa(e => e.perfil.colaboradores, DP.colaboradores) : V ? agrupa(e => e.perfil.funcionarios, VOO.funcionarios) : agrupa(e => funcTxt(e.perfil.funcionarios), FUNC2.map(f => f[1])), {tipFn: tipQ});
      barras($('#bPag'), agrupa(e => e.pagina || '—'), {neutra: true, tipFn: tipQ});
    }
    if(C){
      for(const [el, k] of [['#bCnpj', 'cnpjs'], ['#bCli', 'cliente'], ['#bRev', 'revisao'], ['#bDono', 'dono'], ['#bMargem', 'margem'], ['#bFolha', 'folha']])
        barras($(el), agrupa(e => respTxt(k, e.perfil[k]), Object.values(CURTO[k])), {neutra: true, tipFn: tipQ});
    }
    if(E) desenhaEngr(L, agrupa, tipQ);
    if(P) desenhaProc(L, agrupa, tipQ);
    if(V) desenhaVoo(L, agrupa, tipQ);

    const opp = new Map(); L.forEach(e => (e.res.top || []).forEach(o => { const x = opp.get(o.nome) || {n: o.nome, v: 0, q: 0}; x.v += o.val; x.q++; opp.set(o.nome, x); }));
    barras($('#bOpp'), [...opp.values()].sort((a, b) => b.v - a.v).slice(0, 8), {fmt: curto, tipFn: l => `<b>${esc(l.n)}</b><br>apareceu em ${l.q} diagnóstico${l.q === 1 ? '' : 's'}<br>${curto(l.v)} somados`});

    const nao = Object.entries(AUD).map(([k, n]) => ({n, v: pct(L.filter(e => !+e.perfil[k]).length, N), q: L.filter(e => !+e.perfil[k]).length})).sort((a, b) => b.v - a.v);
    barras($('#bAud'), N ? nao : [], {fmt: v => v + '%', tipFn: l => `<b>${esc(l.n)}</b><br>${l.q} de ${N} responderam "não"`});
    const op = Object.entries(OPER).map(([k, n]) => ({n, v: pct(L.filter(e => +e.perfil[k]).length, N), q: L.filter(e => +e.perfil[k]).length})).filter(l => l.q).sort((a, b) => b.v - a.v);
    barras($('#bOp'), op, {fmt: v => v + '%', neutra: true, tipFn: l => `<b>${esc(l.n)}</b><br>${l.q} de ${N} empresas`});
    barras($('#bOri'), agrupa(e => { const u = e.utm || {}; return u.source ? u.source + (u.campaign ? ' · ' + u.campaign : '') : (u.fbclid ? 'Meta (sem UTM)' : 'Direto / sem UTM'); }).slice(0, 8), {neutra: true, tipFn: tipQ});

    $('#nLeadsAba').textContent = L.length;
    if(papel === 'admin'){ if(!editando()) tabela(); metricas(L); }
  }

  // ---------- Resultômetro da Máquina de Vendas (formato engrenagens) ----------
  const tipNota = l => `<b>${esc(l.n)}</b><br>${l.q} empresa${l.q === 1 ? '' : 's'} · nota média ${l.v}%`;
  function desenhaEngr(L, agrupa, tipQ){
    const N = L.length, sc = {};
    ENG.forEach(g => { sc[g.id] = media(L.map(e => notaEng(e, g.id))); });
    const med = media(L.map(notaMaq));
    $('#maqSvg').innerHTML = maquinaSVG(N ? sc : null, N ? med : null);
    $('#maqLista').innerHTML = ENG_ORD.map(g => { const p = sc[g.id], s = N ? stEng(p) : '';
      return `<div class="eng"><i>${numEng(g)}</i><b>${esc(g.nome)}</b><span class="p c-${s}">${N ? p + '%' : '—'}</span>
        <div class="s"><span class="c-${s}">${N ? ST_TXT[s] : 'Sem dados'}</span><em><u class="b-${s}" style="width:${N ? Math.max(p, 2) : 0}%"></u></em></div></div>`; }).join('');

    $('#kMed').textContent = med + '%';
    const trav = L.filter(e => resMaq(e) === 'jam').length;
    $('#kTrav').textContent = pct(trav, N) + '%';
    $('#kTravN').textContent = trav.toLocaleString('pt-BR');
    const pior = N ? ENG_ORD.slice().sort((a, b) => sc[a.id] - sc[b.id])[0] : null;
    $('#kPior').textContent = pior ? pior.nome : '—';
    $('#kPiorP').textContent = pior ? sc[pior.id] + '%' : '0%';
    $('#kQ3').textContent = L.filter(ehQualif).length.toLocaleString('pt-BR');
    $('#kQp3').textContent = pct(L.filter(ehQualif).length, N) + '%';

    // situação de cada engrenagem: quantas empresas com ela travada, rangendo ou girando
    const sit = ENG_ORD.map(g => { const c = {jam: 0, mid: 0, okk: 0}; L.forEach(e => c[stEng(notaEng(e, g.id))]++); return {g, c}; });
    barras($('#bEngr'), N ? ENG_ORD.map((g, i) => ({n: numEng(g) + ' · ' + g.nome, v: sc[g.id], cls: stEng(sc[g.id]), c: sit[i].c})) : [],
      {fmt: v => v + '%', topo: 100, tipFn: l => `<b>${esc(l.n)}</b><br>nota média ${l.v}% · ${ST_TXT[l.cls].toLowerCase()}<br>travada em ${l.c.jam} de ${N} empresa${N === 1 ? '' : 's'}`});
    const el = $('#bSit');
    el.innerHTML = N ? sit.map(({g, c}) => `<div class="pilha"><span class="n">${numEng(g)} · ${esc(g.nome)}</span><span class="q">${pct(c.jam, N)}% travada</span>
      <span class="t">${['jam', 'mid', 'okk'].map(k => c[k] ? `<i class="b-${k}" style="width:${(c[k] / N * 100).toFixed(2)}%"></i>` : '').join('')}</span></div>`).join('')
      : '<div class="vazio">Sem dados ainda.</div>';
    $$('.pilha', el).forEach((p, i) => { const {g, c} = sit[i];
      p.onmousemove = ev => mostraTip(ev, `<b>${esc(g.nome)}</b><br>${['jam', 'mid', 'okk'].map(k => `${ST_TXT[k]}: ${c[k]} (${pct(c[k], N)}%)`).join('<br>')}`);
      p.onmouseleave = someTip; });

    barras($('#bRes'), N ? ['jam', 'mid', 'okk'].map(k => { const x = L.filter(e => resMaq(e) === k); return {n: RES_TXT[k], v: x.length, soma: x.reduce((s, e) => s + notaMaq(e), 0), cls: k}; }) : [], {tipFn: tipQ});
    barras($('#bPior'), agrupa(e => (ENG.find(g => g.id === +e.perfil.pior) || {}).nome, ENG_ORD.map(g => g.nome)).map(l => ({...l, cls: 'jam'})), {tipFn: tipQ});
    barras($('#bCargo'), agrupa(e => cargoTxt(e.perfil.cargo), Object.values(CARGOS)), {tipFn: tipQ});

    // as 28 perguntas pela média das respostas (0 a 3 → 0 a 100%), das mais fracas
    const perg = [];
    ENG.forEach(g => g.qs.forEach((q, i) => {
      const v = L.map(e => respostasDe(e)[g.id - 1]).filter(r => r && r.length > i).map(r => +r[i]);
      if(v.length) perg.push({n: q, g: g.nome, v: Math.round(v.reduce((a, b) => a + b, 0) / (v.length * 3) * 100), q: v.length, z: v.filter(x => x === 0).length});
    }));
    perg.sort((a, b) => a.v - b.v);
    barras($('#bPerg'), perg.slice(0, 8).map(l => ({...l, cls: stEng(l.v)})), {fmt: v => v + '%', topo: 100,
      tipFn: l => `<b>${esc(l.n)}</b><br>${esc(l.g)} · nota média ${l.v}%<br>${l.z} de ${l.q} responderam "Não é a minha empresa"`});
  }
  // cor de cada opção pela posição (do pior para o melhor) nas perguntas de maturidade
  const corPos = (lista, v) => { const i = lista.indexOf(v), r = lista.length > 1 ? i / (lista.length - 1) : 1; return i < 0 ? '' : r < .34 ? 'jam' : r < .67 ? 'mid' : 'okk'; };
  function desenhaProc(L, agrupa, tipQ){
    const N = L.length, cont = [0, 0, 0, 0];
    L.forEach(e => { cont[quadDe(e)]++; });
    $('#mtz').innerHTML = matrizSVG(L, cont);
    $('#mtzLista').innerHTML = [0, 3, 1, 2].map(q => `<div class="perf"><i style="background:${QUAD[q].cor}"></i><b>${QUAD[q].n}</b><span class="p">${pct(cont[q], N)}%</span>
      <small>${cont[q]} empresa${cont[q] === 1 ? '' : 's'} · ${QUAD[q].d}</small></div>`).join('');
    $('#pMat').textContent = media(L.map(notaMaq)) + '%';
    $('#pRef').textContent = pct(cont[2], N) + '%';
    $('#pRefN').textContent = cont[2].toLocaleString('pt-BR');
    const dores = DP.dores.map(n => { const q = L.filter(e => doresDe(e).includes(n)).length; return {n, q, v: pct(q, N)}; }).sort((a, b) => b.q - a.q);
    $('#pDor').textContent = N && dores[0].q ? dores[0].n : '—';
    $('#pDorP').textContent = (N && dores[0].q ? dores[0].v : 0) + '%';
    $('#pQ').textContent = L.filter(ehQualif).length.toLocaleString('pt-BR');
    $('#pQp').textContent = pct(L.filter(ehQualif).length, N) + '%';
    barras($('#dPerfil'), N ? [0, 3, 1, 2].map(q => { const x = L.filter(e => quadDe(e) === q); return {n: QUAD[q].n, v: x.length, soma: x.reduce((s, e) => s + notaMaq(e), 0), cls: QUAD[q].cls}; }) : [], {tipFn: tipQ});
    barras($('#dNivel'), agrupa(e => e.perfil.maturidade, ['Baixa', 'Média', 'Alta']).map(l => ({...l, cls: {Baixa: 'jam', 'Média': 'mid', Alta: 'okk'}[l.n]})), {tipFn: tipQ});
    barras($('#dDores'), N ? dores.filter(l => l.q) : [], {fmt: v => v + '%', topo: 100, neutra: true, tipFn: l => `<b>${esc(l.n)}</b><br>${l.q} de ${N} empresa${N === 1 ? '' : 's'} (cada uma escolhe 2)`});
    for(const [el, k, cor] of [['#dPapel', 'papel', 1], ['#dAus', 'ausencia', 1], ['#dDoc', 'documentacao', 1], ['#dInd', 'indicadores', 1], ['#dCham', 'chamados', 1], ['#dLid', 'lideres', 1], ['#dTent', 'tentativa', 0], ['#dCargo', 'cargo', 0]])
      barras($(el), agrupa(e => e.perfil[k], DP[k]).map(l => ({...l, cls: cor ? corPos(DP[k], l.n) : ''})), {neutra: !cor, tipFn: tipQ});
    barras($('#dSeg'), agrupa(e => segDe(e.perfil), DP.segmento), {neutra: true, tipFn: tipQ});
  }
  // ---------- Plano de Voo 2027 (formato voo) ----------
  function desenhaVoo(L, agrupa, tipQ){
    const N = L.length, sc = VOO.areas.map((_, i) => media(L.map(e => notaArea(e, i)))), med = media(L.map(notaMaq));
    $('#vooSvg').innerHTML = vooSVG(N ? med : null);
    $('#vooLista').innerHTML = VOO.areas.map((n, i) => { const p = sc[i], s = N ? stVoo(p) : '';
      return `<div class="eng"><i>${String(i + 1).padStart(2, '0')}</i><b>${esc(n)}</b><span class="p c-${s}">${N ? p + '%' : '—'}</span>
        <div class="s"><span class="c-${s}">${N ? ST_VOO[s] : 'Sem dados'}</span><em><u class="b-${s}" style="width:${N ? Math.max(p, 2) : 0}%"></u></em></div></div>`; }).join('');
    $('#vMed').textContent = med + '%';
    const lib = L.filter(e => notaMaq(e) >= 80).length;
    $('#vLib').textContent = pct(lib, N) + '%';
    $('#vLibN').textContent = lib.toLocaleString('pt-BR');
    const pior = N ? sc.indexOf(Math.min(...sc)) : -1;
    $('#vPior').textContent = pior >= 0 ? VOO.areas[pior] : '—';
    $('#vPiorP').textContent = pior >= 0 ? sc[pior] + '%' : '0%';
    $('#vQ').textContent = L.filter(ehQualif).length.toLocaleString('pt-BR');
    $('#vQp').textContent = pct(L.filter(ehQualif).length, N) + '%';

    barras($('#vArea'), N ? VOO.areas.map((n, i) => ({n: String(i + 1).padStart(2, '0') + ' · ' + n, v: sc[i], cls: stVoo(sc[i])})) : [], {fmt: v => v + '%', topo: 100, tipFn: tipNota2(N)});
    const sit = VOO.areas.map((n, i) => { const c = {jam: 0, mid: 0, okk: 0}; L.forEach(e => c[stVoo(notaArea(e, i))]++); return {n, c}; });
    const el = $('#vSitArea');
    el.innerHTML = N ? sit.map(({n, c}, i) => `<div class="pilha"><span class="n">${String(i + 1).padStart(2, '0')} · ${esc(n)}</span><span class="q">${pct(c.jam, N)}% sem plano</span>
      <span class="t">${['jam', 'mid', 'okk'].map(k => c[k] ? `<i class="b-${k}" style="width:${(c[k] / N * 100).toFixed(2)}%"></i>` : '').join('')}</span></div>`).join('')
      : '<div class="vazio">Sem dados ainda.</div>';
    $$('.pilha', el).forEach((p, i) => { const {n, c} = sit[i];
      p.onmousemove = ev => mostraTip(ev, `<b>${esc(n)}</b><br>${['jam', 'mid', 'okk'].map(k => `${ST_VOO[k]}: ${c[k]} (${pct(c[k], N)}%)`).join('<br>')}`);
      p.onmouseleave = someTip; });
    barras($('#vSit'), agrupa(situacaoDe, VOO.situacao).map(l => ({...l, cls: corSit(l.n)})), {tipFn: tipQ});
    barras($('#vTrava'), agrupa(travaDe, [...VOO.areas, 'Rota completa']).map(l => ({...l, cls: l.n === 'Rota completa' ? 'okk' : 'jam'})), {tipFn: tipQ});
    barras($('#vAss'), agrupa(e => e.perfil.assento, VOO.assento).map(l => ({...l, cls: corPos(VOO.assento, l.n)})), {tipFn: tipQ});
    // as 25 perguntas pela média das respostas (0 a 2 → 0 a 100%), das mais fracas
    const perg = VOO_PERG.map(([id, a, n]) => { const v = L.map(e => respVoo(e, id)).filter(x => x != null && x >= 0 && x <= 2);
      return {n, g: VOO.areas[a], v: v.length ? Math.round(v.reduce((s, x) => s + x, 0) / (v.length * 2) * 100) : 0, q: v.length, z: v.filter(x => x === 0).length}; }).filter(l => l.q);
    perg.sort((a, b) => a.v - b.v);
    barras($('#vPerg'), perg.slice(0, 8).map(l => ({...l, cls: stVoo(l.v)})), {fmt: v => v + '%', topo: 100,
      tipFn: l => `<b>${esc(l.n)}</b><br>${esc(l.g)} · nota média ${l.v}%<br>${l.z} de ${l.q} ainda não têm`});
    const ck = VOO_CK.map(([id, n]) => { const v = L.map(e => respVoo(e, id)).filter(x => x != null); return {n, q: v.length, ok: v.filter(x => x === 2).length}; })
      .filter(l => l.q).map(l => ({...l, v: pct(l.ok, l.q), cls: stVoo(pct(l.ok, l.q))}));
    barras($('#vCk'), ck, {fmt: v => v + '%', topo: 100, tipFn: l => `<b>${esc(l.n)}</b><br>pronto em ${l.ok} de ${l.q} empresa${l.q === 1 ? '' : 's'}`});
    barras($('#vSeg'), agrupa(e => e.perfil.segmento, VOO.segmento), {neutra: true, tipFn: tipQ});
    barras($('#vUf'), agrupa(e => e.perfil.uf).slice(0, 8), {neutra: true, tipFn: tipQ});
  }
  const tipNota2 = N => l => `<b>${esc(l.n)}</b><br>prontidão média ${l.v}% · ${ST_VOO[l.cls].toLowerCase()}<br>${N} empresa${N === 1 ? '' : 's'}`;
  function metricasVoo(L){
    const N = L.length, Q = L.filter(ehQualif);
    $('#cVQ').textContent = media(Q.map(notaMaq)) + '%';
    $('#cVO').textContent = media(L.filter(e => !ehQualif(e)).map(notaMaq)) + '%';
    $('#cF31').textContent = pct(L.filter(e => VOO.funcionarios.indexOf(e.perfil.funcionarios) >= 2).length, N) + '%';
    $('#cVLib').textContent = pct(L.filter(e => situacaoDe(e) === VOO.situacao[3]).length, N) + '%';
    $('#cVSolo').textContent = pct(L.filter(e => situacaoDe(e) === VOO.situacao[0]).length, N) + '%';
    $('#cVDono').textContent = pct(L.filter(e => e.perfil.assento === VOO.assento[0]).length, N) + '%';
    const comFat = L.filter(e => fatNum(e, true) > 0);
    $('#cFat5').textContent = curto(comFat.length ? comFat.reduce((s, e) => s + fatNum(e, true), 0) / comFat.length : 0);
    const porGrupo = (lista, chave) => lista.map(([k, n]) => { const x = L.filter(e => chave(e) === k); return {n, q: x.length, v: media(x.map(notaMaq))}; })
      .filter(l => l.q).map(l => ({...l, cls: stVoo(l.v)}));
    const tipP = l => `<b>${esc(l.n)}</b><br>${l.q} empresa${l.q === 1 ? '' : 's'} · prontidão média ${l.v}%`;
    barras($('#vmFat'), porGrupo(FAT_VOO, e => e.perfil.faturamento), {fmt: v => v + '%', topo: 100, tipFn: tipP});
    barras($('#vmSeg'), porGrupo(VOO.segmento.map(s => [s, s]), e => e.perfil.segmento), {fmt: v => v + '%', topo: 100, tipFn: tipP});
    barras($('#vmFunc'), porGrupo(VOO.funcionarios.map(s => [s, s]), e => e.perfil.funcionarios), {fmt: v => v + '%', topo: 100, tipFn: tipP});
    const faixas = [[0, 39, '0 a 39% · em solo'], [40, 59, '40 a 59% · atrasado'], [60, 79, '60 a 79% · com restrições'], [80, 100, '80 a 100% · autorizada']];
    barras($('#vmNota'), N ? faixas.map(([a, b, n]) => ({n, v: L.filter(e => notaMaq(e) >= a && notaMaq(e) <= b).length, cls: stVoo(a)})) : [], {tipFn: tipQtd(N)});
    barras($('#bFuncQ'), VOO.funcionarios.map(n => { const x = L.filter(e => e.perfil.funcionarios === n); return {n, v: pct(x.filter(ehQualif).length, x.length), q: x.length, ql: x.filter(ehQualif).length}; }).filter(l => l.q),
      {fmt: v => v + '%', tipFn: l => `<b>${esc(l.n)}</b><br>${l.ql} de ${l.q} faturam ${qualifTxt()}`});
  }
  function metricasProc(L){
    const N = L.length, Q = L.filter(ehQualif);
    $('#cMatQ').textContent = media(Q.map(notaMaq)) + '%';
    $('#cMatO').textContent = media(L.filter(e => !ehQualif(e)).map(notaMaq)) + '%';
    $('#cC16').textContent = pct(L.filter(e => ['16 a 50', 'Mais de 50'].includes(e.perfil.colaboradores)).length, N) + '%';
    $('#cRota').textContent = pct(L.filter(e => quadDe(e) === 0).length, N) + '%';
    $('#cOper').textContent = pct(L.filter(e => e.perfil.papel === DP.papel[0]).length, N) + '%';
    $('#cSemInd').textContent = pct(L.filter(e => DP.indicadores.slice(0, 2).includes(e.perfil.indicadores)).length, N) + '%';
    const comFat = L.filter(e => fatNum(e, true) > 0);
    $('#cFat4').textContent = curto(comFat.length ? comFat.reduce((s, e) => s + fatNum(e, true), 0) / comFat.length : 0);
    const porGrupo = (lista, chave) => lista.map(([k, n]) => { const x = L.filter(e => chave(e) === k); return {n, q: x.length, v: media(x.map(notaMaq))}; })
      .filter(l => l.q).map(l => ({...l, cls: stEng(l.v)}));
    barras($('#mFat'), porGrupo(FAT_DP, e => e.perfil.faturamento), {fmt: v => v + '%', topo: 100, tipFn: tipNota});
    barras($('#mSeg'), porGrupo(DP.segmento.map(s => [s, s]), e => segDe(e.perfil)), {fmt: v => v + '%', topo: 100, tipFn: tipNota});
    barras($('#mCol'), porGrupo(DP.colaboradores.map(s => [s, s]), e => e.perfil.colaboradores), {fmt: v => v + '%', topo: 100, tipFn: tipNota});
    barras($('#bFuncQ'), DP.colaboradores.map(n => { const x = L.filter(e => e.perfil.colaboradores === n); return {n, v: pct(x.filter(ehQualif).length, x.length), q: x.length, ql: x.filter(ehQualif).length}; }).filter(l => l.q),
      {fmt: v => v + '%', tipFn: l => `<b>${esc(l.n)}</b><br>${l.ql} de ${l.q} faturam R$ 300 mil+/mês`});
  }
  function metricasEngr(L){
    const N = L.length, Q = L.filter(ehQualif);
    $('#cQn').textContent = media(Q.map(notaMaq)) + '%';
    $('#cQo').textContent = media(L.filter(e => !ehQualif(e)).map(notaMaq)) + '%';
    $('#cGir').textContent = pct(L.filter(e => resMaq(e) === 'okk').length, N) + '%';
    $('#cJam').textContent = (N ? L.reduce((s, e) => s + (+e.perfil.travadas || 0), 0) / N : 0).toFixed(1).replace('.', ',');
    $('#cDono').textContent = pct(L.filter(e => /^(Sócio|Presidente)/.test(e.perfil.cargo || '')).length, N) + '%';
    const comFat = L.filter(e => fatNum(e, true) > 0);
    $('#cFat3').textContent = curto(comFat.length ? comFat.reduce((s, e) => s + fatNum(e, true), 0) / comFat.length : 0);
    const faixas = [[0, 19, '0 a 19%'], [20, 39, '20 a 39%'], [40, 54, '40 a 54%'], [55, 69, '55 a 69%'], [70, 84, '70 a 84%'], [85, 100, '85 a 100%']];
    barras($('#bNota'), N ? faixas.map(([a, b, n]) => ({n, v: L.filter(e => notaMaq(e) >= a && notaMaq(e) <= b).length, cls: stEng(a)})) : [], {tipFn: tipQtd(N)});
    const porGrupo = (lista, chave) => lista.map(([k, n]) => { const x = L.filter(e => e.perfil[chave] === k); return {n, q: x.length, v: media(x.map(notaMaq))}; })
      .filter(l => l.q).map(l => ({...l, cls: stEng(l.v)}));
    barras($('#bNotaFat'), porGrupo(FAT2, 'faturamento'), {fmt: v => v + '%', topo: 100, tipFn: tipNota});
    barras($('#bNotaCargo'), porGrupo(Object.entries(CARGOS), 'cargo'), {fmt: v => v + '%', topo: 100, tipFn: tipNota});
  }

  // ---------- métricas (admin) ----------
  // faturamento/mês do público da reunião (Tributário Raio-X qualifica a partir de R$ 100 mil)
  const QUALIF = () => projeto === 'tributario-raiox' || projeto === 'tributario-raiox-cidades' ? 100000 : 200000;
  const qualifTxt = () => 'R$ ' + QUALIF() / 1000 + ' mil+/mês';
  const ehQualif = e => fatNum(e) >= QUALIF();
  const temWhats = e => ((e.lead || {}).telefone || '').replace(/\D/g, '').length >= 10;
  const tipQtd = (N) => l => `<b>${esc(l.n)}</b><br>${l.v} empresa${l.v === 1 ? '' : 's'} · ${pct(l.v, N)}%`;
  function metricas(L){
    const N = L.length, Q = L.filter(ehQualif), vQ = Q.reduce((s, e) => s + (e.res.total || 0), 0);
    $('#cN').textContent = N.toLocaleString('pt-BR');
    $('#c7').textContent = L.filter(e => +new Date(e.ts) >= Date.now() - 7 * 864e5).length.toLocaleString('pt-BR');
    $('#cDv').textContent = curto(L.reduce((s, e) => s + (+e.perfil.divida ? +e.perfil.passivo_valor || 0 : 0), 0));
    $('#cCarga').textContent = curto(L.reduce((s, e) => s + (e.res.carga || 0), 0));
    $('#cOpp').textContent = (N ? L.reduce((s, e) => s + (e.res.nOpps || 0), 0) / N : 0).toFixed(1).replace('.', ',');
    const comFat = L.filter(e => fatNum(e, true) > 0);
    $('#cFat').textContent = $('#cFat2').textContent = curto(comFat.length ? comFat.reduce((s, e) => s + fatNum(e, true), 0) / comFat.length : 0);
    $('#cEco2').textContent = curto(L.reduce((s, e) => s + (e.res.economia || 0), 0));
    $('#cRec2').textContent = curto(L.reduce((s, e) => s + (e.res.recuperacao || 0), 0));
    $('#cOpp2').textContent = (N ? L.reduce((s, e) => s + (e.res.nOpps || 0), 0) / N : 0).toFixed(1).replace('.', ',');
    $('#cF10').textContent = pct(L.filter(e => funcNum(e.perfil.funcionarios) >= 10).length, N) + '%';
    barras($('#bFuncQ'), FUNC2.map(([v, n]) => { const x = L.filter(e => e.perfil.funcionarios === v); return {n, v: pct(x.filter(ehQualif).length, x.length), q: x.length, ql: x.filter(ehQualif).length}; }).filter(l => l.q),
      {fmt: v => v + '%', tipFn: l => `<b>${esc(l.n)}</b><br>${l.ql} de ${l.q} faturam ${qualifTxt()}`});
    const porFaixa = (el, faixas, valor) => barras($(el), N ? faixas.map(([lim, n]) => ({n, v: 0, lim})).map((f, i, arr) => {
        f.v = L.filter(e => { const x = valor(e); return x != null && x <= f.lim && (i === 0 || x > arr[i - 1].lim); }).length; return f; }) : [],
      {neutra: true, tipFn: tipQtd(N)});
    porFaixa('#bValor', [[50000, 'Até R$ 50 mil'], [200000, 'R$ 50 a 200 mil'], [1000000, 'R$ 200 mil a 1 mi'], [5000000, 'R$ 1 a 5 mi'], [Infinity, 'Acima de R$ 5 mi']], e => e.res.total || 0);
    porFaixa('#bCarga', [[8, 'Até 8%'], [12, '8% a 12%'], [16, '12% a 16%'], [20, '16% a 20%'], [Infinity, 'Acima de 20%']], e => e.res.pct > 0 ? e.res.pct : null);
    const set = new Map(); L.forEach(e => { const k = setorDe(e.perfil); if(!k) return; const o = set.get(k) || {n: k, q: 0, s: 0}; o.q++; o.s += e.res.total || 0; set.set(k, o); });
    barras($('#bSetMed'), [...set.values()].map(o => ({...o, v: o.s / o.q})).sort((a, b) => b.v - a.v).slice(0, 8),
      {fmt: curto, tipFn: l => `<b>${esc(l.n)}</b><br>${l.q} empresa${l.q === 1 ? '' : 's'}<br>média ${curto(l.v)} · total ${curto(l.s)}`});
    barras($('#bRegQ'), Object.entries(REG2).map(([k, n]) => { const x = L.filter(e => e.perfil.regime === k); return {n, v: pct(x.filter(ehQualif).length, x.length), q: x.length, ql: x.filter(ehQualif).length}; }).filter(l => l.q),
      {fmt: v => v + '%', tipFn: l => `<b>${esc(l.n)}</b><br>${l.ql} de ${l.q} faturam ${qualifTxt()}`});
    $('#cQ').textContent = Q.length.toLocaleString('pt-BR');
    $('#cQp').textContent = pct(Q.length, N) + '%';
    $('#cQv').textContent = curto(vQ);
    $('#cQm').textContent = curto(Q.length ? vQ / Q.length : 0);
    $('#cW').textContent = pct(L.filter(temWhats).length, N) + '%';
    $('#cDiv').textContent = pct(L.filter(e => +e.perfil.divida).length, N) + '%';
    const hora = ts => +new Date(ts).toLocaleString('en-GB', {timeZone: 'America/Sao_Paulo', hour: '2-digit', hour12: false}) % 24;
    const faixas = [[0, 6, 'Madrugada (0h–6h)'], [6, 9, 'Manhã cedo (6h–9h)'], [9, 12, 'Manhã (9h–12h)'], [12, 14, 'Almoço (12h–14h)'], [14, 18, 'Tarde (14h–18h)'], [18, 21, 'Noite (18h–21h)'], [21, 24, 'Noite tarde (21h–24h)']];
    barras($('#bHora'), N ? faixas.map(([a, b, n]) => { const x = L.filter(e => { const h = hora(e.ts); return h >= a && h < b; }); return {n, v: x.length, soma: x.reduce((s, e) => s + e.res.total, 0)}; }) : [],
      {neutra: true, tipFn: l => `<b>${esc(l.n)}</b><br>${l.v} diagnóstico${l.v === 1 ? '' : 's'} · ${pct(l.v, N)}%<br>${somaTxt(l.soma, l.v)}`});
    const DS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    const dia = ts => new Date(diaBR(ts) + 'T12:00:00').getDay();
    barras($('#bDia'), N ? DS.map((n, i) => { const x = L.filter(e => dia(e.ts) === i); return {n, v: x.length, soma: x.reduce((s, e) => s + e.res.total, 0)}; }) : [],
      {neutra: true, tipFn: l => `<b>${esc(l.n)}</b><br>${l.v} diagnóstico${l.v === 1 ? '' : 's'} · ${pct(l.v, N)}%<br>${somaTxt(l.soma, l.v)}`});
    if(ehEngr()) metricasEngr(L);
    if(ehProc()) metricasProc(L);
    if(ehVoo()) metricasVoo(L);
  }

  // ---------- usuários (admin) ----------
  const req = (metodo, corpo) => fetch(API + '/usuarios', {method: metodo, credentials: 'same-origin', cache: 'no-store',
    headers: corpo ? {'Content-Type': 'application/json'} : {}, body: corpo ? JSON.stringify(corpo) : undefined})
    .then(async r => { const j = await r.json().catch(() => ({})); if(!r.ok) throw new Error(j.erro || 'Não deu certo.'); return j; });
  const msgU = (html, erro) => { const m = $('#uMsg'); m.innerHTML = html; m.classList.toggle('erro', Boolean(erro)); };
  const mostraSenha = (login, senha) => msgU(`Acesso de <b>${esc(login)}</b>: senha <code>${esc(senha)}</code> · copie agora, ela não aparece de novo. Endereço: ${esc(location.origin + location.pathname)}`);
  async function usuarios(){
    try {
      const {usuarios: U} = await req('GET');
      $('#tUsu').innerHTML = U.map(u => `<tr class="${u.ativo ? '' : 'inativo'}"><td class="mono">${esc(u.login)}</td><td>${esc(u.nome)}</td>
        <td><span class="papel ${u.papel}">${u.papel === 'admin' ? 'Admin' : 'Leitor'}</span></td>
        <td class="num" style="text-align:left">${u.ultimo_acesso ? quando(u.ultimo_acesso) : '—'}</td><td>${u.ativo ? 'Ativo' : 'Desativado'}</td>
        <td style="text-align:right;white-space:nowrap">${u.ativo ? `<button class="btn-l" data-senha="${esc(u.login)}" data-papel="${u.papel}" data-nome="${esc(u.nome)}">Nova senha</button>` : ''}
          <button class="btn-l" data-ativo="${u.ativo ? 0 : 1}" data-login="${esc(u.login)}">${u.ativo ? 'Desativar' : 'Reativar'}</button></td></tr>`).join('');
      $$('#tUsu [data-senha]').forEach(b => b.onclick = async () => {
        if(!confirm(`Gerar nova senha para ${b.dataset.senha}? A senha atual para de funcionar.`)) return;
        try { const j = await req('POST', {login: b.dataset.senha, nome: b.dataset.nome, papel: b.dataset.papel, novaSenha: true}); mostraSenha(b.dataset.senha, j.senha); usuarios(); }
        catch(e) { msgU(esc(e.message), true); } });
      $$('#tUsu [data-ativo]').forEach(b => b.onclick = async () => {
        try { await req('PATCH', {login: b.dataset.login, ativo: b.dataset.ativo === '1'}); msgU(''); usuarios(); } catch(e) { msgU(esc(e.message), true); } });
    } catch(e) { msgU(esc(e.message), true); }
  }
  $('#fUsuario').addEventListener('submit', async ev => {
    ev.preventDefault();
    const login = $('#uLogin').value.trim().toLowerCase();
    try { const j = await req('POST', {login, nome: $('#uNome').value.trim(), papel: $('#uPapel').value});
      if(j.senha) mostraSenha(login, j.senha); else msgU(`Acesso de <b>${esc(login)}</b> atualizado.`);
      $('#uLogin').value = ''; $('#uNome').value = ''; usuarios(); }
    catch(e) { msgU(esc(e.message), true); }
  });

  // ---------- tabela de leads (gestão: etapa, anotações, teste, lixeira, ações em massa) ----------
  const quando = ts => new Date(ts).toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
  const quandoAno = ts => new Date(ts).toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  const faixaDe = f => { if(f == null || f === '') return ''; if(typeof f === 'number' || /^\d+(\.\d+)?$/.test(f)) return (FAIXAS.find(([lim]) => +f <= lim) || [])[1] || '';
    return (linhaFat(f) || [0, f])[1]; };
  const setorDe = p => SETORES[p.setor] || SET2[p.setor] || p.setor || '';
  const rdTag = e => !e.rd ? '' : e.rd.status.startsWith('ok') ? `<span class="tag-rd" title="Enviado ao RD Station${e.rd.status === 'ok-sem-campos' ? ' (sem faturamento/funcionários: crie os campos no RD)' : ''}">RD</span>`
    : e.rd.status.startsWith('erro') ? `<span class="tag-rd x" title="${esc(e.rd.status)}">RD ✗</span>` : '';
  const soDig = t => (t || '').replace(/\D/g, '');
  const wa = (t, msg) => { const d = soDig(t); return d ? 'https://wa.me/' + (d.length <= 11 ? '55' + d : d) + (msg ? '?text=' + encodeURIComponent(msg) : '') : ''; };
  const ETAPAS = {novo: 'Novo', contato: 'Em contato', reuniao: 'Reunião marcada', cliente: 'Cliente', perdido: 'Perdido'};
  const opcoesEtapa = atual => Object.entries(ETAPAS).map(([k, n]) => `<option value="${k}"${k === atual ? ' selected' : ''}>${n}</option>`).join('');
  $('#mEtapa').insertAdjacentHTML('beforeend', opcoesEtapa(''));
  const piorDe = e => ENG.find(g => g.id === +e.perfil.pior);
  const msgWhats = e => `Olá, ${((e.lead.nome || '').trim().split(/\s+/)[0]) || 'tudo bem'}! Aqui é do time do Ricardo Nunes. ` + (ehVoo()
    ? `Vi que você fez o embarque do ${proj().nome} e a sua empresa ficou com ${notaMaq(e)}% de prontidão. Posso te mostrar como fechar o plano antes de janeiro?`
    : ehProc()
    ? `Vi que você fez o ${proj().nome} e a sua empresa ficou no perfil "${QUAD[quadDe(e)].n}". Posso te mostrar como organizar isso antes da imersão?`
    : ehEngr()
    ? `Vi que você fez o ${proj().nome}${piorDe(e) ? ` e a engrenagem que mais trava na sua empresa é ${piorDe(e).nome}` : ''}. Posso te mostrar como destravar?`
    : `Vi que você fez o ${proj().nome} e ele apontou ${brl(e.res.total)} em oportunidades para a sua empresa. Posso te mostrar os próximos passos?`);

  let etapa = 'todos', ordem = 'recente', soQualif = false, soWhats = false, limite = 100;
  const sel = new Set(), rascunho = {};
  const editando = () => { const a = document.activeElement; return Boolean(a && a.closest && a.closest('#tLeads') && /^(TEXTAREA|SELECT|INPUT)$/.test(a.tagName)); };

  // base = filtros de cima (período, testes, qualificados, WhatsApp, busca), antes da etapa
  function baseLeads(lixeira){
    const q = $('#busca').value.trim().toLowerCase();
    let L = lixeira ? naCidade(TODOS.filter(e => e.excluido)) : filtrados();
    if(soQualif) L = L.filter(ehQualif);
    if(soWhats) L = L.filter(temWhats);
    if(q) L = L.filter(e => [e.lead.nome, e.lead.email, e.lead.telefone, soDig(e.lead.telefone), e.perfil.nome, setorDe(e.perfil), e.perfil.estado, e.perfil.uf, faixaDe(e.perfil.faturamento), funcTxt(e.perfil.funcionarios),
      REGIMES[e.perfil.regime], cargoTxt(e.perfil.cargo), e.perfil.segmento, e.perfil.perfil_nome, ETAPAS[e.status], ...(e.notas || []).map(n => n.texto)].join(' ').toLowerCase().includes(q));
    return L;
  }
  function listaLeads(){
    let L = etapa === 'lixeira' ? baseLeads(true) : baseLeads(false).filter(e => etapa === 'todos' || e.status === etapa);
    const f = {recente: (a, b) => +new Date(b.ts) - +new Date(a.ts), antigo: (a, b) => +new Date(a.ts) - +new Date(b.ts),
      valor: ehEngr() || ehProc() || ehVoo() ? (a, b) => notaMaq(a) - notaMaq(b) : (a, b) => (b.res.total || 0) - (a.res.total || 0), // engrenagens: mais travada primeiro
      fat: (a, b) => (+b.perfil.faturamento || 0) - (+a.perfil.faturamento || 0),
      nome: (a, b) => (a.lead.nome || '').localeCompare(b.lead.nome || '', 'pt-BR')}[ordem];
    return L.slice().sort(f);
  }
  // mesmo e-mail ou WhatsApp em mais de um diagnóstico
  function repetidos(){
    const m = new Map(), chaves = e => [(e.lead.email || '').toLowerCase().trim(), soDig(e.lead.telefone).slice(-9)].filter(k => k.length >= 6);
    ativos().forEach(e => chaves(e).forEach(k => m.set(k, (m.get(k) || 0) + 1)));
    return e => Math.max(1, ...chaves(e).map(k => m.get(k) || 1));
  }

  function desenhaEtapas(){
    const base = baseLeads(false), lixo = naCidade(TODOS.filter(e => e.excluido)).length;
    const btn = (k, n, q, cls = '') => `<button class="${cls}${etapa === k ? ' on' : ''}" data-et="${k}">${n} <b>${q}</b></button>`;
    $('#etapas').innerHTML = btn('todos', 'Todos', base.length) +
      Object.entries(ETAPAS).map(([k, n]) => btn(k, `<span class="st st-${k}">${n}</span>`, base.filter(e => e.status === k).length)).join('') +
      btn('lixeira', 'Lixeira', lixo, 'lixo') +
      (etapa === 'lixeira' && lixo ? '<button class="esvaziar" data-esvaziar>Esvaziar lixeira</button>' : '');
    $$('#etapas [data-et]').forEach(b => b.onclick = () => { etapa = b.dataset.et; sel.clear(); aberto = null; limite = 100; tabela(); });
    const ev = $('#etapas [data-esvaziar]');
    if(ev) ev.onclick = () => { if(confirm(`Apagar de vez os ${lixo} lead(s) da lixeira? Isso não tem volta.`)) acao({acao: 'esvaziar'}, n => `${n} lead(s) apagado(s) de vez.`); };
  }

  function tabela(){
    desenhaEtapas();
    const L = listaLeads(), lixeira = etapa === 'lixeira', rep = repetidos();
    const vis = new Set(L.map(e => e.id));
    [...sel].forEach(id => { if(!vis.has(id)) sel.delete(id); });
    massa();
    $('.mais').classList.toggle('esc', L.length <= limite);
    $('#mais').textContent = `Mostrar mais (${L.length - limite} restantes)`;
    $('#selTodos').checked = L.length > 0 && L.every(e => sel.has(e.id));
    $('#selTodos').indeterminate = sel.size > 0 && !$('#selTodos').checked;
    if(!L.length){ $('#tLeads').innerHTML = `<tr><td colspan="10"><div class="vazio">${lixeira ? 'A lixeira está vazia.' : 'Nenhum lead com esses filtros.'}</div></td></tr>`; return; }
    $('#tLeads').innerHTML = L.slice(0, limite).map(e => {
      const p = e.perfil, l = e.lead, link = wa(l.telefone), r = rep(e);
      let h = `<tr class="lin${sel.has(e.id) ? ' sel' : ''}" data-id="${esc(e.id)}">
        <td class="ck"><input type="checkbox" data-ck="${esc(e.id)}"${sel.has(e.id) ? ' checked' : ''} aria-label="Selecionar"></td>
        <td class="num" style="text-align:left">${quando(e.ts)}</td>
        <td><div class="nome">${esc(l.nome) || '—'}${ehTeste(e) ? '<span class="tag-t">teste</span>' : ''}${r > 1 ? `<span class="tag-r" title="Mesmo e-mail ou WhatsApp em ${r} diagnósticos">repetido ×${r}</span>` : ''}${(e.notas || []).length ? `<span class="tag-n" title="Anotações">✎ ${e.notas.length}</span>` : ''}${rdTag(e)}</div></td>
        <td>${link ? `<a href="${link}" target="_blank" rel="noopener">${esc(l.telefone)}</a>` : '—'}</td>
        <td>${l.email ? `<a href="mailto:${esc(l.email)}">${esc(l.email)}</a>` : '—'}</td>
        ${ehVoo() ? `<td>${p.nome ? `<div class="nome">${esc(p.nome)}</div>` : ''}${esc(p.segmento || '—')}<div class="sub">${esc(p.uf || '')}${p.assento ? ' · ' + esc(p.assento) : ''}</div></td>`
          : ehProc() ? `<td>${p.nome ? `<div class="nome">${esc(p.nome)}</div>` : ''}${esc(p.segmento || '—')}<div class="sub">${esc(p.cargo || '')}${p.perfil_nome ? ' · ' + esc(p.perfil_nome) : ''}</div></td>`
          : ehEngr() ? `<td>${esc(cargoTxt(p.cargo) || '—')}${piorDe(e) ? `<div class="sub">trava: ${esc(piorDe(e).nome)}</div>` : ''}</td>`
          : `<td>${p.nome ? `<div class="nome">${esc(p.nome)}</div>` : ''}${esc(setorDe(p) || '—')}<div class="sub">${esc(p.estado || p.uf || '')} · ${esc(REG2[p.regime] || p.regime || '')}</div></td>`}
        <td>${esc(faixaDe(p.faturamento)) || '—'}</td>
        <td>${esc(funcTxt(p.funcionarios ?? p.colaboradores)) || '—'}</td>
        <td>${lixeira ? '<span class="st st-perdido">Na lixeira</span>' : `<select class="etapa-sel" data-et-id="${esc(e.id)}" aria-label="Etapa">${opcoesEtapa(e.status)}</select>`}</td>
        ${ehVoo() ? `<td class="num val ${stVoo(notaMaq(e))}" title="${esc(situacaoDe(e))}">${notaMaq(e)}%</td>`
          : ehProc() ? `<td class="num val ${QUAD[quadDe(e)].cls}" title="${QUAD[quadDe(e)].n}">${esc(p.maturidade || '')} · ${notaMaq(e)}%</td>`
          : ehEngr() ? `<td class="num val ${stEng(notaMaq(e))}" title="${RES_TXT[resMaq(e)]}">${notaMaq(e)}%</td>` : `<td class="num val">${brl(e.res.total)}</td>`}</tr>`;
      if(aberto === e.id){
        const sinais = Object.entries(OPER).filter(([k]) => +p[k]).map(([, n]) => `<span>${esc(n)}</span>`).join('') || '<span>Nenhum</span>';
        const naoF = Object.entries(AUD).filter(([k]) => !+p[k]).map(([, n]) => `<span>${esc(n)}</span>`).join('') || '<span>Tudo em dia</span>';
        const notas = (e.notas || []).slice().reverse().map(n => `<li><small>${esc(n.por)} · ${quandoAno(n.em)}</small><p>${esc(n.texto)}</p><button data-tirar="${esc(n.id)}" title="Apagar anotação" aria-label="Apagar anotação">×</button></li>`).join('');
        const origem = `<h4 style="margin-top:16px">Origem</h4><div class="chips">${Object.entries(e.utm || {}).map(([k, v]) => `<span>${esc(k)}: ${esc(v)}</span>`).join('') || '<span>Direto / sem UTM</span>'}${e.pagina ? `<span>página: ${esc(e.pagina)}</span>` : ''}</div>`;
        const nao = ehEngr() ? ENG_ORD.flatMap(g => g.qs.filter((q, i) => (respostasDe(e)[g.id - 1] || '')[i] === '0').map(q => `<span title="${esc(g.nome)}">${esc(q)}</span>`)).join('') : '';
        const naoTem = s => VOO_PERG.filter(([id]) => respVoo(e, id) === s).map(([, a, n]) => `<span title="${esc(VOO.areas[a])}">${esc(n)}</span>`).join('');
        const numeros = ehVoo()
          ? `<li><span>Prontidão</span><span class="c-${stVoo(notaMaq(e))}">${notaMaq(e)}% · ${esc(situacaoDe(e))}</span></li>
            <li><span>Assento</span><span>${esc(p.assento || '—')}</span></li>
            <li><span>Onde a rota trava</span><span>${esc(travaDe(e))}</span></li>
            <li><span>Checklist de decolagem</span><span>${+p.checklist || 0} de ${VOO_CK.length} prontos</span></li>
            <li><span>Faturamento · funcionários</span><span>${esc(faixaDe(p.faturamento) || '—')} · ${esc(p.funcionarios || '—')}</span></li>
            <li><span>Segmento · estado</span><span>${esc(p.segmento || '—')} · ${esc(p.uf || '—')}</span></li>`
          : ehProc()
          ? `<li><span>Maturidade</span><span class="c-${QUAD[quadDe(e)].cls}">${esc(p.maturidade || '—')} · ${notaMaq(e)}%</span></li>
            <li><span>Faturamento · colaboradores</span><span>${esc(faixaDe(p.faturamento) || '—')} · ${esc(p.colaboradores || '—')}</span></li>
            <li><span>Papel · segmento</span><span>${esc(p.cargo || '—')} · ${esc(p.segmento || '—')}</span></li>`
          : ehEngr()
          ? `<li><span>Nota da máquina</span><span class="c-${stEng(notaMaq(e))}">${notaMaq(e)}% · ${RES_TXT[resMaq(e)]}</span></li>
            <li><span>Travadas · rangendo</span><span>${+p.travadas || 0} · ${+p.rangendo || 0}</span></li>
            <li><span>Faturamento · funcionários</span><span>${esc(faixaDe(p.faturamento) || '—')} · ${esc(funcTxt(p.funcionarios) || '—')}</span></li>
            <li><span>Cargo</span><span>${esc(cargoTxt(p.cargo) || '—')}</span></li>`
          : ehCurto()
          ? `<li><span>Economia por ano</span><span>${brl(e.res.economia)}</span></li>
            <li><span>Recuperável</span><span>${brl(e.res.recuperacao)}</span></li>
            <li><span>Faturamento · funcionários</span><span>${esc(faixaDe(p.faturamento) || '—')} · ${esc(funcTxt(p.funcionarios) || '—')}</span></li>`
          : `<li><span>Imposto estimado por ano</span><span>${brl(e.res.carga)}</span></li>
            <li><span>Economia por ano</span><span>${brl(e.res.economia)}</span></li>
            <li><span>Faturamento por mês</span><span>${p.faturamento ? brl(p.faturamento) : '—'}</span></li>
            <li><span>Funcionários CLT · anos de empresa</span><span>${esc(p.funcionarios)} · ${esc(p.anos)}+</span></li>
            ${+p.divida ? `<li><span>Dívida fiscal informada</span><span>${brl(p.passivo_valor)}</span></li>` : ''}`;
        const meio = ehVoo()
          ? `<div><h4>Ainda não tem</h4><div class="chips">${naoTem(0) || '<span>Nenhum ponto</span>'}</div>
            <h4 style="margin-top:16px">Tem em parte</h4><div class="chips">${naoTem(1) || '<span>Nenhum ponto</span>'}</div>${origem}</div>`
          : ehProc()
          ? `<div><h4>Respostas</h4><ul>${DP_PERG.filter(([k]) => p[k]).map(([k, n]) => `<li><span>${esc(n)}</span><span>${esc(p[k])}</span></li>`).join('')}</ul>
            <h4 style="margin-top:16px">Maiores dores</h4><div class="chips">${doresDe(e).map(d => `<span>${esc(d)}</span>`).join('') || '<span>—</span>'}</div>
            ${p.resultado ? `<h4 style="margin-top:16px">O que espera da imersão</h4><div class="det-txt">${esc(p.resultado)}</div>` : ''}
            ${p.processo ? `<h4 style="margin-top:16px">Processo que mais trava</h4><div class="det-txt">${esc(p.processo)}</div>` : ''}${origem}</div>`
          : ehEngr()
          ? `<div><h4>Respondeu "Não é a minha empresa"</h4><div class="chips">${nao || '<span>Nenhuma pergunta</span>'}</div>${origem}</div>`
          : ehCurto()
          ? `<div><h4>Respostas</h4><ul>${PERGUNTAS.filter(([k]) => p[k] != null && p[k] !== '').map(([k, n]) => `<li><span>${esc(n)}</span><span>${esc(respTxt(k, p[k]))}</span></li>`).join('')}</ul>
            <h4 style="margin-top:16px">Origem</h4><div class="chips">${Object.entries(e.utm || {}).map(([k, v]) => `<span>${esc(k)}: ${esc(v)}</span>`).join('') || '<span>Direto / sem UTM</span>'}${e.pagina ? `<span>página: ${esc(e.pagina)}</span>` : ''}</div></div>`
          : `<div><h4>Como opera</h4><div class="chips">${sinais}</div>
            <h4 style="margin-top:16px">Auditoria do dono: respondeu "não"</h4><div class="chips">${naoF}</div>
            <h4 style="margin-top:16px">Origem</h4><div class="chips">${Object.entries(e.utm || {}).map(([k, v]) => `<span>${esc(k)}: ${esc(v)}</span>`).join('') || '<span>Direto / sem UTM</span>'}</div></div>`;
        const rdLinha = !e.rd ? (rdLigado ? ' · ainda não foi para o RD' : '') : e.rd.status.startsWith('ok') ? ` · enviado ao RD em ${quandoAno(e.rd.em)}${e.rd.status === 'ok-sem-campos' ? ' (sem faturamento/funcionários)' : ''}`
          : e.rd.status.startsWith('erro') ? ` · RD: ${esc(e.rd.status.replace(/^erro: /, ''))}` : ' · enviando ao RD';
        h += `<tr class="det"><td colspan="10"><div class="det-g">
          ${ehVoo()
            ? `<div><h4>Áreas do plano (da mais fraca)</h4><ul>${(e.res.top || []).map(o => `<li><span>${esc(o.nome)}</span><span class="c-${stVoo(o.val)}">${Math.round(o.val)}% · ${ST_VOO[stVoo(o.val)]}</span></li>`).join('') || '<li>—</li>'}</ul>`
            : ehProc()
            ? `<div><h4>Perfil: ${esc(QUAD[quadDe(e)].n)}</h4><ul>${(e.res.top || []).map(o => `<li><span>${esc(o.nome)}</span><span class="c-${stEng(o.val)}">${Math.round(o.val)}%</span></li>`).join('') || '<li>—</li>'}</ul>`
            : ehEngr()
            ? `<div><h4>Engrenagens (da mais travada)</h4><ul>${(e.res.top || []).map(o => `<li><span>${esc(o.nome)}</span><span class="c-${stEng(o.val)}">${Math.round(o.val)}% · ${ST_TXT[stEng(o.val)]}</span></li>`).join('') || '<li>—</li>'}</ul>`
            : `<div><h4>Oportunidades encontradas (${e.res.nOpps})</h4><ul>${(e.res.top || []).map(o => `<li><span>${esc(o.nome)}</span><span>${brl(o.val)}</span></li>`).join('') || '<li>—</li>'}</ul>`}
            <h4 style="margin-top:16px">Números</h4><ul>${numeros}</ul></div>
          ${meio}
          <div class="gest">
            <div><h4>Ações</h4><div class="acoes">
              ${link ? `<a class="btn-l" href="${wa(l.telefone, msgWhats(e))}" target="_blank" rel="noopener">WhatsApp com mensagem pronta</a>` : ''}
              <button class="btn-l" data-copiar>Copiar contato</button>
              ${rdLigado && !lixeira ? `<button class="btn-l" data-rd>${e.rd && e.rd.status.startsWith('ok') ? 'Reenviar ao RD' : 'Enviar ao RD'}</button>` : ''}
              ${lixeira ? `<button class="btn-l" data-um="restaurar">Restaurar</button><button class="btn-l perigo" data-um="apagar">Apagar de vez</button>`
                : `<button class="btn-l" data-um="${ehTeste(e) ? 'real' : 'teste'}">${ehTeste(e) ? 'Não é teste' : 'Marcar como teste'}</button>
                   <button class="btn-l perigo" data-um="excluir">Excluir</button>`}
            </div>
            <div class="sub">Chegou em ${quandoAno(e.ts)}${e.gestao ? ` · última mudança por ${esc(e.gestao.por)} em ${quandoAno(e.gestao.em)}` : ''}${e.excluido ? ` · excluído por ${esc(e.excluido.por)} em ${quandoAno(e.excluido.em)}` : ''}${e.testeManual != null ? ' · teste marcado à mão' : ''}${rdLinha}</div></div>
            <div><h4>Anotações</h4>${notas ? `<ul class="notas">${notas}</ul>` : ''}
              <form class="nova-nota" data-nota="${esc(e.id)}"><textarea maxlength="2000" placeholder="Ex.: liguei, pediu para retornar na sexta">${esc(rascunho[e.id] || '')}</textarea><button class="btn-r">Salvar anotação</button></form></div>
          </div>
        </div></td></tr>`;
      }
      return h;
    }).join('');

    const T = $('#tLeads'), porId = id => TODOS.find(e => e.id === id);
    $$('tr.lin', T).forEach(tr => tr.onclick = ev => {
      if(ev.target.closest('a,select,input,button,label')) return;
      aberto = aberto === tr.dataset.id ? null : tr.dataset.id; tabela(); });
    $$('[data-ck]', T).forEach(c => c.onchange = () => { c.checked ? sel.add(c.dataset.ck) : sel.delete(c.dataset.ck); tabela(); });
    $$('[data-et-id]', T).forEach(s => s.onchange = () => { const id = s.dataset.etId; s.blur();
      acao({acao: 'status', ids: [id], status: s.value}, () => `Etapa: ${ETAPAS[s.value]}.`); });
    const det = $('tr.det', T);
    if(!det) return;
    const e = porId(aberto);
    $$('[data-um]', det).forEach(b => b.onclick = () => emMassa(b.dataset.um, [aberto]));
    const cp = $('[data-copiar]', det);
    if(cp) cp.onclick = () => {
      const t = [e.lead.nome, e.lead.telefone, e.lead.email, e.perfil.nome, faixaDe(e.perfil.faturamento), funcTxt(e.perfil.funcionarios) && funcTxt(e.perfil.funcionarios) + ' funcionários'].filter(Boolean).join(' · ');
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => avisa('Contato copiado.'), () => prompt('Copie o contato:', t));
    };
    const brd = $('[data-rd]', det);
    if(brd) brd.onclick = async () => {
      brd.disabled = true; brd.textContent = 'Enviando…';
      try { const j = await integ('POST', {acao: 'um', id: aberto}); avisa(j.aviso ? 'Enviado ao RD, mas sem faturamento/funcionários (crie os campos no RD).' : 'Lead enviado ao RD Station.'); }
      catch(x) { avisa(x.message, true); }
      carrega();
    };
    $$('[data-tirar]', det).forEach(b => b.onclick = () => { if(confirm('Apagar esta anotação?')) acao({acao: 'tirarNota', id: aberto, nota: b.dataset.tirar}, () => 'Anotação apagada.'); });
    const f = $('form.nova-nota', det), ta = $('textarea', f);
    ta.oninput = () => { rascunho[aberto] = ta.value; };
    f.onsubmit = ev => { ev.preventDefault(); const texto = ta.value.trim(); if(!texto) return ta.focus();
      const id = aberto; ta.blur();
      acao({acao: 'nota', id, texto}, () => { delete rascunho[id]; return 'Anotação salva.'; }); };
  }

  // barra de ações em massa
  function massa(){
    const lixeira = etapa === 'lixeira';
    $('#massa').classList.toggle('esc', !sel.size);
    $('#nSel').textContent = sel.size;
    $$('#massa .so-ativos').forEach(x => x.classList.toggle('esc', lixeira));
    $$('#massa .so-lixo').forEach(x => x.classList.toggle('esc', !lixeira));
  }
  function emMassa(m, ids){
    const n = ids.length, s = n === 1 ? '' : 's';
    if(m === 'teste') return acao({acao: 'teste', ids, teste: true}, () => `${n} lead${s} marcado${s} como teste.`);
    if(m === 'real') return acao({acao: 'teste', ids, teste: false}, () => `${n} lead${s} marcado${s} como lead de verdade.`);
    if(m === 'restaurar') return acao({acao: 'restaurar', ids}, k => `${k} lead${s} restaurado${s}.`, () => sel.clear());
    if(m === 'excluir') return acao({acao: 'excluir', ids}, k => `${k} lead${s} na lixeira.`, () => { sel.clear(); if(ids.includes(aberto)) aberto = null; },
      () => acao({acao: 'restaurar', ids}, k => `${k} lead${s} de volta.`));
    if(m === 'apagar'){
      if(!confirm(`Apagar de vez ${n} lead${s}? Isso não tem volta.`)) return;
      return acao({acao: 'apagar', ids}, k => `${k} lead${s} apagado${s} de vez.`, () => { sel.clear(); aberto = null; });
    }
  }
  $$('#massa [data-m]').forEach(b => b.onclick = () => {
    const m = b.dataset.m, ids = [...sel];
    if(m === 'limpar'){ sel.clear(); return tabela(); }
    if(m === 'csv') return baixaCSV(listaLeads().filter(e => sel.has(e.id)));
    emMassa(m, ids);
  });
  $('#mEtapa').onchange = () => { const v = $('#mEtapa').value; $('#mEtapa').value = ''; if(!v) return;
    const ids = [...sel]; acao({acao: 'status', ids, status: v}, k => `${k} lead(s) em "${ETAPAS[v]}".`); };
  $('#selTodos').onchange = () => { const L = listaLeads(); if($('#selTodos').checked) L.forEach(e => sel.add(e.id)); else sel.clear(); tabela(); };
  $('#mais').onclick = () => { limite += 100; tabela(); };

  // chama a API, avisa e recarrega. depois() roda antes de redesenhar; desfazer() vira o botão "Desfazer" do aviso.
  async function acao(corpo, msg, depois, desfazer){
    try {
      const r = await fetch(API + '/envios', {method: 'PATCH', credentials: 'same-origin', cache: 'no-store',
        headers: {'Content-Type': 'application/json'}, body: JSON.stringify(corpo)});
      const j = await r.json().catch(() => ({}));
      if(r.status === 401){ entra(null); return; }
      if(!r.ok) throw new Error(j.erro || 'Não deu certo.');
      if(depois) depois();
      avisa(msg ? msg(j.n) : 'Feito.', false, desfazer);
      await carrega();
    } catch(e) { avisa(e.message, true); }
  }
  let tt;
  function avisa(texto, erro, desfazer){
    const t = $('#toast');
    t.innerHTML = `<span>${esc(texto)}</span>${desfazer ? '<button>Desfazer</button>' : ''}`;
    t.classList.toggle('erro', Boolean(erro)); t.classList.add('on');
    if(desfazer) $('button', t).onclick = () => { t.classList.remove('on'); desfazer(); };
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), desfazer ? 7000 : 3500);
  }

  function baixaCSV(lista){
    const L = lista || listaLeads(), cel = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    if(ehVoo()){
      const cab = ['data', 'nome', 'empresa', 'estado', 'segmento', 'funcionarios', 'faturamento_mes', 'prontidao', 'situacao', 'assento', 'rota_trava_em', 'checklist',
        ...VOO.areas.map(a => 'nota_' + a.normalize('NFD').replace(/[^\w]/g, '').toLowerCase()), ...VOO_PERG.map(([id]) => 'resp_' + id),
        'etapa', 'teste', 'anotacoes', 'pagina', 'utm_source', 'utm_campaign', 'utm_content'];
      const linhas = L.map(e => { const p = e.perfil;
        return [quandoAno(e.ts), e.lead.nome, p.nome, p.uf, p.segmento, p.funcionarios, faixaDe(p.faturamento), notaMaq(e), situacaoDe(e), p.assento, travaDe(e), +p.checklist || 0,
          ...VOO.areas.map((_, i) => notaArea(e, i)), ...VOO_PERG.map(([id]) => respVoo(e, id)),
          e.excluido ? 'lixeira' : ETAPAS[e.status] || '', ehTeste(e) ? 'sim' : 'não', (e.notas || []).map(n => `[${quandoAno(n.em)} ${n.por}] ${n.texto}`).join(' | '),
          e.pagina, (e.utm || {}).source, (e.utm || {}).campaign, (e.utm || {}).content].map(cel).join(';'); });
      return salvaCSV(cab, linhas);
    }
    if(ehProc()){
      const ks = DP_PERG.map(([k]) => k);
      const cab = ['data', 'nome', 'whatsapp', 'empresa', ...ks, 'dores', 'o_que_espera', 'processo_que_trava', 'maturidade', 'maturidade_pct', 'perfil',
        'etapa', 'teste', 'anotacoes', 'pagina', 'utm_source', 'utm_campaign', 'utm_content'];
      const linhas = L.map(e => { const p = e.perfil;
        return [quandoAno(e.ts), e.lead.nome, e.lead.telefone, p.nome, ...ks.map(k => p[k]), doresDe(e).join(' | '), p.resultado, p.processo, p.maturidade, notaMaq(e), QUAD[quadDe(e)].n,
          e.excluido ? 'lixeira' : ETAPAS[e.status] || '', ehTeste(e) ? 'sim' : 'não', (e.notas || []).map(n => `[${quandoAno(n.em)} ${n.por}] ${n.texto}`).join(' | '),
          e.pagina, (e.utm || {}).source, (e.utm || {}).campaign, (e.utm || {}).content].map(cel).join(';'); });
      return salvaCSV(cab, linhas);
    }
    if(ehEngr()){
      const cab = ['data', 'nome', 'email', 'whatsapp', 'faturamento_mes', 'funcionarios', 'cargo', 'nota_maquina', 'resultado', 'travadas', 'rangendo',
        ...ENG_ORD.map(g => 'nota_' + numEng(g) + '_' + g.nome.normalize('NFD').replace(/[^\w ]/g, '').trim().toLowerCase().replace(/\s+/g, '_')),
        'mais_trava', 'respostas', 'etapa', 'teste', 'rd_station', 'anotacoes', 'pagina', 'utm_source', 'utm_campaign', 'utm_content'];
      const linhas = L.map(e => { const p = e.perfil;
        return [quandoAno(e.ts), e.lead.nome, e.lead.email, e.lead.telefone, faixaDe(p.faturamento), funcTxt(p.funcionarios), cargoTxt(p.cargo), notaMaq(e), RES_TXT[resMaq(e)],
          +p.travadas || 0, +p.rangendo || 0, ...ENG_ORD.map(g => notaEng(e, g.id)), (piorDe(e) || {}).nome, p.respostas,
          e.excluido ? 'lixeira' : ETAPAS[e.status] || '', ehTeste(e) ? 'sim' : 'não', e.rd ? e.rd.status : '',
          (e.notas || []).map(n => `[${quandoAno(n.em)} ${n.por}] ${n.texto}`).join(' | '), e.pagina, (e.utm || {}).source, (e.utm || {}).campaign, (e.utm || {}).content].map(cel).join(';'); });
      return salvaCSV(cab, linhas);
    }
    if(ehCurto()){
      const cab = ['data', 'nome', 'email', 'whatsapp', 'faturamento_mes', 'funcionarios', 'regime', 'setor', 'estado', 'cnpjs', 'vende_para', 'revisao_regime', 'dono_sumir_15_dias',
        'lucro_de_100', 'folha', 'identificado', 'economia_ano', 'recuperavel', 'etapa', 'teste', 'rd_station', 'anotacoes', 'pagina', 'utm_source', 'utm_campaign', 'utm_content'];
      const linhas = L.map(e => { const p = e.perfil, r = k => respTxt(k, p[k]) || '';
        return [quandoAno(e.ts), e.lead.nome, e.lead.email, e.lead.telefone, faixaDe(p.faturamento), funcTxt(p.funcionarios), r('regime'), r('setor'), p.uf || p.estado,
          r('cnpjs'), r('cliente'), r('revisao'), r('dono'), r('margem'), r('folha'), Math.round(e.res.total), Math.round(e.res.economia), Math.round(e.res.recuperacao),
          e.excluido ? 'lixeira' : ETAPAS[e.status] || '', ehTeste(e) ? 'sim' : 'não', e.rd ? e.rd.status : '',
          (e.notas || []).map(n => `[${quandoAno(n.em)} ${n.por}] ${n.texto}`).join(' | '), e.pagina, (e.utm || {}).source, (e.utm || {}).campaign, (e.utm || {}).content].map(cel).join(';'); });
      return salvaCSV(cab, linhas);
    }
    const cab = ['data','nome','email','whatsapp','empresa','setor','estado','regime','faturamento_mes','funcionarios','identificado','recuperacao','beneficios','economia_ano','divida',
      'etapa','teste','anotacoes','utm_source','utm_campaign','utm_content'];
    const linhas = L.map(e => [quandoAno(e.ts), e.lead.nome, e.lead.email, e.lead.telefone, e.perfil.nome, SETORES[e.perfil.setor] || e.perfil.setor, e.perfil.estado,
      REGIMES[e.perfil.regime] || e.perfil.regime, e.perfil.faturamento, e.perfil.funcionarios, Math.round(e.res.total), Math.round(e.res.recuperacao), Math.round(e.res.beneficios),
      Math.round(e.res.economia), +e.perfil.divida ? 'sim' : 'não', e.excluido ? 'lixeira' : ETAPAS[e.status] || '', ehTeste(e) ? 'sim' : 'não',
      (e.notas || []).map(n => `[${quandoAno(n.em)} ${n.por}] ${n.texto}`).join(' | '),
      (e.utm || {}).source, (e.utm || {}).campaign, (e.utm || {}).content].map(cel).join(';'));
    salvaCSV(cab, linhas);
  }
  function salvaCSV(cab, linhas){
    const blob = new Blob(['﻿' + [cab.join(';'), ...linhas].join('\n')], {type: 'text/csv;charset=utf-8'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = proj().id + (temCidades() && cidade !== 'todas' ? '-' + cidade : '') + '-leads-' + hojeBR() + '.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- dados ----------
  async function carrega(){
    try {
      const pedido = projeto;
      const r = await fetch(API + '/envios?projeto=' + encodeURIComponent(pedido), {credentials: 'same-origin', cache: 'no-store'});
      if(r.status === 401){ entra(null); return; }
      const j = await r.json();
      if(j.papel !== papel){ entra(null); return; } // papel mudou (admin tirou o acesso): pede login de novo
      if(pedido !== projeto) return; // trocou de projeto enquanto carregava
      if(Array.isArray(j.projetos) && j.projetos.length) PROJS = j.projetos;
      projeto = j.projeto || projeto;
      mostraProjeto();
      TODOS = (j.envios || []).filter(e => e && e.res);
      $('#atualizado').textContent = new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
      desenha();
    } catch(e) { $('#atualizado').textContent = 'sem conexão'; }
  }
  let relogio;
  // u = {nome, papel} logado, ou null para mostrar o login. As abas de admin só aparecem para admin;
  // a API confere de novo (leitor não recebe nome, e-mail nem telefone).
  function entra(u){
    papel = u ? u.papel : null;
    $('#app').classList.toggle('esc', !u); $('#telaLogin').classList.toggle('esc', Boolean(u));
    $$('.so-admin').forEach(x => x.classList.toggle('esc', papel !== 'admin'));
    $('#quem').innerHTML = u ? `<b>${esc(u.nome)}</b> · ${papel === 'admin' ? 'admin' : 'leitor'}` : '';
    clearInterval(relogio);
    if(u){ mostraAba('painel'); TODOS = []; mostraProjeto(); carrega(); relogio = setInterval(carrega, 30000); if(papel === 'admin') rdSituacao(); }
    else { TODOS = []; $('#lUsuario').focus(); }
  }

  // ---------- menu de projetos (canto superior direito) ----------
  function mostraProjeto(){
    const p = proj();
    document.body.classList.toggle('f-curto', p.formato === 'curto');
    document.body.classList.toggle('f-engr', p.formato === 'engrenagens');
    document.body.classList.toggle('f-proc', p.formato === 'processos');
    document.body.classList.toggle('f-voo', p.formato === 'voo');
    document.body.classList.toggle('f-completo', !['curto', 'engrenagens', 'processos', 'voo'].includes(p.formato));
    $('#ordemValor').textContent = p.formato === 'engrenagens' ? 'Máquina mais travada' : p.formato === 'processos' ? 'Menor maturidade' : p.formato === 'voo' ? 'Menor prontidão' : 'Maior valor identificado';
    $('#projNome').textContent = p.nome;
    $$('.qualTxt').forEach(el => el.textContent = qualifTxt());
    $('#pill').textContent = p.nome + ' · ao vivo';
    document.title = 'Resultômetro | ' + p.nome;
    $('#projMenu').innerHTML = '<small class="t">Dashboards</small>' + PROJS.map(x =>
      `<button type="button" role="menuitem" data-proj="${esc(x.id)}" class="${x.id === p.id ? 'on' : ''}"><b>${esc(x.nome)}</b><em>${(x.n || 0).toLocaleString('pt-BR')}</em><small>${esc(x.dash || x.pagina)}</small></button>`).join('');
    $$('#projMenu [data-proj]').forEach(b => b.onclick = () => trocaProjeto(b.dataset.proj));
  }
  function trocaProjeto(id){
    fechaMenu();
    if(id === projeto) return;
    const p = PROJS.find(x => x.id === id);
    if(p && p.dash) location.assign(p.dash); // o login vale para os três endereços
  }
  const fechaMenu = () => { $('#projMenu').classList.add('esc'); $('#projBtn').setAttribute('aria-expanded', 'false'); };
  $('#projBtn').onclick = ev => { ev.stopPropagation(); const abrir = $('#projMenu').classList.contains('esc');
    $('#projMenu').classList.toggle('esc', !abrir); $('#projBtn').setAttribute('aria-expanded', String(abrir)); if(abrir) ($('#projMenu .on') || $('#projMenu button')).focus(); };
  document.addEventListener('click', ev => { if(!ev.target.closest('#proj')) fechaMenu(); });
  document.addEventListener('keydown', ev => { if(ev.key === 'Escape') fechaMenu(); });

  // ---------- integrações (admin): RD Station ----------
  let rdLigado = false, RD = null;
  const integ = (metodo, corpo) => fetch(API + '/integracoes', {method: metodo, credentials: 'same-origin', cache: 'no-store',
    headers: corpo ? {'Content-Type': 'application/json'} : {}, body: corpo ? JSON.stringify(corpo) : undefined})
    .then(async r => { const j = await r.json().catch(() => ({})); if(!r.ok) throw new Error(j.erro || 'Não deu certo.'); return j; });
  const msgRD = (html, tipo) => { const m = $('#rdMsg'); m.innerHTML = html; m.className = 'rd-status' + (tipo ? ' ' + tipo : ''); };
  async function rdSituacao(){
    try { const j = await integ('GET'); mostraRD(j.rd); } catch(e) { /* a aba mostra o erro quando abrir */ }
  }
  function mostraRD(rd){
    RD = rd; rdLigado = Boolean(rd.ligado);
    $('#btnRD').classList.toggle('on', rdLigado);
    const pend = Object.values(rd.pendentes || {}).reduce((a, b) => a + b, 0);
    $('#rdEstado').textContent = rdLigado ? 'Ligado' + (pend ? ` · ${pend} lead(s) ainda não enviado(s)` : ' · tudo enviado') : rd.temChave ? 'Desligado (chave guardada)' : 'Desligado · clique para ligar';
    $('#rdChave').textContent = rd.chave ? 'chave ' + rd.chave : '';
    $('#rdToken').placeholder = rd.temChave ? 'Chave guardada (' + rd.chave + '). Cole outra só se quiser trocar.' : 'Cole aqui a Chave de API do RD';
    $('#rdCampoFat').value = rd.campos.faturamento || '';
    $('#rdCampoFunc').value = rd.campos.funcionarios || '';
    $('#rdLigar').textContent = rdLigado ? 'Salvar' : 'Salvar e ligar';
    $('#rdDesligar').classList.toggle('esc', !rdLigado);
    $('#rdPend').classList.toggle('esc', !rd.temChave || !pend);
    $('#rdPend').textContent = `Enviar leads antigos (${pend})`;
    $('#rdProjetos').innerHTML = rd.lista.map(p => { const c = rd.projetos[p.id] || {};
      return `<div class="rd-proj"><label><input type="checkbox" data-rd-ativo="${esc(p.id)}"${c.ativo ? ' checked' : ''}><span>${esc(p.nome)}
          <span class="sub">${esc(p.pagina)} · <em>${rd.enviados[p.id] || 0} enviado(s)</em>${rd.pendentes[p.id] ? ` · <i>${rd.pendentes[p.id]} pendente(s)</i>` : ''}</span></span></label>
        <input class="rd-in" data-rd-id="${esc(p.id)}" value="${esc(c.identificador || '')}" aria-label="Identificador da conversão no RD" spellcheck="false">
        ${rd.temChave && rd.pendentes[p.id] ? `<button class="btn-l" type="button" data-rd-pend="${esc(p.id)}">Enviar ${rd.pendentes[p.id]}</button>` : '<span></span>'}</div>`; }).join('');
    $$('[data-rd-pend]').forEach(b => b.onclick = () => pendentes(b.dataset.rdPend, b));
    if(rd.ultimo && !$('#rdMsg').textContent){
      const q = quandoAno(rd.ultimo.em);
      if(rd.ultimo.ok && !rd.ultimo.msg) msgRD(`Último envio ao RD: ${q}, deu certo.`, 'ok');
      else msgRD(`Último envio ao RD (${q}): ${esc(rd.ultimo.msg || 'deu certo')}`, rd.ultimo.ok ? '' : 'erro');
    }
  }
  $('#btnRD').onclick = () => {
    const card = $('#rdCard'), abrir = card.classList.contains('esc');
    card.classList.toggle('esc', !abrir);
    if(abrir){ (RD && RD.temChave ? $('#rdLigar') : $('#rdToken')).focus(); card.scrollIntoView({behavior: 'smooth', block: 'start'}); }
  };
  function lerFormRD(){
    const projetos = {};
    $$('[data-rd-ativo]').forEach(c => { projetos[c.dataset.rdAtivo] = {ativo: c.checked}; });
    $$('[data-rd-id]').forEach(i => { (projetos[i.dataset.rdId] ||= {}).identificador = i.value.trim(); });
    return {token: $('#rdToken').value.trim(), campos: {faturamento: $('#rdCampoFat').value.trim(), funcionarios: $('#rdCampoFunc').value.trim()}, projetos};
  }
  $('#rdCard').addEventListener('submit', async ev => {
    ev.preventDefault();
    const b = $('#rdLigar'), eraLigado = rdLigado; b.disabled = true; msgRD('Conferindo a chave com o RD…');
    try {
      const j = await integ('POST', {acao: 'salvar', ligado: true, ...lerFormRD()});
      $('#rdToken').value = ''; msgRD(''); mostraRD(j.rd);
      const pend = Object.values(j.rd.pendentes).reduce((a, c) => a + c, 0);
      msgRD(`${eraLigado ? 'Salvo.' : 'RD Station ligado.'} Daqui para a frente cada diagnóstico com e-mail vai para o RD.${pend ? ` Há ${pend} lead(s) de antes: use "Enviar leads antigos" para mandar também.` : ''}`, 'ok');
      carrega();
    } catch(e) { msgRD(esc(e.message), 'erro'); }
    b.disabled = false;
  });
  $('#rdDesligar').onclick = async () => {
    if(!confirm('Desligar o envio ao RD Station? Os leads novos param de ir para o RD (a chave fica guardada).')) return;
    try { const j = await integ('POST', {acao: 'salvar', ligado: false}); msgRD(''); mostraRD(j.rd); msgRD('RD Station desligado.'); } catch(e) { msgRD(esc(e.message), 'erro'); }
  };
  $('#rdTeste').onclick = async () => {
    const b = $('#rdTeste'); b.disabled = true; msgRD('Enviando lead de teste…');
    try {
      const f = lerFormRD();
      if(f.token || f.campos.faturamento !== RD?.campos.faturamento || f.campos.funcionarios !== RD?.campos.funcionarios) mostraRD((await integ('POST', {acao: 'salvar', ...f})).rd);
      $('#rdToken').value = '';
      const j = await integ('POST', {acao: 'testar'});
      msgRD(j.aviso ? esc(j.aviso) : `Lead de teste enviado: procure por <b>${esc(j.email)}</b> no RD (conversão "teste-integracao-painel"). Pode apagar lá depois.`, j.aviso ? 'erro' : 'ok');
      rdSituacao();
    } catch(e) { msgRD(esc(e.message), 'erro'); }
    b.disabled = false;
  };
  async function pendentes(projetoId, botao){
    const b = botao || $('#rdPend'); b.disabled = true; const txt = b.textContent; b.textContent = 'Enviando…';
    msgRD('Enviando ao RD os leads que ainda não foram… (até 60 por vez)');
    try {
      const j = await integ('POST', {acao: 'pendentes', projeto: projetoId || undefined});
      msgRD('');
      mostraRD(j.rd);
      msgRD(`${j.enviados} lead(s) enviado(s) ao RD${j.erros ? `, ${j.erros} com erro (${esc(j.ultimoErro)})` : ''}${j.avisos ? `. Atenção: ${esc(j.ultimoErro)}` : ''}${j.restantes ? `. Faltam ${j.restantes}: clique de novo.` : '.'}`, j.erros || j.avisos ? 'erro' : 'ok');
      carrega();
    } catch(e) { msgRD(esc(e.message), 'erro'); b.textContent = txt; }
    b.disabled = false;
  }
  $('#rdPend').onclick = () => pendentes(null);
  $('#fLogin').addEventListener('submit', async ev => {
    ev.preventDefault(); $('#lErro').textContent = '';
    try {
      const r = await fetch(API + '/login', {method: 'POST', headers: {'Content-Type': 'application/json'}, credentials: 'same-origin',
        body: JSON.stringify({usuario: $('#lUsuario').value, senha: $('#lSenha').value})});
      const j = await r.json().catch(() => ({}));
      if(!j.ok){ $('#lErro').textContent = j.erro || 'Não deu certo.'; return; }
      $('#lSenha').value = ''; entra(j.usuario);
    } catch { $('#lErro').textContent = 'Sem conexão com o servidor.'; }
  });
  $('#sair').onclick = () => { fetch(API + '/login', {method: 'DELETE', credentials: 'same-origin'}).catch(() => {}); entra(null); };

  // ---------- interações ----------
  const ABAS = {painel: '#abaPainel', leads: '#abaLeads', metricas: '#abaMetricas', usuarios: '#abaUsuarios', integracoes: '#abaIntegracoes'};
  function mostraAba(nome){
    if(nome !== 'painel' && papel !== 'admin') nome = 'painel';
    $$('.aba').forEach(x => x.classList.toggle('on', x.dataset.aba === nome));
    Object.entries(ABAS).forEach(([k, sel]) => $(sel).classList.toggle('esc', k !== nome));
    if(nome === 'usuarios') usuarios();
    if(nome === 'integracoes') integ('GET').then(j => mostraRD(j.rd)).catch(e => msgRD(esc(e.message), 'erro'));
    if(nome === 'metricas' && TODOS.length) desenha(); // a grade dos gráficos precisa estar visível para medir a largura
    scrollTo(0, 0);
  }
  $$('.aba').forEach(b => b.onclick = () => mostraAba(b.dataset.aba));
  $$('.periodo button').forEach(b => b.onclick = () => { periodo = b.dataset.p; $$('.periodo button').forEach(x => x.classList.toggle('on', x.dataset.p === periodo)); desenha(); });
  $$('.semTeste').forEach(c => c.onchange = () => { semTeste = c.checked; $$('.semTeste').forEach(x => x.checked = semTeste); desenha(); });
  $('#busca').oninput = () => { limite = 100; tabela(); };
  $('#csv').onclick = () => baixaCSV();
  $('#ordem').onchange = () => { ordem = $('#ordem').value; tabela(); };
  $('#soQualif').onchange = () => { soQualif = $('#soQualif').checked; limite = 100; tabela(); };
  $('#soWhats').onchange = () => { soWhats = $('#soWhats').checked; limite = 100; tabela(); };
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => TODOS.length && desenha(), 150); });

  // abre direto se já tem sessão
  (async () => {
    try { const r = await fetch(API + '/login', {credentials: 'same-origin', cache: 'no-store'}); const j = await r.json().catch(() => ({})); entra(r.ok && j.usuario ? j.usuario : null); }
    catch { entra(null); }
  })();
})();
