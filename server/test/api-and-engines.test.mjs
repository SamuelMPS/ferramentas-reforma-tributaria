import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../src/server.mjs';
import {
  calculateMei,
  calculateSimplesNacional,
  calculateCurrentTax,
  calculateTransition,
  simulate2027,
  calculateRealEstateReform,
  calculateBdi,
  rebalanceContract,
  calculateCompanyProfile
} from '../src/engines.mjs';
import { loadCatalogs } from '../src/catalogs.mjs';


import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Base de serviços real não é distribuída (Anexo VIII, CC BY-ND 3.0):
// os testes usam fixture sintética mínima (5 pares), nunca o arquivo oficial.
const BASE_SERVICOS_FIXTURE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)), 'fixtures/base-servicos-fixture.json');

const catalogs = loadCatalogs({ baseServicosPath: BASE_SERVICOS_FIXTURE });

test('Catalogos originais carregados integralmente', () => {
  const s = catalogs.summary();
  assert.equal(s.lc116ItemsCount, 4); // fixture de teste (base real gerada localmente: 209 itens)
  assert.equal(s.nbsCorrelationsCount, 5); // fixture de teste (base real v1.02.00: 997 pares)
  assert.equal(s.ncmChaptersCount, 97);
  assert.equal(s.statesCount, 27);
  assert.equal(s.esMunicipalitiesCount, 30);
  assert.equal(s.cstsCount, 18); // IT 2025.002 v1.71
  assert.equal(s.cClassTribsCount, 170); // vigentes IT v1.71 (D13)

  // Busca real em todos os 3 catálogos do Consulta Fiscal
  const ncm = catalogs.searchNcm('animais');
  assert.ok(ncm.length > 0 && ncm[0].nomeCapitulo && ncm[0].capitulo);
  const lc = catalogs.searchLc116('sistemas');
  assert.ok(lc.length > 0 && lc[0].tituloAmigavel && lc[0].itemLc116);
  const nbs = catalogs.searchNbsLc116('contabilidade');
  assert.ok(nbs.length > 0 && nbs[0].descricaoNbs && nbs[0].nbs && Array.isArray(nbs[0].cClassTribList));
});

test('MEI e MEI Caminhoneiro calculam DAS correto', () => {
  const padrao = calculateMei({ salarioMinimo: 1621, tipoMei: 'COMERCIO_SERVICO' });
  assert.equal(padrao.inss, 81.05);
  assert.equal(padrao.icms, 1.0);
  assert.equal(padrao.iss, 5.0);
  assert.equal(padrao.totalDas, 87.05);

  const camin = calculateMei({ salarioMinimo: 1621, tipoMei: 'CAMINHONEIRO' });
  assert.equal(camin.inss, 194.52);
});

test('Simples Nacional aplica Fator R >= 28% corretamente', () => {
  const anexoIII = calculateSimplesNacional({
    anexoDesejado: 'ANEXO_V',
    rbt12: 240000,
    faturamentoMes: 20000,
    folhaSalarios12m: 72000, // 30%
    sujeitoFatorR: true
  });
  assert.equal(anexoIII.anexoEfetivo, 'ANEXO_III');
  assert.equal(anexoIII.faixa, 2);

  const anexoV = calculateSimplesNacional({
    anexoDesejado: 'ANEXO_III',
    rbt12: 240000,
    faturamentoMes: 20000,
    folhaSalarios12m: 24000, // 10%
    sujeitoFatorR: true
  });
  assert.equal(anexoV.anexoEfetivo, 'ANEXO_V');
});

test('Reforma 2026 dispensa Simples Nacional da aliquota-teste', () => {
  const res = calculateTransition(
    {
      ano: 2026,
      baseCalculo: 10000,
      regimeOrigem: 'SIMPLES_NACIONAL',
      dasResidualSimples: 600
    },
    catalogs.rtcTables
  );
  assert.equal(res.dispensa2026Aplicada, true);
  assert.equal(res.cbsBruto, 0);
  assert.equal(res.ibsTotalBruto, 0);
  assert.equal(res.cargaTotalTransicao, 600);
});

test('Simulador Simples Hibrido 2027 retorna comparativo valido', () => {
  const res = simulate2027(
    {
      faturamentoMensal: 50000,
      aliquotaEfetivaDasPercent: 11.2,
      percentualVendasB2B: 80,
      insumosComCreditoPercent: 30,
      aliquotaCreditoInsumosPercent: 10.5,
      descontoComercialSemCreditoPercent: 5,
      anexoSimples: 'ANEXO_III',
      faixaSimples: 2
    },
    catalogs.rtcTables
  );
  assert.equal(res.valido, true);
  assert.ok(res.cenarioA.cargaTributariaTotal > 0);
  assert.ok(res.cenarioB.cargaTributariaTotal > 0);
});

test('Reforma Imobiliaria aplica redutores sociais LC 214/2025', () => {
  const venda = calculateRealEstateReform(
    {
      operationType: 'VENDA',
      taxpayerProfile: 'PJ_CONTRIBUINTE',
      propertyType: 'RESIDENCIAL_NOVO',
      valorOperacao: 400000,
      aliquotaItbiPercent: 2,
      ano: 2033
    },
    catalogs.rtcTables
  );
  assert.equal(venda.redutorSocialAplicado, 100000);
  assert.equal(venda.baseLiquida, 300000);
  assert.equal(venda.itbiMunicipal, 8000);

  const loc = calculateRealEstateReform(
    {
      operationType: 'LOCACAO',
      taxpayerProfile: 'PJ_CONTRIBUINTE',
      isResidentialRental: true,
      valorOperacao: 3000,
      ano: 2033
    },
    catalogs.rtcTables
  );
  assert.equal(loc.redutorSocialAplicado, 600);
  assert.equal(loc.baseLiquida, 2400);
});

test('BDI TCU Acordao 2622/2013 rejeita T >= 1', () => {
  assert.throws(() => calculateBdi({ ac: 0.04, s: 0.01, r: 0.01, g: 0.01, df: 0.01, l: 0.08, t: 1.0 }));
  const reeq = rebalanceContract({
    bdiOriginal: { ac: 0.04, s: 0.01, r: 0.01, g: 0.01, df: 0.01, l: 0.08, t: 0.0865, tPorFora: 0 },
    bdiReequilibrado: { ac: 0.04, s: 0.01, r: 0.01, g: 0.01, df: 0.01, l: 0.08, t: 0.05, tPorFora: 0.105 },
    indiceReajuste: 'IPCA',
    variacaoIndicePercent: 4.5,
    itens: [{ descricao: 'Serviço técnico', unidade: 'MES', quantidade: 12, custoUnitarioBase: 10000 }]
  });
  assert.ok(reeq.valorGlobalOriginal > 120000);
  assert.ok(reeq.valorGlobalComIndice > reeq.valorGlobalReequilibrado);
});

test('Perfil fiscal detecta alerta de excesso MEI', () => {
  const res = calculateCompanyProfile(
    { regime: 'MEI', isMeiCaminhoneiro: false },
    [{ competencia: '2026-06', comercioNormal: '90000.00' }],
    '2026-12'
  );
  assert.equal(res.rba, 90000);
  assert.ok(res.alertas.some((a) => a.tipo === 'MEI_LIMITE_ANUAL'));
});

test('Regras regionais de Estado/Municipio impactam ICMS, FECP, DIFAL, beneficio e ISS', () => {
  // RJ interno = 20% + 2% FECP = 22%
  const rj = calculateCurrentTax(
    { regime: 'LUCRO_PRESUMIDO', operationType: 'MERCADORIA', valorMercadoria: 10000, ufOrigem: 'RJ', ufDestino: 'RJ' },
    catalogs
  );
  assert.equal(rj.icms, 2200);

  // ES -> SP com beneficio COMPETE_ES_ATACADO (1,10%)
  const esCompete = calculateCurrentTax(
    {
      regime: 'LUCRO_PRESUMIDO',
      operationType: 'MERCADORIA',
      valorMercadoria: 10000,
      ufOrigem: 'ES',
      ufDestino: 'SP',
      beneficioId: 'COMPETE_ES_ATACADO'
    },
    catalogs
  );
  assert.equal(esCompete.icms, 110);

  // ES -> SP consumidor final nao contribuinte: base unica, 10.000 × (18% − 12%) = 600
  const esDifal = calculateCurrentTax(
    {
      regime: 'LUCRO_PRESUMIDO',
      operationType: 'MERCADORIA',
      valorMercadoria: 10000,
      ufOrigem: 'ES',
      ufDestino: 'SP',
      consumidorFinalNaoContribuinte: true
    },
    catalogs
  );
  assert.equal(esDifal.icms, 1200);
  assert.equal(esDifal.difal, 600);

  // Vitoria/ES: TI (2%) vs Geral (5%)
  const vixTi = calculateCurrentTax(
    {
      regime: 'LUCRO_PRESUMIDO',
      operationType: 'SERVICO',
      valorServico: 10000,
      ufOrigem: 'ES',
      municipio: 'Vitória',
      issOptionId: 'VIX_TI'
    },
    catalogs
  );
  const vixGeral = calculateCurrentTax(
    {
      regime: 'LUCRO_PRESUMIDO',
      operationType: 'SERVICO',
      valorServico: 10000,
      ufOrigem: 'ES',
      municipio: 'Vitória',
      issOptionId: 'VIX_GERAL'
    },
    catalogs
  );
  assert.equal(vixTi.iss, 200);
  assert.equal(vixGeral.iss, 500);
});

// LC 87/1996, art. 13, X e §§ 3º e 7º (redacao da LC 190/2022); Convenio ICMS 236/2021, clausula segunda, § 1º.
// Preco com o ICMS do destino incluido: imposto do destino = preco × (aliquota interna − interestadual).
test('D07: DIFAL a consumidor final nao contribuinte usa base unica em qualquer estado', async () => {
  const venda = (extra) =>
    calculateCurrentTax(
      {
        regime: 'LUCRO_PRESUMIDO', operationType: 'MERCADORIA', valorMercadoria: 1000,
        ufOrigem: 'ES', consumidorFinalNaoContribuinte: true, ...extra
      },
      catalogs
    );
  // [destino, ICMS da origem, DIFAL], conferidos a mao
  const casos = [
    [{ ufDestino: 'SP' }, 120, 60], // 1.000 × (18% − 12%)
    [{ ufDestino: 'BA' }, 120, 85], // 1.000 × (20,5% − 12%)
    [{ ufDestino: 'RJ' }, 120, 100], // 1.000 × (20% + 2% de fundo de pobreza − 12%)
    [{ ufDestino: 'SP', isImportado: true }, 40, 140], // 1.000 × (18% − 4%)
    [{ ufOrigem: 'SP', ufDestino: 'ES' }, 70, 100] // 1.000 × (17% − 7%)
  ];
  for (const [extra, icms, difal] of casos) {
    const r = venda(extra);
    const caso = JSON.stringify(extra);
    assert.equal(r.icms, icms, `ICMS ${caso}`);
    assert.equal(r.difal, difal, `DIFAL ${caso}`);
    assert.ok(r.memoriaCalculo.some((m) => m.label.startsWith('DIFAL') && m.valor === difal), `memoria ${caso}`);
  }

  // Sem consumidor final nao contribuinte, ou dentro do estado, nao ha DIFAL do vendedor
  assert.equal(venda({ ufDestino: 'SP', consumidorFinalNaoContribuinte: false }).difal, 0);
  assert.equal(venda({ ufDestino: 'ES' }).difal, 0);
});

test('Golden tests: Tema 69/118, Lucro Real trava 30%, LP MISTA, Imoveis art. 259 e memoriaCalculo', () => {
  // Lucro Real + Tema 69 + creditos em R$ (CurrentTaxEngineTest.kt)
  const lr = calculateCurrentTax(
    {
      regime: 'LUCRO_REAL',
      operationType: 'MERCADORIA',
      valorMercadoria: 100000,
      ufOrigem: 'SP',
      ufDestino: 'SP',
      aliquotaIcmsPercent: 18,
      creditosPisCofins: 3000,
      creditosIcms: 10000,
      lairMensal: -5000
    },
    catalogs
  );
  assert.equal(lr.basePisCofins, 82000);
  assert.equal(lr.pis + lr.cofins, 4585);
  assert.equal(lr.icms, 8000);
  assert.equal(lr.irpj + lr.csll, 0);
  assert.equal(lr.totalTributos, 12585);
  assert.ok(lr.memoriaCalculo.length >= 4);

  // Lucro Real trava 30%
  const lrTrava = calculateCurrentTax(
    {
      regime: 'LUCRO_REAL',
      operationType: 'SERVICO',
      valorServico: 200000,
      lairMensal: 100000,
      prejuizoFiscalCompensavel: 50000,
      baseNegativaCsllCompensavel: 20000
    },
    catalogs
  );
  assert.equal(lrTrava.irpj, 10500);
  assert.equal(lrTrava.irpjAdicional, 5000);
  assert.equal(lrTrava.csll, 7200);

  // Lucro Presumido MISTA: 8%/12% mercadoria + 32% servico (nunca 32% em mercadoria!)
  const lpMista = calculateCurrentTax(
    {
      regime: 'LUCRO_PRESUMIDO',
      operationType: 'MISTA',
      valorMercadoria: 100000,
      valorServico: 50000,
      aliquotaIcmsPercent: 18,
      aliquotaIssPercent: 5
    },
    catalogs
  );
  // Base IRPJ = 100k*8% + 50k*32% = 8k + 16k = 24k -> IRPJ = 3.600, Adic = 400
  assert.equal(lpMista.irpj, 3600);
  assert.equal(lpMista.irpjAdicional, 400);

  // ISS retido + Tema 118
  const lpIssRet = calculateCurrentTax(
    {
      regime: 'LUCRO_PRESUMIDO',
      operationType: 'SERVICO',
      valorServico: 100000,
      aliquotaIssPercent: 5,
      issRetidoNaFonte: true,
      excluirIssBasePisCofins: true
    },
    catalogs
  );
  assert.equal(lpIssRet.iss, 0);
  assert.equal(lpIssRet.basePisCofins, 95000);
  assert.equal(lpIssRet.totalTributos, 12347.5);

  // Reforma Imobiliaria: USADO_COMERCIAL = R$ 0 de redutor social; LOTE_RESIDENCIAL = R$ 30k
  const usado = calculateRealEstateReform(
    { operationType: 'VENDA', taxpayerProfile: 'PJ_CONTRIBUINTE', propertyType: 'USADO_COMERCIAL', valorOperacao: 400000, ano: 2033 },
    catalogs.rtcTables
  );
  const lote = calculateRealEstateReform(
    { operationType: 'VENDA', taxpayerProfile: 'PJ_CONTRIBUINTE', propertyType: 'LOTE_RESIDENCIAL', valorOperacao: 200000, ano: 2033 },
    catalogs.rtcTables
  );
  assert.equal(usado.redutorSocialAplicado, 0);
  assert.equal(lote.redutorSocialAplicado, 30000);
  assert.ok(usado.memoriaCalculo.length >= 3);

  // Base limpa por fora (ReformTaxEngineTest.kt — cenario pre-trava 28%)
  const ref = calculateTransition(
    { ano: 2029, baseCalculo: 100000, baseCalculoIsPorDentro: true, tributosPorDentroNaBaseAtual: 21650, insumosCreditaveis: 10000, aplicarTrava265: false },
    catalogs.rtcTables
  );
  assert.equal(ref.baseLimpaPorFora, 78350);
  assert.equal(ref.creditoInsumos, 1216);
  assert.ok(ref.memoriaCalculo.length >= 5);

  // BDI TCU + memoriaCalculo
  const bdi = rebalanceContract({
    bdiOriginal: { ac: 0.04, s: 0.005, r: 0.01, g: 0.005, df: 0.012, l: 0.07, t: 0.0865, tPorFora: 0 },
    bdiReequilibrado: { ac: 0.04, s: 0.005, r: 0.01, g: 0.005, df: 0.012, l: 0.07, t: 0.02, tPorFora: 0.105 },
    itens: [{ descricao: 'Obra', unidade: 'UN', quantidade: 1, custoUnitarioBase: 100000 }]
  });
  assert.equal(bdi.bdiOriginalPercent, 25.65);
  assert.equal(bdi.bdiReequilibradoPercent, 29.42);
  assert.ok(bdi.memoriaCalculo.length >= 4);
});

test('Regressao QA D1-D6 e R2-D1..R2-D3', async () => {
  // D1: Simples Nacional MERCADORIA nunca usa Anexo III (forca Anexo I = 4% em R$ 15k -> R$ 600)
  const d1 = calculateCurrentTax(
    { regime: 'SIMPLES_NACIONAL', operationType: 'MERCADORIA', valorMercadoria: 15000, anexoSimples: 'ANEXO_III' },
    catalogs
  );
  assert.equal(d1.simplesDetails.anexoEfetivo, 'ANEXO_I');
  assert.equal(d1.dasSimples, 600);

  // D4: MEI separa ICMS (R$ 1) e ISS (R$ 5) conforme atividade
  const d4Serv = calculateCurrentTax({ regime: 'MEI', operationType: 'SERVICO', valorServico: 5000 }, catalogs);
  const d4Merc = calculateCurrentTax({ regime: 'MEI', operationType: 'MERCADORIA', valorMercadoria: 5000 }, catalogs);
  assert.equal(d4Serv.dasSimples, 86.05);
  assert.equal(d4Merc.dasSimples, 82.05);

  // D10: meta de 26,5% (LC 214/2025, art. 475) DESLIGADA por padrao: soma
  // estimada de 28% = 2.800; com a opcao explicita, 26,5% = 2.650.
  const d3 = calculateTransition({ ano: 2033, baseCalculo: 10000 }, catalogs.rtcTables);
  assert.equal(d3.cargaTotalTransicao, 2800);
  assert.equal(d3.trava265.aplicada, false);
  assert.equal(calculateTransition({ ano: 2033, baseCalculo: 10000, aplicarTrava265: true }, catalogs.rtcTables).cargaTotalTransicao, 2650);

  // D2 + D5 + R2-D3 via /api/calc/comparison
  const { server, db } = await createAppServer({ dbPath: ':memory:', baseServicosPath: BASE_SERVICOS_FIXTURE });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
    try {
    // D2: Presumido Servico R$ 10k/2027 mantem IRPJ+CSLL (R$ 768) na coluna Reforma -> sinal correto (+aumento)
    const d2 = await fetch(`${base}/api/calc/comparison`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        current: { regime: 'LUCRO_PRESUMIDO', operationType: 'SERVICO', valorServico: 10000, aliquotaIssPercent: 5 },
        reform: { ano: 2027, baseCalculo: 10000 }
      })
    }).then((r) => r.json());
    assert.equal(d2.current.totalTributos, 1633);
    assert.equal(d2.reform.irpjCsllMantidos, 768);
    assert.ok(d2.reform.cargaTotalTransicao > d2.current.totalTributos);
    assert.ok(d2.differenceAmount > 0);

    // D5: DIFAL residual incluido na Reforma em 2027
    const d5 = await fetch(`${base}/api/calc/comparison`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        current: {
          regime: 'LUCRO_PRESUMIDO',
          operationType: 'MERCADORIA',
          valorMercadoria: 10000,
          ufOrigem: 'ES',
          ufDestino: 'SP',
          consumidorFinalNaoContribuinte: true
        },
        reform: { ano: 2027, baseCalculo: 10000 }
      })
    }).then((r) => r.json());
    assert.ok(d5.current.difal > 0);
    assert.equal(d5.reform.difalResidual, d5.current.difal);

    // R2-D3: MEI na Reforma mantem DAS fixo (nao cobra CBS/IBS cheio)
    const r2d3 = await fetch(`${base}/api/calc/comparison`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        current: { regime: 'MEI', operationType: 'SERVICO', valorServico: 10000 },
        reform: { ano: 2027, baseCalculo: 10000 }
      })
    }).then((r) => r.json());
    assert.equal(r2d3.reform.cargaTotalTransicao, 87.05); // D15: + CBS/IBS fixos de 2027 (0,994+0,006)
    assert.equal(r2d3.reform.cbsBruto, 0.994);

    // Consulta Fiscal normaliza pontuacao (1.0101 vs 10101)
    const busca = await fetch(`${base}/api/catalogs/nbs?q=1.1502.10.00`, {}).then((r) => r.json());
    const buscaSem = await fetch(`${base}/api/catalogs/nbs?q=115021000`, {}).then((r) => r.json());
    assert.ok(busca.itens.length > 0 && busca.itens.length === buscaSem.itens.length);
  } finally {
    server.close();
    await db.close();
  }
});

test('sem premissa silenciosa: credito, RBT12, LAIR, B2B e ITBI nao sao presumidos', async () => {
  const { calculateCurrentTax, calculateTransition, simulate2027, calculateRealEstateReform } =
    await import('../src/engines.mjs');
  const rtc = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/tabelas_rtc.json', import.meta.url), 'utf8'));
  // Cenario do print: Simples servico 20000 em 2027, sem credito informado => credito zero
  const semCredito = calculateTransition({ ano: 2027, baseCalculo: 20000 }, rtc);
  const comCredito = calculateTransition({ ano: 2027, baseCalculo: 20000, insumosCreditaveis: 4000 }, rtc);
  assert.equal(semCredito.creditoInsumos ?? semCredito.creditosInsumos ?? 0, 0);
  assert.ok(comCredito.cargaTotalTransicao < semCredito.cargaTotalTransicao);
  // RBT12 ausente nao vira valor x 12
  const simples = calculateCurrentTax({ regime: 'SIMPLES_NACIONAL', operationType: 'SERVICO', valorServico: 20000, anexoSimples: 'ANEXO_III' });
  assert.equal(simples.simplesDetails.rbt12, 0);
  // LAIR ausente nao vira 15% do faturamento
  const real = calculateCurrentTax({ regime: 'LUCRO_REAL', operationType: 'SERVICO', valorServico: 100000 });
  assert.equal((real.irpj || 0) + (real.csll || 0), 0);
  // Hibrido sem B2B/insumos informados: zero presumido
  const h = simulate2027({ faturamentoMensal: 20000, aliquotaEfetivaDasPercent: 7.3 }, rtc);
  assert.equal(h.cenarioB.creditoInsumos ?? h.detalhes?.creditoInsumos ?? 0, 0);
  // ITBI sem aliquota informada: zero, nunca 2% presumido
  const imovel = calculateRealEstateReform({ operationType: 'VENDA', taxpayerProfile: 'PJ_CONTRIBUINTE', propertyType: 'USADO_COMERCIAL', valorOperacao: 450000, ano: 2027 }, rtc);
  assert.equal(imovel.itbiMunicipal, 0);
  assert.equal(imovel.creditosAplicados, 0);
});

test('base servico exato: contagens, manifesto e casos-ouro', () => {
  const s = catalogs.summary().servicos;
  assert.equal(s.disponivel, true);
  assert.equal(s.pares, 5); // fixture; base real v1.02.00 gerada localmente tem 997 pares
  assert.equal(s.itens, 4); // fixture; base real tem 209 itens
  assert.equal(s.nbs, 5); // fixture; base real tem 731 NBS
  assert.match(s.versaoBase, /Anexo VIII vfixture-teste/);
  const manifesto = catalogs.servicosBase.manifesto;
  assert.match(manifesto.atribuicao, /CC BY-ND/);
  assert.match(manifesto.natureza, /preliminar/);
  assert.match(manifesto.fonte, /Fixture sintética/);

  const contab = catalogs.getParServico('17.19', '1.1302.21.00');
  assert.equal(contab.cclasstribs.length, 1);
  assert.equal(contab.cclasstribs[0].codigo, '200052');
  assert.equal(contab.cclasstribs[0].reducao_ibs_pct, 30);
  assert.equal(contab.cclasstribs[0].reducao_cbs_pct, 30);
  assert.equal(contab.cclasstribs[0].fundamento, 'LC 214/2025, art. 127');
  assert.equal(contab.indops[0].cindop, '100301');

  const medicina = catalogs.getParServico('04.01', '1.2301.22.00');
  assert.equal(medicina.cclasstribs[0].codigo, '200029');
  assert.equal(medicina.cclasstribs[0].reducao_ibs_pct, 60);

  const software = catalogs.getParServico('01.01', '1.1502.10.00');
  assert.equal(software.cclasstribs[0].codigo, '000001');
  assert.equal(software.cclasstribs[0].cst, '000');
  assert.equal(software.cclasstribs[0].reducao_ibs_pct, 0);

  // Busca sem acento e código com/sem pontuação
  assert.ok(catalogs.searchTiposServico('contabilidade').some((t) => t.item === '17.19'));
  assert.ok(catalogs.searchEspecies('servicos de contabilidade').some((p) => p.nbs === '1.1302.21.00'));
  const comPonto = catalogs.searchEspecies('1.1302.21.00').map((p) => p.nbs);
  const semPonto = catalogs.searchEspecies('113022100').map((p) => p.nbs);
  assert.deepEqual(comPonto, semPonto);
  assert.ok(catalogs.searchEspecies('', '17.19').every((p) => p.item === '17.19'));
  assert.ok(catalogs.searchTiposServico('1719').some((t) => t.item === '17.19'));

  // Dicas de catálogo sem clichê
  const dicasNcm = (catalogs.ncmCapitulos.capitulos || []).map((i) => i.notaTecnica).filter(Boolean);
  assert.ok(dicasNcm.every((d) => !d.includes('Requer confirmação da NCM completa')));
  assert.ok(dicasNcm.every((d) => !/Atenção|Cuidado|!/.test(d)));
});

test('especie reduz Reforma e hibrido; sem confirmacao nao reduz; injecao ignorada', async () => {
  const { server, db } = await createAppServer({ dbPath: ':memory:', baseServicosPath: BASE_SERVICOS_FIXTURE });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
    const post = async (path, body) => {
    const res = await fetch(`${base}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() };
  };
  const current = { regime: 'LUCRO_PRESUMIDO', operationType: 'SERVICO', valorServico: 10000, aliquotaIssPercent: 5 };
  const servico = { itemLc116: '17.19', nbs: '1.1302.21.00', confirmado: true };
  try {
    const semEspecie = await post('/api/calc/comparison', { current, reform: { ano: 2027, baseCalculo: 10000 } });
    assert.equal(semEspecie.status, 200);
    assert.equal(semEspecie.data.servicoAplicado, null);

    const comEspecie = await post('/api/calc/comparison', { current, reform: { ano: 2027, baseCalculo: 10000 }, servico });
    assert.equal(comEspecie.status, 200);
    assert.equal(comEspecie.data.servicoAplicado.cClassTrib, '200052');
    assert.equal(comEspecie.data.servicoAplicado.reducaoAplicada, true);
    assert.ok(comEspecie.data.reform.cbsBruto < semEspecie.data.reform.cbsBruto);
    assert.equal(comEspecie.data.reform.reducaoCbsAplicadaPercent, 30);
    assert.ok(comEspecie.data.reform.observacoesLegais.some((o) => o.includes('art. 127')));

    const semConfirmar = await post('/api/calc/comparison', {
      current, reform: { ano: 2027, baseCalculo: 10000 }, servico: { ...servico, confirmado: false }
    });
    assert.equal(semConfirmar.data.servicoAplicado.reducaoAplicada, false);
    assert.match(semConfirmar.data.servicoAplicado.motivoReducaoNaoAplicada, /condição não confirmada/);
    assert.equal(semConfirmar.data.reform.cbsBruto, semEspecie.data.reform.cbsBruto);

    // Cliente tentando injetar redução/seletivo/imunidade: ignorado
    const injetado = await post('/api/calc/comparison', {
      current,
      reform: { ano: 2027, baseCalculo: 10000, reducaoPercent: 90, reducaoCbsPercent: 90, aliquotaSeletivoPercent: 50, isExportacaoImune: true }
    });
    assert.equal(injetado.data.reform.cargaTotalTransicao, semEspecie.data.reform.cargaTotalTransicao);
    assert.equal(injetado.data.reform.impostoSeletivo, 0);
    assert.equal(injetado.data.reform.isExportacaoImune, false);

    // Inválido / incompatível / alternativas sem escolha: 400 claro
    assert.equal((await post('/api/calc/comparison', { current, reform: { ano: 2027 }, servico: { itemLc116: '17.19', nbs: '9.9999.99.99' } })).status, 400);
    assert.equal((await post('/api/calc/comparison', { current, reform: { ano: 2027 }, servico: { itemLc116: '17.19', nbs: '1.1302.21.00', cClassTrib: '200029' } })).status, 400);
    const alternativas = await post('/api/calc/comparison', {
      current, reform: { ano: 2027 }, servico: { itemLc116: '01.01', nbs: '1.1502.90.00', confirmado: true }
    });
    assert.equal(alternativas.status, 400);
    assert.match(alternativas.data.error, /escolha/);

    // Quarentena: cClassTrib não aceito na NFS-e não reduz
    const quarentena = await post('/api/calc/comparison', {
      current, reform: { ano: 2027, baseCalculo: 10000 },
      servico: { itemLc116: '25.03', nbs: '1.2603.00.00', cClassTrib: '011001', confirmado: true }
    });
    assert.equal(quarentena.status, 200);
    assert.equal(quarentena.data.servicoAplicado.quarentena, true);
    assert.equal(quarentena.data.servicoAplicado.reducaoAplicada, false);
    assert.equal(quarentena.data.reform.cbsBruto, semEspecie.data.reform.cbsBruto);

    // Híbrido com espécie reduz débito CBS/IBS; injeção no híbrido ignorada
    const hibridoBase = { faturamentoMensal: 10000, aliquotaEfetivaDasPercent: 6, anexoSimples: 'ANEXO_III', faixaSimples: 1 };
    const hSem = await post('/api/calc/simples-2027', hibridoBase);
    const hCom = await post('/api/calc/simples-2027', { ...hibridoBase, servico });
    assert.ok(hCom.data.cenarioB.cbsDebito < hSem.data.cenarioB.cbsDebito);
    assert.equal(hCom.data.servicoAplicado.reducaoAplicada, true);
    const hInjetado = await post('/api/calc/simples-2027', { ...hibridoBase, reducaoPercent: 90 });
    assert.equal(hInjetado.data.cenarioB.cbsDebito, hSem.data.cenarioB.cbsDebito);

    // Busca de catálogo local, sem conta
    const tipos = await fetch(`${base}/api/catalogs/servicos/tipos?q=contabilidade`, {}).then((r) => r.json());
    assert.ok(tipos.itens.some((t) => t.item === '17.19'));
    const especies = await fetch(`${base}/api/catalogs/servicos?q=contabilidade&item=17.19`, {}).then((r) => r.json());
    assert.ok(especies.itens.length > 0 && especies.itens.every((p) => p.item === '17.19'));
  } finally {
    server.close();
    await db.close();
  }
});

test('D02: Simples fica na guia unica por padrao; hibrido so como opcao (LC 214/2025, art. 41, §§ 2º e 3º)', async () => {
  const { server, db } = await createAppServer({ dbPath: ':memory:', baseServicosPath: BASE_SERVICOS_FIXTURE });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
    const post = (path, body) =>
    fetch(`${base}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }).then((r) => r.json());
  // Fator R de 30%: Anexo III. (240.000 × 11,2% − 9.360) ÷ 240.000 = 7,30%; 20.000 × 7,30% = 1.460,00
  const current = {
    regime: 'SIMPLES_NACIONAL', operationType: 'SERVICO', valorServico: 20000, anexoSimples: 'ANEXO_III',
    rbt12: 240000, folhaSalarios12m: 72000, sujeitoFatorR: true, ufOrigem: 'ES', municipio: 'Vitória'
  };
  try {
    for (const ano of [2026, 2027, 2028, 2029, 2032, 2033]) {
      const r = await post('/api/calc/comparison', { current, reform: { ano, baseCalculo: 20000, insumosCreditaveis: 4000 } });
      assert.equal(r.current.totalTributos, 1460, `hoje ${ano}`);
      assert.equal(r.reform.cargaTotalTransicao, 1460, `reforma ${ano}`);
      assert.equal(r.reform.cbsBruto + r.reform.ibsTotalBruto + r.reform.creditoInsumos, 0, `sem CBS/IBS por fora ${ano}`);
      assert.equal(r.differenceAmount, 0, `diferenca ${ano}`);
    }

    // Desconto da especie (30%) vale para CBS/IBS do regime regular, nao para a guia unica
    const servico = { itemLc116: '17.19', nbs: '1.1302.21.00', confirmado: true };
    const comEspecie = await post('/api/calc/comparison', { current, reform: { ano: 2027, baseCalculo: 20000 }, servico });
    assert.equal(comEspecie.reform.cargaTotalTransicao, 1460);
    assert.equal(comEspecie.servicoAplicado.reducaoAplicada, false);
    assert.match(comEspecie.servicoAplicado.motivoReducaoNaoAplicada, /guia única/);

    // Painel do hibrido. A = mesma guia unica do resultado principal; perda comercial (20.000 × 75% × 4% = 600) nao e tributo.
    // B: PIS+COFINS da guia = 1.460 × 17,1% = 249,66; guia restante = 1.210,34.
    // Base (correção 0901ea5: PIS/COFINS extintos não deduzem; só o ISS sai
    // da base, LC 214/2025 art. 12, § 2º, V) = 20.000 − 1.460 × 32% (ISS)
    // = 19.532,80. CBS 10,4% = 2.031,41; IBS 0,05%+0,05% = 9,77+9,77 = 19,54;
    // credito 4.000 × 10,5% = 420,00. Total = 1.210,34+2.031,41+19,54−420
    // = 2.841,29. (Golden anterior, 2.815,07, deduzia PIS/COFINS da base e
    // já falhava no HEAD 04388e5 antes do Ato Conjunto nº 29/2026.)
    const h = await post('/api/calc/simples-2027', {
      anoSimulacao: 2027, faturamentoMensal: 20000, anexoSimples: 'ANEXO_III', faixaSimples: 2,
      aliquotaEfetivaDasPercent: 7.3, percentualVendasB2B: 75, descontoComercialSemCreditoPercent: 4,
      insumosComCreditoPercent: 20
    });
    assert.equal(h.cenarioA.cargaTributariaTotal, 1460);
    assert.equal(h.cenarioA.perdaComercialB2B, 600);
    assert.equal(h.cenarioB.cargaTributariaTotal, 2841.29);
    assert.equal(h.diferencaMensalBmenosA, 1381.29);
    assert.equal(h.melhorOpcao, 'A_POR_DENTRO');
  } finally {
    server.close();
    await db.close();
  }
});

test('D02: acima do sublimite, CBS fica na guia e so o IBS sai (Res. CGSN 140/2018, arts. 9º e 12, redacao da Res. 190/2026)', async () => {
  const { server, db } = await createAppServer({ dbPath: ':memory:', baseServicosPath: BASE_SERVICOS_FIXTURE });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
    const post = (path, body) =>
    fetch(`${base}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }).then((r) => r.json());
  // Hoje: guia (4.500.000 × 33% − 648.000) ÷ 4.500.000 = 18,6% × 375.000 = 69.750; ISS fora 5% = 18.750. Total 88.500
  const current = {
    regime: 'SIMPLES_NACIONAL', operationType: 'SERVICO', valorServico: 375000, anexoSimples: 'ANEXO_III',
    rbt12: 4500000, ufOrigem: 'ES', municipio: 'Vitória'
  };
  try {
    const em2026 = await post('/api/calc/comparison', { current, reform: { ano: 2026, baseCalculo: 375000 } });
    assert.equal(em2026.current.totalTributos, 88500);
    assert.equal(em2026.reform.cargaTotalTransicao, 88500);

    // 2027 e 2028: sem valor total aqui, porque a 6ª faixa muda para 32,9% nesses anos (item D14, ainda aberto)
    const em2027 = await post('/api/calc/comparison', { current, reform: { ano: 2027, baseCalculo: 375000, insumosCreditaveis: 100000 } });
    assert.equal(em2027.reform.cbsBruto, 0);
    assert.ok(em2027.reform.ibsTotalBruto > 0);
    assert.equal(em2027.reform.issResidual, 18750);
    assert.ok(em2027.reform.observacoesLegais.some((o) => /crédito/.test(o)));

    // 2029: a 6ª faixa volta a 33%. ISS 18.750 × 90% = 16.875
    // Base do IBS (correção 0901ea5: CBS na guia não deduz; só o ISS
    // remanescente sai da base) = 375.000 − 16.875 = 358.125,00.
    // IBS estimado 1,26% + 0,50% = 4.512,38 + 1.790,63 = 6.303,01.
    // Total 69.750 + 16.875 + 6.303,01 = 92.928,01. (Golden anterior,
    // 92.655,61, já falhava no HEAD 04388e5 antes do Ato nº 29/2026.)
    const em2029 = await post('/api/calc/comparison', { current, reform: { ano: 2029, baseCalculo: 375000, insumosCreditaveis: 100000 } });
    assert.equal(em2029.reform.cbsBruto, 0);
    assert.equal(em2029.reform.ibsTotalBruto, 6303.01);
    assert.equal(em2029.reform.cargaTotalTransicao, 92928.01);

    // O painel do hibrido usa a mesma conta do resultado principal
    const h = await post('/api/calc/simples-2027', {
      anoSimulacao: 2029, faturamentoMensal: 375000, anexoSimples: 'ANEXO_III', faixaSimples: 6,
      aliquotaEfetivaDasPercent: 18.6, dasMensal: 69750, issForaDas: 18750, acimaSublimite: true
    });
    assert.equal(h.cenarioA.cargaTributariaTotal, 92928.01);
  } finally {
    server.close();
    await db.close();
  }
});
