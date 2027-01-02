// Notas de limite de documento fiscal e recolhimento (Atos Conjuntos
// RFB/CGIBS nº 12, 15 e 27/2026; Atos Técnicos Conjuntos nº 15, 16 e
// 17/2026): sem emissão, leiaute, validador, split payment ou vencimento.
// Só declaração no resultado de 2027, sem cálculo novo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateRealEstateReform, calculateTransition, rebalanceContract,
  NOTA_LIMITE_DOCUMENTO_FISCAL_ATOS_12_15_27 } from '../src/engines.mjs';
import { loadCatalogs } from '../src/catalogs.mjs';

const rtc = loadCatalogs().rtcTables;
const obs = (r) => r.observacoesLegais.join('\n');
const confereNota = (texto) => {
  assert.match(texto, /não emite documento, não valida XML\/leiaute/);
  assert.match(texto, /NT SE\/CGNFS-e nº 008 v1\.03 da NFS-e \(Ato Técnico Conjunto nº 15\/2026\)/);
  assert.match(texto, /NT 2025\.002-RTC v1\.61 da NF-e modelo 55\/NFC-e modelo 65 \(Ato Técnico Conjunto nº 16\/2026\)/);
  assert.match(texto, /split payment \(Ato Técnico Conjunto nº 17\/2026: Guia Introdutório 1\.0\.0, Manual de Integração e Documento OpenAPI 1\.2\.0/);
  assert.match(texto, /18 documentos fiscais eletrônicos do Ato Conjunto RFB\/CGIBS nº 12\/2026 \(208 artigos, da NF-e modelo 55 à NF-e ABI modelo 77, com DeRE\)/);
  assert.match(texto, /obrigatoriedade de DF-e começa em 01\/03\/2027 nos fornecimentos de bens imateriais fora da lista da LC 116\/2003 e sem incidência de ICMS, na cobrança de taxas e receitas pelo condomínio edilício, nas locações de bens móveis e nas locações, cessões onerosas e arrendamentos de bens imóveis \(ressalvados os fornecimentos da alínea "d" do inciso III do art\. 1º do Ato nº 4\/2026 \(serviços também sujeitos ao ISS, da lista da LC 116\/2003, fora das alíneas "a" a "c", com data própria\)\) e para o Simples Nacional não optante pelo regime regular/);
  assert.match(texto, /recolhimento transitório de janeiro a outubro de 2027 do Ato Conjunto RFB\/CGIBS nº 15\/2026 .* não é calculado: resultado de janeiro\/fevereiro de 2027 é de carga\/regime, não de vencimento nem de documento/);
};

test('nota exportada confere com as normas', () => confereNota(NOTA_LIMITE_DOCUMENTO_FISCAL_ATOS_12_15_27));

test('transição 2027 (jan-fev e março) carrega a nota, sem número novo', () => {
  const fev = calculateTransition({ ano: 2027, mes: 2, baseCalculo: 100000 }, rtc);
  const mar = calculateTransition({ ano: 2027, mes: 3, baseCalculo: 100000 }, rtc);
  confereNota(obs(fev)); confereNota(obs(mar));
  assert.match(obs(fev), /Janeiro e fevereiro de 2027: mantido o regime/);
  // Fora de 2027 a nota documental não entra.
  assert.doesNotMatch(obs(calculateTransition({ ano: 2028, baseCalculo: 100000 }, rtc)), /Ato Conjunto RFB\/CGIBS nº 27\/2026/);
});

test('imóveis/locação 2027 e contrato público 2027 carregam a nota', () => {
  const loc = calculateRealEstateReform(
    { operationType: 'LOCACAO', valorOperacao: 10000, ano: 2027, mes: 3, opcaoLocacaoImovel2027: true }, rtc);
  assert.equal(loc.ibsCbsLiquido, 315); // divergência conhecida: art. 463 não aplicado nesta calculadora
  confereNota(obs(loc));
  const contrato = rebalanceContract({ ano: 2027, mes: 3, contratantePublico: true, issPercent: 5,
    bdiOriginal: {}, bdiReequilibrado: {}, itens: [{ descricao: 'Obra', quantidade: 1, custoUnitarioBase: 147169.94 }] });
  assert.equal(contrato.valorGlobalReequilibrado, 156021.4);
  confereNota(obs(contrato));
});

test('README declara os mesmos limites', () => {
  const readme = fs.readFileSync(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'README.md'), 'utf-8');
  for (const trecho of ['RFB/CGIBS nº 12, 15 e 27/2026 e dos Atos Técnicos Conjuntos nº 15,',
    'NT SE/CGNFS-e nº 008 v1.03', 'NT 2025.002-RTC v1.61',
    'NF-e ABI modelo 77', '01/03/2027', 'janeiro a outubro de 2027 do Ato nº 15/2026']) {
    assert.ok(readme.includes(trecho), trecho);
  }
});

test('tela inicial e CSV de contratos declaram a nota', () => {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const inicio = fs.readFileSync(path.join(raiz, 'client/src/components/InicioPage.tsx'), 'utf-8');
  for (const trecho of ['NT SE/CGNFS-e nº 008', 'v1.03 da NFS-e (Ato Técnico Conjunto nº 15/2026)',
    'NT 2025.002-RTC', 'v1.61 da NF-e/NFC-e (nº 16/2026)', 'NF-e ABI',
    'modelo 77', '01/03/2027 (Ato nº 27/2026)', 'janeiro a outubro de 2027 (Ato nº 15/2026)']) {
    assert.ok(inicio.includes(trecho), trecho);
  }
  const contrato = fs.readFileSync(path.join(raiz, 'client/src/components/ContractPage.tsx'), 'utf-8');
  assert.ok(contrato.includes("...(result.observacoesLegais || []).map((o: string) => ['Observação', o])"));
});
