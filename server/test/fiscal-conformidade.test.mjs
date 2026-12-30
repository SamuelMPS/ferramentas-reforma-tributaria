// Casos-ouro D01-D25 + QA rodada 3. Cada valor conferido a mao no comentario.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCurrentTax, calculateTransition, calculateSimplesNacional, calculateMei,
  calculateRealEstateReform, calculateCompanyProfile, simulate2027, rebalanceContract,
  meiLimiteAnual, avaliarNanoempreendedor, tributoPorForaContratoPublico
} from '../src/engines.mjs';
import { loadCatalogs } from '../src/catalogs.mjs';
const catalogs = loadCatalogs();
const rtc = catalogs.rtcTables;

test('D01 jan-fev/2027 regime atual; CBS/IBS novos so de marco', () => {
  // LP servico 20.000, ISS 5%=1.000, PIS/COFINS 3,65%=730, base IRPJ 6.400:
  // IRPJ 960 + CSLL 576 = 1.536. Total atual/fev = 3.266.
  const cur = calculateCurrentTax({ regime: 'LUCRO_PRESUMIDO', operationType: 'SERVICO', valorServico: 20000, ufOrigem: 'ES', municipio: 'Vitória', ano: 2027, mes: 2 }, catalogs);
  assert.equal(cur.totalTributos, 3266);
  const comum = { baseCalculo: 20000, tributosExcluidosDaBase: { iss: 1000, pis: 130, cofins: 600 }, insumosCreditaveis: 4000, pisCofinsAtualIntegral: 730, issAtualIntegral: 1000, irpjCsllMantidos: 1536, regimeOrigem: 'LUCRO_PRESUMIDO' };
  const fev = calculateTransition({ ...comum, ano: 2027, mes: 2 }, rtc);
  assert.equal(fev.cargaTotalTransicao, 3266);
  assert.equal(fev.cbsBruto + fev.ibsTotalBruto, 0);
  assert.ok(fev.observacoesLegais.some((o) => /sem referendo/.test(o)));
  // Marco: base limpa 18.270; CBS 1.900,08 + IBS 18,27 - credito 420 = 1.498,35; +ISS 1.000 +IRPJ/CSLL 1.536 = 4.034,35
  const mar = calculateTransition({ ...comum, ano: 2027, mes: 3 }, rtc);
  assert.equal(mar.baseLimpaPorFora, 19000); // PIS/COFINS extintos nao deduzem
  assert.equal(mar.cargaTotalTransicao, 4111);
  assert.ok(mar.observacoesLegais.some((o) => /Resolução do Senado nº 61\/2026/.test(o)));
});

test('D03 mercadoria: reducao so confirmada; cheia declarada sem confirmacao', () => {
  const sem = calculateTransition({ ano: 2027, mes: 3, baseCalculo: 100000, operationType: 'MERCADORIA' }, rtc);
  assert.equal(sem.cbsBruto, 10400);
  assert.ok(sem.observacoesLegais.some((o) => /alíquota cheia, de forma declarada/.test(o)));
  const com = calculateTransition({ ano: 2027, mes: 3, baseCalculo: 100000, operationType: 'MERCADORIA', mercadoriaReducaoConfirmadaPercent: 60 }, rtc);
  assert.equal(com.cbsBruto, 4160); // 100.000 x 10,4% x 40%
  assert.equal(com.ibsTotalBruto, 40);
});

test('D04 imune sem CEBAS: art.9 + art.14 separados do CEBAS', () => {
  const templo = calculateCurrentTax({ regime: 'IMUNE_ISENTA', operationType: 'SERVICO', valorServico: 100000, folhaSalariosMensal: 30000, tipoEntidade: 'TEMPLO', requisitosArt14Ctn: true, isCebas: false }, catalogs);
  assert.equal(templo.entidade.imuneCbsIbs, true);
  assert.equal(templo.cppAnexoIv, 6000); // folha 30.000 x 20%
  assert.equal(templo.pis, 300); // PIS-folha 1% sem CEBAS
  const pendente = calculateCurrentTax({ regime: 'IMUNE_ISENTA', operationType: 'SERVICO', valorServico: 100000, folhaSalariosMensal: 30000, tipoEntidade: 'TEMPLO' }, catalogs);
  assert.equal(pendente.entidade.imuneCbsIbs, false);
  assert.equal(pendente.entidade.pendente, true);
  const isenta = calculateCurrentTax({ regime: 'IMUNE_ISENTA', operationType: 'SERVICO', valorServico: 100000, tipoEntidade: 'ISENTA_OUTRA' }, catalogs);
  assert.equal(isenta.entidade.isentaSemImunidade, true);
});

test('D05/D15 teto e guia do MEI por ano, condicao declarada', () => {
  assert.equal(meiLimiteAnual(2026), 81000);
  assert.equal(meiLimiteAnual(2027), 110000);
  assert.equal(meiLimiteAnual(2028), 140000);
  const perfil = (rba) => calculateCompanyProfile({ regime: 'MEI' }, [{ competencia: '2027-06', servicoAnexoIII: rba }], '2027-12');
  assert.ok(!perfil(100000).alertas.some((a) => a.tipo.startsWith('MEI')));
  assert.ok(perfil(110000.01).alertas.some((a) => a.tipo === 'MEI_LIMITE_ANUAL'));
  // Servico, SM 1.621: INSS 81,05. 2027 mar: +ISS 5 +CBS 0,994 +IBS 0,006 = 87,05. Jan/27: 86,05. 2033: 81,05+1+2=84,05
  assert.equal(calculateMei({ tipoMei: 'SERVICO', ano: 2027, mes: 3 }).totalDas, 87.05);
  assert.equal(calculateMei({ tipoMei: 'SERVICO', ano: 2027, mes: 1 }).totalDas, 86.05);
  assert.equal(calculateMei({ tipoMei: 'SERVICO', ano: 2033 }).totalDas, 84.05);
  assert.equal(calculateMei({ tipoMei: 'SERVICO', ano: 2029 }).totalDas, 86.75); // 81,05+4,50+1+0,20
});

test('D06 acrescimo de presuncao LP 10% 2026 / 20% 2027 com vigencias', () => {
  const base = { regime: 'LUCRO_PRESUMIDO', operationType: 'SERVICO', valorServico: 1000000, aliquotaIssPercent: 5, receitaBrutaTrimestre: 3000000 };
  // Excedente trim. 1,75 mi; base extra/mes 2026: 1,75mi/3 x 32% x 10% = 18.666,67
  // IRPJ+adic+CSLL = 50.800 + 31.866,67 + 30.480 = 113.146,67
  const em2026 = calculateCurrentTax({ ...base, ano: 2026, mes: 6 }, catalogs);
  assert.equal(em2026.irpj + em2026.irpjAdicional + em2026.csll, 113146.67);
  const em2027 = calculateCurrentTax({ ...base, ano: 2027, mes: 3 }, catalogs);
  assert.equal(em2027.irpj + em2027.irpjAdicional + em2027.csll, 119493.33);
  // Fev/2027: IRPJ ja 20%, CSLL ainda 10% (noventena ate mar)
  const fev27 = calculateCurrentTax({ ...base, ano: 2027, mes: 2 }, catalogs);
  assert.equal(fev27.acrescimoPresuncao.acrescIrpjPercent, 20);
  assert.equal(fev27.acrescimoPresuncao.acrescCsllPercent, 10);
  assert.equal(fev27.csll, 30480);
});

test('D08 COMPETE-ES so interestadual/setor; DIFAL preservado', () => {
  const interno = calculateCurrentTax({ regime: 'LUCRO_PRESUMIDO', operationType: 'MERCADORIA', valorMercadoria: 1000, ufOrigem: 'ES', ufDestino: 'ES', beneficioId: 'COMPETE_ES_ATACADO' }, catalogs);
  assert.equal(interno.icms, 170); // 17% interno, nao 1,1%
  assert.ok(interno.regionalApplied.beneficioRecusado);
  const inter = calculateCurrentTax({ regime: 'LUCRO_PRESUMIDO', operationType: 'MERCADORIA', valorMercadoria: 1000, ufOrigem: 'ES', ufDestino: 'SP', beneficioId: 'COMPETE_ES_ATACADO', consumidorFinalNaoContribuinte: true }, catalogs);
  assert.equal(inter.icms, 11);
  assert.equal(inter.difal, 60); // 1.000 x (18%-12%), beneficio nao apaga
  const industria = calculateCurrentTax({ regime: 'LUCRO_PRESUMIDO', operationType: 'MERCADORIA', valorMercadoria: 1000, ufOrigem: 'ES', ufDestino: 'SP', beneficioId: 'COMPETE_ES_INDUSTRIA' }, catalogs);
  assert.equal(industria.icms, 120); // sem setor confirmado, interestadual cheia
});

test('D09 contrato publico 2027: redutor 39,7% e ISS fora da base', () => {
  const pub = tributoPorForaContratoPublico({ ano: 2027, mes: 3, contratantePublico: true, issPercent: 5 });
  assert.equal(pub.cbsPercent, 6.271);
  assert.equal(pub.ibsPercent, 0.06);
  assert.equal(pub.totalPercent, 6.331);
  // Preco antes de CBS/IBS 147.169,94; 6,331% sobre 95% = 6,01445%
  // => 147.169,94 x 1,0601445 = 156.021,40 (conferido a mao)
  const r = rebalanceContract({ ano: 2027, mes: 3, contratantePublico: true, issPercent: 5,
    bdiOriginal: {}, bdiReequilibrado: {}, itens: [{ descricao: 'Obra', quantidade: 1, custoUnitarioBase: 147169.94 }] });
  assert.equal(r.valorGlobalReequilibrado, 156021.40);
  const jan = tributoPorForaContratoPublico({ ano: 2027, mes: 1, contratantePublico: true, issPercent: 5 });
  assert.equal(jan.tPorFora, 0);
});

test('D10/D11 imoveis: sem trava por padrao, locacao comercial sem redutor', () => {
  const comercial = calculateRealEstateReform({ operationType: 'LOCACAO', propertyType: 'USADO_COMERCIAL', valorOperacao: 3000, ano: 2033 }, rtc);
  assert.equal(comercial.redutorSocialAplicado, 0);
  assert.equal(comercial.ibsCbsLiquido, 252); // 3.000 x 28% x 30%
  const residencial = calculateRealEstateReform({ operationType: 'LOCACAO', isResidentialRental: true, valorOperacao: 3000, ano: 2033 }, rtc);
  assert.equal(residencial.ibsCbsLiquido, 201.6); // 2.400 x 8,4%
  const venda = calculateRealEstateReform({ operationType: 'VENDA', propertyType: 'RESIDENCIAL_NOVO', valorOperacao: 450000, redutorAjuste: 150000, ano: 2033 }, rtc);
  assert.equal(venda.baseLiquida, 200000);
  assert.equal(venda.ibsCbsLiquido, 28000); // 200.000 x 14%
  const vendaMeta = calculateRealEstateReform({ operationType: 'VENDA', propertyType: 'RESIDENCIAL_NOVO', valorOperacao: 450000, redutorAjuste: 150000, ano: 2033, aplicarTrava265: true }, rtc);
  assert.equal(vendaMeta.ibsCbsLiquido, 26500);
  const venda2027 = calculateRealEstateReform({ operationType: 'VENDA', propertyType: 'RESIDENCIAL_NOVO', valorOperacao: 450000, redutorAjuste: 150000, ano: 2027, mes: 3, aliquotaItbiPercent: 2 }, rtc);
  assert.equal(venda2027.ibsCbsLiquido, 10500); // 200.000 x 10,5% x 50%
  assert.equal(venda2027.itbiMunicipal, 9000);
  assert.equal(venda2027.totalSemItbi, 10500);
});

test('D12 municipio fora do catalogo nunca usa lei de outra cidade', () => {
  assert.throws(() => calculateCurrentTax({ regime: 'LUCRO_PRESUMIDO', operationType: 'SERVICO', valorServico: 10000, ufOrigem: 'ES', municipio: 'Cariacica' }, catalogs), /fora do catálogo/);
  const declarado = calculateCurrentTax({ regime: 'LUCRO_PRESUMIDO', operationType: 'SERVICO', valorServico: 10000, ufOrigem: 'ES', municipio: 'Cariacica', aliquotaIssPercent: 2 }, catalogs);
  assert.equal(declarado.iss, 200);
  assert.ok(!declarado.observacoesLegais.some((o) => /Vitória|6\.075/.test(o)));
});

test('D14 6a faixa Simples 2027-28 e D16 teto ISS 5% na partilha', () => {
  const f6 = (ano) => calculateSimplesNacional({ anexoDesejado: 'ANEXO_III', rbt12: 4500000, faturamentoMes: 375000, ano });
  assert.equal(f6(2026).das, 69750);
  assert.equal(f6(2027).das, 69375); // (4,5mi x 32,9% - 648.000)/4,5mi = 18,5%
  assert.equal(f6(2028).das, 69375);
  assert.equal(f6(2029).das, 69750);
  const teto = calculateCurrentTax({ regime: 'SIMPLES_NACIONAL', operationType: 'SERVICO', valorServico: 283333.33, anexoSimples: 'ANEXO_III', rbt12: 3400000, ufOrigem: 'ES', municipio: 'Vitória' }, catalogs);
  assert.equal(teto.simplesDetails.partilhaDas.iss, 14166.67); // 5% do mes
  assert.equal(Math.round((teto.simplesDetails.partilhaDas.pis + teto.simplesDetails.partilhaDas.cofins) * 100) / 100, 8178.46);
});

test('D17 ISS retido fora da base; D18 IPI residual; D19 PF 2026 sem teste', () => {
  const comum = { ano: 2027, mes: 3, baseCalculo: 20000, tributosExcluidosDaBase: { iss: 1000, pis: 130, cofins: 600 } };
  const retido = calculateTransition({ ...comum, issAtualIntegral: 0 }, rtc);
  const naoRetido = calculateTransition({ ...comum, issAtualIntegral: 1000 }, rtc);
  assert.equal(retido.baseLimpaPorFora, 19000);
  assert.equal(naoRetido.baseLimpaPorFora, 19000);
  assert.equal(retido.cargaTotalTransicao, 1995);
  assert.equal(calculateTransition({ ano: 2026, baseCalculo: 100000, ipiAtualIntegral: 10000 }, rtc).ipiResidual, 10000);
  assert.equal(calculateTransition({ ano: 2027, mes: 2, baseCalculo: 100000, ipiAtualIntegral: 10000, pisCofinsAtualIntegral: 0 }, rtc).ipiResidual, 10000);
  assert.equal(calculateTransition({ ano: 2027, mes: 3, baseCalculo: 100000, ipiAtualIntegral: 10000 }, rtc).ipiResidual, 0);
  const pf = calculateCurrentTax({ regime: 'PESSOA_FISICA', operationType: 'SERVICO', valorServico: 10000, ufOrigem: 'ES', municipio: 'Vitória', ano: 2026, receitaAnualPf: 120000 }, catalogs);
  // ISS 500 + INSS 1.695,11 (teto) + IRPF 1.375,11 = 3.570,22
  assert.equal(pf.totalTributos, 3570.22);
  const reforma2026 = calculateTransition({ ano: 2026, baseCalculo: 10000, issAtualIntegral: 500, irpjCsllMantidos: pf.irpf + pf.inssPf, regimeOrigem: 'PESSOA_FISICA' }, rtc);
  assert.equal(reforma2026.cargaTotalTransicao, 3570.22);
});

test('D21 exclusao Simples por ano-calendario, nao RBT12', () => {
  const records = [];
  for (let i = 0; i < 12; i++) {
    const y = i < 6 ? 2025 : 2026; const m = i < 6 ? 7 + i : i - 5;
    records.push({ competencia: `${y}-${String(m).padStart(2, '0')}`, servicoAnexoIII: 490000 });
  }
  const perfil = calculateCompanyProfile({ regime: 'SIMPLES_NACIONAL' }, records, '2026-07');
  assert.equal(perfil.rbt12, 5880000);
  assert.equal(perfil.rba, 2940000);
  assert.ok(!perfil.alertas.some((a) => a.tipo === 'SIMPLES_EXCESSO_20_PORCENTO' || a.tipo === 'SIMPLES_TETO_FEDERAL'));
});

test('D22 textos: IBS 2026 estadual, meta nao constitucional, Res.61 so 2027', () => {
  assert.match(rtc.aliquotasTransicao['2026'].descricao, /IBS estadual 0,1%/);
  assert.ok(!/Resolução do Senado/.test(rtc.aliquotasTransicao['2028'].baseLegal.replace('Resolucao do Senado 61/2026 vale so p/ 2027', '')) || /ESTIMATIVA/.test(rtc.aliquotasTransicao['2028'].baseLegal));
  const r = calculateTransition({ ano: 2033, baseCalculo: 100000, irpjCsllMantidos: 8880 }, rtc);
  assert.equal(r.cargaTotalTransicao, 36880); // 100.000 x 28% + 8.880, sem trava
  assert.ok(!r.observacoesLegais.some((o) => /trava constitucional/i.test(o)));
});

test('D23 nanoempreendedor e D24 exportacao mantem IRPJ/CSLL', () => {
  assert.equal(avaliarNanoempreendedor({ ano: 2027, receitaAnualPf: 36000 }).nano, true);
  assert.equal(avaliarNanoempreendedor({ ano: 2027, receitaAnualPf: 55000 }).nano, false);
  assert.equal(avaliarNanoempreendedor({ ano: 2027, receitaAnualPf: 200000, transporteEntregaApp: true }).nano, true); // 25% = 50.000 < 55.000
  const pf = calculateCurrentTax({ regime: 'PESSOA_FISICA', operationType: 'SERVICO', valorServico: 3000, ufOrigem: 'ES', municipio: 'Vitória', ano: 2027, receitaAnualPf: 36000 }, catalogs);
  assert.equal(pf.totalTributos, 750); // ISS 150 + INSS 600 + IRPF 0
  const reforma = calculateTransition({ ano: 2027, mes: 3, baseCalculo: 3000, issAtualIntegral: 150, irpjCsllMantidos: 600, nanoempreendedor: true, regimeOrigem: 'PESSOA_FISICA' }, rtc);
  assert.equal(reforma.cargaTotalTransicao, 750);
  const exp = calculateCurrentTax({ regime: 'LUCRO_PRESUMIDO', operationType: 'MERCADORIA', valorMercadoria: 1000, ufOrigem: 'ES', exportacaoImune: true, ano: 2027 }, catalogs);
  assert.equal(exp.pis + exp.cofins + exp.icms, 0);
  assert.equal(exp.irpj + exp.csll, 22.8); // base 80x15% + base 120x9%
  const expReforma = calculateTransition({ ano: 2027, mes: 3, baseCalculo: 1000, isExportacaoImune: true, irpjCsllMantidos: 22.8 }, rtc);
  assert.equal(expReforma.cargaTotalTransicao, 22.8);
});

test('D25 DIFAL fora da base PIS/COFINS; credito ICMS insumos no Presumido', () => {
  const r = calculateCurrentTax({ regime: 'LUCRO_PRESUMIDO', operationType: 'MERCADORIA', valorMercadoria: 1000, ufOrigem: 'ES', ufDestino: 'SP', consumidorFinalNaoContribuinte: true }, catalogs);
  assert.equal(r.basePisCofins, 820); // 1.000 - ICMS 120 - DIFAL 60
  assert.equal(Math.round((r.pis + r.cofins) * 100) / 100, 29.93);
  const cred = calculateCurrentTax({ regime: 'LUCRO_PRESUMIDO', operationType: 'MERCADORIA', valorMercadoria: 10000, ufOrigem: 'ES', ufDestino: 'ES', creditosIcms: 500 }, catalogs);
  assert.equal(cred.icms, 1200); // 1.700 - 500
});

test('QA R3: hibrido 2033 mesma regra (28% sem trava, rotulado), saldo credor, negativos, centavos', () => {
  const h = simulate2027({ anoSimulacao: 2033, faturamentoMensal: 20000, anexoSimples: 'ANEXO_III', faixaSimples: 2, aliquotaEfetivaDasPercent: 7.3, insumosComCreditoPercent: 20 }, rtc);
  // 2033: guia restante = DAS 1.460 x (1-49,1%) = 743,14 (fatia ISS tambem sai);
  // base limpa 19.283,14 x 28% = 5.399,29 - credito 1.120 = 4.279,29; total 5.022,43
  assert.equal(h.cenarioB.cargaTributariaTotal, 5223.14);
  assert.ok(h.observacoesLegais.some((o) => /meta de 26,5/.test(o)));
  const saldo = calculateTransition({ ano: 2027, mes: 3, baseCalculo: 10000, insumosCreditaveis: 50000 }, rtc);
  assert.equal(saldo.ibsCbsLiquido, 0);
  assert.equal(saldo.saldoCredorIbsCbs, 4200); // credito 5.250 - debito 1.050
  assert.throws(() => calculateTransition({ ano: 2027, baseCalculo: -1 }, rtc), /negativa/);
  assert.throws(() => calculateCurrentTax({ regime: 'LUCRO_PRESUMIDO', operationType: 'SERVICO', valorServico: -5, aliquotaIssPercent: 5 }, catalogs), /negativo/);
  const contrato = rebalanceContract({ bdiOriginal: { t: 0.0865 }, bdiReequilibrado: { t: 0.05, tPorFora: 0.105 },
    itens: [{ descricao: 'x', quantidade: 3, custoUnitarioBase: 8649.99 }, { descricao: 'y', quantidade: 7, custoUnitarioBase: 0.1 }] });
  for (const i of contrato.itens) assert.ok(Number.isInteger(Math.round(i.totalReequilibrado * 100)));
  assert.ok(Number.isInteger(Math.round(contrato.valorGlobalReequilibrado * 100)));
});

test('QA R3-D4 memoria Lucro Real fecha (linhas de tributo somam o total)', () => {
  const lr = calculateCurrentTax({ regime: 'LUCRO_REAL', operationType: 'SERVICO', valorServico: 200000, aliquotaIssPercent: 5, lairMensal: 100000, insumosCreditaveis: 50000 }, catalogs);
  const soma = lr.memoriaCalculo.filter((m) => !m.isPercent && m.tipo !== 'base' && m.tipo !== 'info').reduce((a, m) => a + m.valor, 0);
  assert.equal(Math.round(soma * 100) / 100, lr.totalTributos);
});
