// Notas de limite de importação, serviços financeiros importados e seguros
// (Atos Conjuntos RFB/CGIBS nº 14, 19 e 23/2026): não há calculadora desses
// temas nesta ferramenta; só declaração, sem cálculo novo. Trava a presença
// das notas em cada caminho e confere que os números não mudaram.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aliquotaAgregada2027, redutorComprasPublicas2027 } from '../src/aliquotas-2027.mjs';
import { loadBases } from '../src/bases.mjs';

const bases = loadBases();

test('serviços financeiros: alíquota agregada do Ato 29, margem do Ato 14 e base de seguros do Ato 23 declaradas como não apuradas', () => {
  const r = aliquotaAgregada2027('servicosFinanceiros');
  assert.equal(r.totalPercent, 10.85); // 10,746 + 0,052 + 0,052, sem número novo
  assert.match(r.premissa, /Margem presumida na importação de serviços financeiros por margem não é apurada aqui \(Ato Conjunto RFB\/CGIBS nº 14\/2026, efeitos desde 01\/01\/2027\)/);
  assert.match(r.premissa, /crédito\/títulos 15%, arrendamento mercantil financeiro 65%, securitização\/faturização 40%, seguros privados 42%, previdência\/seguro de vida com sobrevivência 21% e capitalização 37%/);
  assert.match(r.premissa, /Base de seguros de ramos elementares e de pessoas sem cobertura por sobrevivência não é apurada aqui/);
  assert.match(r.premissa, /receitas financeiras de ativos garantidores de provisões técnicas entram na base na proporção dos períodos como garantidor sobre o total de períodos de detenção, desde 01\/01\/2027, informadas em evento específico da DeRE \(Ato Conjunto RFB\/CGIBS nº 23\/2026\)/);

  const comIss = aliquotaAgregada2027('servicosFinanceirosComIss');
  assert.equal(comIss.totalPercent, 8.85); // 8,766 + 0,042 + 0,042
  assert.match(comIss.premissa, /nº 14\/2026/);
  assert.match(comIss.premissa, /nº 23\/2026/);
  // Regime sem relação com o tema não carrega as notas.
  assert.doesNotMatch(aliquotaAgregada2027('fgts').premissa, /nº 14\/2026|nº 23\/2026/);
});

test('redutor de compras públicas com importação declarada: base do Ato 19 declarada como não composta', () => {
  const r = redutorComprasPublicas2027({ contratanteTipo: 'fundacao', importacao: true });
  assert.equal(r.totalFinalPercent, 6.331); // 6,271 + 0,030 + 0,030, sem número novo
  assert.match(r.premissa, /Base de CBS\/IBS na importação de bens materiais não é composta aqui/);
  assert.match(r.premissa, /taxas de avaliação da conformidade e de serviços metrológicos \(Lei nº 9\.933\/1999, arts\. 3º-A e 11\), a TFPC do Exército \(Lei nº 10\.834\/2003\), a TCIF e a TS \(Lei nº 13\.451\/2017\)/);
  assert.match(r.premissa, /Decreto-Lei nº 1\.899\/1981, art\. 1º\), com rateio sem individualização por item e informação em DUIMP\/DIR \(Ato Conjunto RFB\/CGIBS nº 19\/2026\)\. Informe a base já composta\./);
  // Sem importação declarada, a nota não entra.
  assert.doesNotMatch(redutorComprasPublicas2027({ contratanteTipo: 'fundacao' }).premissa, /nº 19\/2026/);
});

test('consulta NCM de importação: entrada não decidível da base do Ato 19', () => {
  const r = bases.consultarNcm('96190000', { operacao: 'importacao' });
  const entrada = r.naoDecidivel.find((x) => x.id === 'base-importacao-ato-19-2026');
  assert.ok(entrada);
  assert.equal(entrada.fundamento, 'Ato Conjunto RFB/CGIBS nº 19/2026');
  assert.match(entrada.descricao, /não é composta nesta consulta/);
  assert.match(entrada.descricao, /TFPC do Exército/);
  assert.match(entrada.descricao, /DUIMP\/DIR\. Informe a base já composta\./);
  const interna = bases.consultarNcm('96190000');
  assert.equal(interna.naoDecidivel.some((x) => x.id === 'base-importacao-ato-19-2026'), false);
});

test('tela e README carregam a nota', () => {
  const tax = readFileSync(new URL('../../client/src/components/TaxPage.tsx', import.meta.url), 'utf8');
  assert.match(tax, /Isso é só o ICMS interestadual\. A base de CBS\/IBS na importação de bens/);
  assert.match(tax, /Ato Conjunto RFB\/CGIBS nº 19\/2026, informadas em DUIMP\/DIR\)\s+.*não é calculada aqui; informe a base já composta\./s);
  const inicio = readFileSync(new URL('../../client/src/components/InicioPage.tsx', import.meta.url), 'utf8');
  assert.match(inicio, /nº 19\/2026, informadas em DUIMP\/DIR\), a margem presumida de\s+serviço financeiro importado \(Ato nº 14\/2026\) e a base de seguros/);
  assert.match(inicio, /Ato nº 23\/2026, via DeRE\)\s+não são calculadas aqui; informe a base já apurada\./);
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
  for (const trecho of ['Conjuntos RFB/CGIBS nº 14, 19 e 23/2026',
    'crédito/títulos 15%, arrendamento mercantil financeiro 65%',
    'base já apurada.']) {
    assert.ok(readme.includes(trecho), trecho);
  }
});
