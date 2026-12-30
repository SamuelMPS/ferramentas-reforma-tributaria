// Notas de limite de imóveis/locação (Atos Conjuntos RFB/CGIBS nº 11, 13,
// 20, 21 e 25/2026; arts. 462/463 não aplicados na calculadora).
// Só declaração: nenhum número muda — os valores abaixo são os de antes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateRealEstateReform } from '../src/engines.mjs';
import { loadBases } from '../src/bases.mjs';
import { loadCatalogs } from '../src/catalogs.mjs';

const rtc = loadCatalogs().rtcTables;
const bases = loadBases();
const texto = (r) => (r.observacoesLegais || []).join('\n');

test('venda: notas dos Atos 11/13/20/21 e não aplicação dos arts. 462/463', () => {
  const r = calculateRealEstateReform(
    { operationType: 'VENDA', propertyType: 'RESIDENCIAL_NOVO', valorOperacao: 450000, redutorAjuste: 150000, ano: 2027, mes: 3, aliquotaItbiPercent: 2 }, rtc);
  assert.equal(r.baseLiquida, 200000);
  assert.equal(r.ibsCbsLiquido, 10500);
  const t = texto(r);
  assert.match(t, /não aplica o parcelamento do solo do art\. 462 nem a locação\/cessão\/arrendamento do art\. 463/);
  assert.match(t, /Redutor de ajuste só entra pelo valor informado/);
  assert.match(t, /sem valor de referência em 31\/12\/2026.*Ato Conjunto RFB\/CGIBS nº 11\/2026/);
  assert.match(t, /empreendimento\/CIB-Obra e a vedação de crédito das contrapartidas.*Ato nº 20\/2026/);
  assert.match(t, /recálculo do redutor estimado na conclusão da obra e anual pelo IPCA \(Ato nº 21\/2026\)/);
  assert.match(t, /R\$ 100 mil \/ R\$ 30 mil \/ R\$ 600.*IPCA \(Ato Conjunto RFB\/CGIBS nº 13\/2026\); nenhuma correção foi aplicada/);
});

test('locação: nota do Ato 25 com as três faixas e arts. 462/463 declarados', () => {
  const r = calculateRealEstateReform(
    { operationType: 'LOCACAO', isResidentialRental: true, valorOperacao: 3000, ano: 2033 }, rtc);
  assert.equal(r.redutorSocialAplicado, 600);
  assert.equal(r.ibsCbsLiquido, 201.6);
  const t = texto(r);
  assert.match(t, /não oneroso ou abaixo do mercado.*valor de referência do CIB \(Ato Conjunto RFB\/CGIBS nº 25\/2026: residencial 0,35%–0,80%; não residencial 0,45%–1,00%; rural 0,30%–0,65%\)/);
  assert.match(t, /art\. 462.*art\. 463/);
  assert.match(t, /Ato Conjunto RFB\/CGIBS nº 13\/2026/);
});

test('RET e PF não contribuinte também declaram arts. 462/463 e Ato 13', () => {
  const ret = calculateRealEstateReform(
    { operationType: 'VENDA', retOption: 'RET_4_GERAL', valorOperacao: 100000, ano: 2027, mes: 3, aliquotaItbiPercent: 2 }, rtc);
  assert.match(texto(ret), /art\. 462.*art\. 463/);
  assert.match(texto(ret), /nº 13\/2026/);
  const pf = calculateRealEstateReform(
    { operationType: 'LOCACAO', taxpayerProfile: 'PF_NAO_CONTRIBUINTE', valorOperacao: 3000, ano: 2027, mes: 3 }, rtc);
  assert.match(texto(pf), /art\. 462.*art\. 463/);
  assert.match(texto(pf), /nº 25\/2026/);
});

test('pessoa física: limite de R$ 240 mil original/IPCA Ato 13, Ato 25 e art. 463', () => {
  const r = bases.avaliarPessoaFisica(
    { tipo: 'locacao', imoveis: 4, receitaAnoAnterior: 300000, residencial: true, aluguelMensal: 3000, aliquotaPadraoPercent: 28 });
  assert.equal(r.contribuinte, true);
  assert.equal(r.estimativa.baseTributavelMensal, 720); // (3.000 − 600) × 30%
  const t = (r.notasLimite || []).join('\n');
  assert.match(t, /R\$ 240 mil, valor original da LC 214\/2025, sujeito à atualização pelo IPCA \(Ato Conjunto RFB\/CGIBS nº 13\/2026\); nenhuma correção foi aplicada/);
  assert.match(t, /redutor social de R\$ 600.*valor original/);
  assert.match(t, /Ato Conjunto RFB\/CGIBS nº 25\/2026: residencial 0,35%–0,80%; não residencial 0,45%–1,00%; rural 0,30%–0,65%/);
  assert.match(t, /locação do art\. 463 da LC 214\/2025 também não é aplicada/);
});

test('pessoa física venda: Atos 11/13/20/21 e art. 462 declarados', () => {
  const r = bases.avaliarPessoaFisica({ tipo: 'venda', imoveisVendidos: 4, imoveisConstruidosVendidos: 0 });
  const t = (r.notasLimite || []).join('\n');
  assert.match(t, /nº 11\/2026/);
  assert.match(t, /CIB-Obra.*Ato nº 20\/2026/);
  assert.match(t, /Ato nº 21\/2026/);
  assert.match(t, /R\$ 100 mil e R\$ 30 mil.*IPCA \(Ato nº 13\/2026\)/);
  assert.match(t, /parcelamento do solo do art\. 462.*não é aplicado/);
});

test('tela, resultado impresso, resumo salvo e README carregam a nota', () => {
  const tax = readFileSync(new URL('../../client/src/components/TaxPage.tsx', import.meta.url), 'utf8');
  // Nota no formulário, antes do cálculo.
  assert.match(tax, /não aplica o parcelamento do solo do art\. 462 nem a\s+locação\/cessão\/arrendamento do art\. 463/);
  // Resultado (área de impressão/PDF) lista as observações do servidor.
  assert.match(tax, /print-area[\s\S]*reResult\.observacoesLegais/);
  // Resumo salvo no histórico declara o limite.
  assert.match(tax, /sem arts\. 462\/463; limites dos Atos Conjuntos RFB\/CGIBS nº 11, 13, 20, 21 e 25\/2026/);
  const gancho = readFileSync(new URL('../../client/src/components/Gancho.tsx', import.meta.url), 'utf8');
  assert.match(gancho, /resultado\.notasLimite/);
  assert.match(gancho, /Ato Conjunto RFB\/CGIBS nº 13\/2026/);
  const inicio = readFileSync(new URL('../../client/src/components/InicioPage.tsx', import.meta.url), 'utf8');
  assert.match(inicio, /art\. 462 nem a locação\/cessão\/arrendamento do\s+art\. 463/);
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
  assert.match(readme, /\*\*não aplica\*\* o parcelamento do solo do art\. 462 nem a/);
  for (const ato of ['Ato nº 11', 'Ato nº 13', 'Ato nº 20', 'Ato nº 21', 'Ato nº 25']) {
    assert.ok(readme.includes(ato), ato);
  }
  assert.match(readme, /residencial 0,35%–0,80%; não residencial 0,45%–1,00%; rural\s+0,30%–0,65%/);
});
