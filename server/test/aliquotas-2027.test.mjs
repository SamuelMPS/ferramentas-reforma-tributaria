// Ato Conjunto RFB/CGIBS nº 29, de 29/12/2026 — exemplos calculados à mão
// sobre base de R$ 100.000,00, conferidos contra o motor (não o contrário).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALIQUOTAS_2027_ATO29, FONTE_ATO_CONJUNTO_29_2026, aliquotaAgregada2027,
  ajustarAliquotaDiferenciada2027, arredondarMilesimoPp, cbsAplicavel2027,
  combustiveis2027, ibs2027, redutorComprasPublicas2027 } from '../src/aliquotas-2027.mjs';
import { tributoPorForaContratoPublico, calculateRealEstateReform } from '../src/engines.mjs';
import { readFileSync } from 'node:fs';

test('fonte primária e limite do Ato nº 29/2026', () => {
  assert.match(FONTE_ATO_CONJUNTO_29_2026.url, /cgibs\.gov\.br.*ato-conjunto-rfb-cgibs-29/);
  assert.equal(FONTE_ATO_CONJUNTO_29_2026.efeitosFatosGeradores, '2027-01-01 a 2027-12-31');
  assert.match(FONTE_ATO_CONJUNTO_29_2026.limite, /Não altera calendário, Simples/);
  assert.equal(ALIQUOTAS_2027_ATO29.cbsReferenciaPercent, 10.5);
});

test('CBS padrão sem lei específica: 10,5 − 0,1 = 10,4% (R$ 10.400,00 em 100 mil)', () => {
  assert.equal(cbsAplicavel2027().cbsPercent, 10.4);
  assert.equal(100000 * cbsAplicavel2027().cbsPercent / 100, 10400);
});

test('CBS com lei específica declarada de 8%: 8 − 0,1 = 7,9% (R$ 7.900,00)', () => {
  assert.equal(cbsAplicavel2027({ leiEspecificaPercent: 8 }).cbsPercent, 7.9);
  assert.throws(() => cbsAplicavel2027({ leiEspecificaPercent: 0.05 }), /pelo menos 0,1%/);
});

test('IBS 2027: 0,05% + 0,05% = 0,1% (R$ 50 + R$ 50); distrital soma R$ 100', () => {
  const ibs = ibs2027();
  assert.equal(ibs.ibsEstadualPercent, 0.05);
  assert.equal(ibs.ibsMunicipalPercent, 0.05);
  assert.equal(ibs.ibsTotalPercent, 0.1);
  assert.equal(ibs2027({ distrital: true }).ibsDistritalPercent, 0.1);
  assert.equal(ibs2027({ distrital: true }).ibsTotalPercent, 0.1);
});

test('agregadas art. 5º: componentes somam o total, à mão em R$ 100 mil', () => {
  // financeiros 10.746+52+52=10.850; com ISS 8.766+42+42=8.850; FGTS 990+5+5=1.000
  // RET I 2.060+10+10=2.080; RET II 524+3+3=530; solo/locação 3.616+17+17=3.650
  const esperado = { servicosFinanceiros: 10850, servicosFinanceirosComIss: 8850, fgts: 1000,
    incorporacaoRet461I: 2080, incorporacaoRet461II: 530, parcelamentoSolo462: 3650,
    locacaoCessaoArrendamento463: 3650 };
  for (const [regime, valor] of Object.entries(esperado)) {
    const a = aliquotaAgregada2027(regime);
    assert.equal(a.somaComponentesPercent, a.totalPercent, regime);
    assert.equal(100000 * a.totalPercent / 100, valor, regime);
  }
  assert.throws(() => aliquotaAgregada2027('inexistente'), /não parametrizado/);
});

test('diferenciado: ajuste proporcional antes de outra redução (10,4 → 4,16 → 3,744%)', () => {
  // À mão: 10,4 × (1−0,60) = 4,16; depois 4,16 × (1−0,10) = 3,744% = R$ 3.744,00.
  const r = ajustarAliquotaDiferenciada2027({ aliquotaBasePercent: 10.4, reducaoDiferenciadaPercent: 60, outraReducaoPercent: 10 });
  assert.equal(r.aliquotaAposAjusteProporcionalPercent, 4.16);
  assert.equal(r.aliquotaFinalPercent, 3.744);
  assert.equal(100000 * r.aliquotaFinalPercent / 100, 3744);
});

test('combustíveis: sem redução do caput, IBS monofásico deduz da CBS', () => {
  // À mão em 100 mil: CBS 10,4% = 10.400; IBS 0,1% = 100 recolhido deduz:
  // CBS líquida 10.300; total 10.300 + 100 = 10.400.
  const r = combustiveis2027({ valorOperacaoMonofasica: 100000, ibsRecolhido: 100 });
  assert.equal(r.cbsBruta, 10400);
  assert.equal(r.ibs, 100);
  assert.equal(r.cbsLiquida, 10300);
  assert.equal(r.total, 10400);
});

test('redutor art. 6º/7º: CBS 6,271% + IBS 0,030% + 0,030% = 6,331%; importação idem; exceção sem redutor', () => {
  // À mão: CBS 10,4 × 0,603 = 6,2712 → 6,271; IBS 0,05 × 0,603 = 0,03015
  // → 0,030 por parcela (milésimo, art. 7º). Em R$ 100 mil: 6.271 + 30 + 30.
  const gov = redutorComprasPublicas2027({ contratanteTipo: 'autarquia' });
  assert.equal(gov.cbsFinalPercent, 6.271);
  assert.equal(gov.ibsEstadualFinalPercent, 0.03);
  assert.equal(gov.ibsMunicipalFinalPercent, 0.03);
  assert.equal(gov.ibsFinalPercent, 0.06);
  assert.equal(gov.totalFinalPercent, 6.331);
  assert.equal(100000 * gov.totalFinalPercent / 100, 6331);
  assert.equal(redutorComprasPublicas2027({ contratanteTipo: 'fundacao', importacao: true }).totalFinalPercent, 6.331);
  const exc = redutorComprasPublicas2027({ contratanteTipo: 'administracao_direta', excecaoArt442Par1: true });
  assert.equal(exc.cbsFinalPercent, 10.4);
  assert.equal(exc.ibsFinalPercent, 0.1);
  assert.equal(exc.totalFinalPercent, 10.5);
  assert.equal(redutorComprasPublicas2027({ contratanteTipo: 'empresa_publica' }).redutorPercent, 0);
  // Cumulativo com outra redução de 10% nas três parcelas, intermediário
  // já arredondado: CBS 6,271 × 0,9 = 5,6439 → 5,644; IBS 0,030 × 0,9 =
  // 0,027 por parcela; total 5,698% (R$ 5.698,00 em 100 mil).
  const cum = redutorComprasPublicas2027({ outraReducaoPercent: 10 });
  assert.equal(cum.cbsFinalPercent, 5.644);
  assert.equal(cum.ibsEstadualFinalPercent, 0.027);
  assert.equal(cum.totalFinalPercent, 5.698);
});

test('arredondamento ao milésimo de p.p. (art. 7º)', () => {
  assert.equal(arredondarMilesimoPp(10.7464), 10.746);
  assert.equal(arredondarMilesimoPp(0.0525), 0.053);
});

test('motor: contrato público 2027 confirma 6,331% (6,271 + 0,030 + 0,030) e cita o Ato', () => {
  // À mão: 6,331% sobre base sem ISS de 5% = 6,331% × 0,95 = 6,01445%.
  const pub = tributoPorForaContratoPublico({ ano: 2027, mes: 3, contratantePublico: true, issPercent: 5 });
  assert.equal(pub.cbsPercent, 6.271);
  assert.equal(pub.ibsEstadualPercent, 0.03);
  assert.equal(pub.ibsMunicipalPercent, 0.03);
  assert.equal(pub.ibsPercent, 0.06);
  assert.equal(pub.totalPercent, 6.331);
  assert.ok(Math.abs(pub.tPorFora - 0.0601445) < 1e-12);
  assert.match(pub.aviso, /Ato Conjunto RFB\/CGIBS nº 29\/2026/);
  const imp = tributoPorForaContratoPublico({ ano: 2027, mes: 3, contratantePublico: true, importacao: true });
  assert.equal(imp.cbsPercent, 6.271);
  assert.equal(imp.totalPercent, 6.331);
  const exc = tributoPorForaContratoPublico({ ano: 2027, mes: 3, contratantePublico: true, excecaoArt442Par1: true });
  assert.equal(exc.cbsPercent, 10.4);
  assert.equal(exc.ibsPercent, 0.1);
  assert.equal(exc.totalPercent, 10.5);
});

test('motor: RET 2027 usa agregada do art. 5º sem mudar o total (2,08% / 0,53%)', () => {
  const tabelas = JSON.parse(readFileSync(new URL('../data/tabelas_rtc.json', import.meta.url), 'utf8'));
  assert.equal(tabelas.aliquotas2027Ato29.agregadasArt5.incorporacaoRet461I.totalPercent, 2.08);
  assert.equal(tabelas.aliquotas2027Ato29.comprasPublicasArt6.totalPercent, 6.331);
  const r = calculateRealEstateReform({ operationType: 'VENDA', retOption: 'RET_4_GERAL', ano: 2027, mes: 3, valorOperacao: 100000 }, tabelas);
  assert.equal(r.ibsCbsBruto, 2080);
  assert.equal(r.retAliquotaAgregada2027.cbsPercent, 2.06);
  assert.match(r.observacoesLegais.join(' '), /Ato Conjunto RFB\/CGIBS nº 29\/2026, art\. 5º/);
});

