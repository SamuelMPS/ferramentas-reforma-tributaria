// Crédito presumido 2027 — exemplos calculados à mão, conferidos contra
// o módulo (não o contrário). Fórmula: CP = (VO × C) / (1 + C).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENQUADRAMENTOS_CREDITO_PRESUMIDO_2027,
  calcularCreditoPresumido2027
} from '../src/credito-presumido-2027.mjs';
import { createAppServer } from '../src/server.mjs';

const BASE_SERVICOS_FIXTURE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)), 'fixtures/base-servicos-fixture.json');

test('percentuais parametrizados de 2027 (Portarias MF/CGIBS nº 16 e 17/2026)', () => {
  const esperado = {
    tac_mei: [4.48, 0.054, /nº 16\/2026/],
    rural_grupo_1: [2.32, 0.022, /nº 17\/2026/],
    rural_grupo_2: [2.59, 0.025, /nº 17\/2026/],
    rural_grupo_3: [4.36, 0.04, /nº 17\/2026/],
    rural_grupo_4: [4.08, 0.038, /nº 17\/2026/],
    rural_integrado: [1.58, 0.015, /nº 17\/2026/],
    rural_geral: [3.12, 0.029, /nº 17\/2026/]
  };
  assert.deepEqual(Object.keys(ENQUADRAMENTOS_CREDITO_PRESUMIDO_2027).sort(),
    Object.keys(esperado).sort());
  for (const [chave, [cbs, ibs, fonte]] of Object.entries(esperado)) {
    const item = ENQUADRAMENTOS_CREDITO_PRESUMIDO_2027[chave];
    assert.equal(item.cbsPercent, cbs, chave);
    assert.equal(item.ibsPercent, ibs, chave);
    assert.match(item.fonte, fonte, chave);
  }
});

test('TAC/MEI R$ 10.000,00 à mão: CBS 428,79 e IBS 5,40', () => {
  // À mão: CBS 10.000 × 0,0448 / 1,0448 = 448 / 1,0448 = 428,79 (428,789…).
  // IBS 10.000 × 0,00054 / 1,00054 = 5,40 (5,397…). Total 434,19.
  const r = calcularCreditoPresumido2027({
    valorOperacao: 10000, enquadramentoDeclarado: 'tac_mei', ano: 2027
  });
  assert.equal(r.calculado, true);
  assert.equal(r.estado, 'calculado');
  assert.equal(r.creditoCbs, 428.79);
  assert.equal(r.creditoIbs, 5.4);
  assert.equal(r.creditoTotal, 434.19);
  assert.equal(r.cbsPercent, 4.48);
  assert.equal(r.ibsPercent, 0.054);
  assert.equal(r.formula, 'CP = (VO × C) / (1 + C)');
  assert.match(r.fonte, /Portaria Conjunta MF\/CGIBS nº 16\/2026/);
  assert.match(r.metodo, /adquirente/);
  assert.equal(r.memoriaCalculo.length, 3);
  assert.equal(r.memoriaCalculo[2].valor, 434.19);
});

test('rural grupo 3 R$ 10.000,00 à mão: CBS 417,78 e IBS 4,00', () => {
  // À mão: CBS 10.000 × 0,0436 / 1,0436 = 436 / 1,0436 = 417,78 (417,784…).
  // IBS 10.000 × 0,00040 / 1,00040 = 4,00 (3,998…). Total 421,78.
  const r = calcularCreditoPresumido2027({
    valorOperacao: 10000, enquadramentoDeclarado: 'rural_grupo_3', ano: 2027
  });
  assert.equal(r.calculado, true);
  assert.equal(r.creditoCbs, 417.78);
  assert.equal(r.creditoIbs, 4);
  assert.equal(r.creditoTotal, 421.78);
  assert.match(r.fonte, /Portaria Conjunta MF\/CGIBS nº 17\/2026/);
  assert.match(r.observacoes.join(' '), /declarado por quem usa/);
});

test('sem declaração ou declaração desconhecida: nao_declarado, crédito null', () => {
  for (const enquadramentoDeclarado of [undefined, null, '', '  ', 'desconhecido']) {
    const r = calcularCreditoPresumido2027({
      valorOperacao: 10000, enquadramentoDeclarado, ano: 2027
    });
    assert.equal(r.calculado, false, String(enquadramentoDeclarado));
    assert.equal(r.estado, 'nao_declarado');
    assert.equal(r.creditoCbs, null);
    assert.equal(r.creditoIbs, null);
    assert.equal(r.creditoTotal, null);
    assert.equal(r.cbsPercent, null);
    assert.equal(r.fonte, null);
  }
});

test('ano fora de 2027 não calcula, mesmo com enquadramento declarado', () => {
  for (const ano of [2026, 2028, undefined]) {
    const r = calcularCreditoPresumido2027({
      valorOperacao: 10000, enquadramentoDeclarado: 'tac_mei', ano
    });
    assert.equal(r.calculado, false, String(ano));
    assert.equal(r.estado, 'ano_fora_de_2027');
    assert.equal(r.creditoTotal, null);
  }
});

test('valor inválido com enquadramento declarado em 2027 é erro, não zero presumido', () => {
  for (const valorOperacao of [undefined, 0, -1, 'abc']) {
    assert.throws(
      () => calcularCreditoPresumido2027({
        valorOperacao, enquadramentoDeclarado: 'rural_geral', ano: 2027
      }),
      /valor da operação/,
      String(valorOperacao)
    );
  }
});

test('endpoint POST /api/calc/credito-presumido-2027 (allowlist) e rota fora dela é 404', async () => {
  const { server, db } = await createAppServer({
    dbPath: ':memory:', baseServicosPath: BASE_SERVICOS_FIXTURE
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (rota, body) => {
    const res = await fetch(`${base}${rota}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() };
  };
  try {
    const tac = await post('/api/calc/credito-presumido-2027', {
      valorOperacao: 10000, enquadramentoDeclarado: 'tac_mei', ano: 2027
    });
    assert.equal(tac.status, 200);
    assert.equal(tac.data.creditoCbs, 428.79);
    assert.equal(tac.data.creditoIbs, 5.4);

    const semDeclaracao = await post('/api/calc/credito-presumido-2027', {
      valorOperacao: 10000, ano: 2027
    });
    assert.equal(semDeclaracao.status, 200);
    assert.equal(semDeclaracao.data.estado, 'nao_declarado');
    assert.equal(semDeclaracao.data.creditoTotal, null);

    const fora = await post('/api/calc/credito-presumido-2028', {
      valorOperacao: 10000, enquadramentoDeclarado: 'tac_mei', ano: 2027
    });
    assert.equal(fora.status, 404);
  } finally {
    server.close();
    await db.close();
  }
});
