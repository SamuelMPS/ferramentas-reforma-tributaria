// Frente técnica: parser monetário, merge parcial de faturamento,
// persistência local de simulações/contratos, backup importável com
// segurança e 404 de verdade. Sem conta: empresas são cenários locais.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../src/server.mjs';
import { parseMoney, parseMoneyToCents, parsePercent, moneyToDecimalString } from '../src/money.mjs';
import { validarBackupImport } from '../src/backup.mjs';

async function subir() {
  const { server, db } = await createAppServer({ dbPath: ':memory:' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, { method = 'GET', body, rawBody } = {}) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: rawBody !== undefined ? rawBody : body === undefined ? undefined : JSON.stringify(body)
    });
    const texto = await res.text();
    let data = {};
    try { data = JSON.parse(texto); } catch { /* html do app */ }
    return { status: res.status, data, texto };
  };
  const empresaLocal = async (nome = 'Empresa Teste') => {
    const criada = await call('/api/companies', { method: 'POST', body: { razaoSocial: nome, nomeFantasia: nome } });
    assert.equal(criada.status, 201);
    return { companyId: criada.data.company.id };
  };
  return { server, db, base, call, empresaLocal };
}

test('parser monetário do servidor: 1500.50 não vira 150050, 20.000 não vira 20', () => {
  assert.equal(parseMoney('1500.50'), 1500.5);
  assert.equal(parseMoneyToCents('1500.50'), 150050);
  assert.equal(parseMoney('20.000'), 20000);
  assert.equal(parseMoney('20.000,00'), 20000);
  assert.equal(parseMoney('1.234.567,89'), 1234567.89);
  assert.equal(parseMoney('lixo'), null);
  assert.equal(parsePercent('10,50'), 10.5);
  assert.equal(moneyToDecimalString('20.000'), '20000.00');
});

test('faturamento: salvar pela tela não zera colunas ocultas (merge parcial)', async () => {
  const { server, db, call, empresaLocal } = await subir();
  try {
    const { companyId } = await empresaLocal();
    const url = `/api/companies/${companyId}/revenues`;
    // Gravação completa (ex.: importação/Android) com colunas ocultas.
    let r = await call(url, { method: 'POST', body: {
      competencia: '2026-11', folhaSalarios: '5.000,00', comercioNormal: 1000,
      comercioSt: '111.11', comercioMonofasico: '222.22', industriaNormal: 0,
      servicoAnexoIII: '20.000', servicoAnexoIV: '333.33', servicoAnexoV: 0,
      servicoIssRetido: '444.44', exportacaoImune: '555.55', observacoes: 'original'
    }});
    assert.equal(r.status, 200);
    let rec = r.data.records.find((x) => x.competencia === '2026-11');
    assert.equal(rec.folhaSalarios, '5000.00');
    assert.equal(rec.servicoAnexoIII, '20000.00');
    assert.equal(rec.comercioSt, '111.11');

    // Salvamento da tela: só campos visíveis, sem as colunas ocultas.
    r = await call(url, { method: 'POST', body: {
      competencia: '2026-11', folhaSalarios: 6000, comercioNormal: '1.500,50',
      industriaNormal: 0, servicoAnexoIII: 21000, servicoAnexoV: 0
    }});
    assert.equal(r.status, 200);
    rec = r.data.records.find((x) => x.competencia === '2026-11');
    assert.equal(rec.folhaSalarios, '6000.00');
    assert.equal(rec.comercioNormal, '1500.50');
    assert.equal(rec.comercioSt, '111.11', 'comercioSt preservado');
    assert.equal(rec.comercioMonofasico, '222.22', 'comercioMonofasico preservado');
    assert.equal(rec.servicoAnexoIV, '333.33', 'servicoAnexoIV preservado');
    assert.equal(rec.servicoIssRetido, '444.44', 'servicoIssRetido preservado');
    assert.equal(rec.exportacaoImune, '555.55', 'exportacaoImune preservado');
    assert.equal(rec.observacoes, 'original', 'observacoes preservadas');

    // Valor inválido/negativo é recusado, não vira zero.
    assert.equal((await call(url, { method: 'POST', body: { competencia: '2026-11', comercioNormal: 'abc' } })).status, 400);
    assert.equal((await call(url, { method: 'POST', body: { competencia: '2026-11', comercioNormal: -1 } })).status, 400);
    assert.equal((await call(url, { method: 'POST', body: { competencia: '2026-13', comercioNormal: 1 } })).status, 400);
  } finally { server.close(); await db.close(); }
});

test('simulações e contratos persistem, listam e excluem', async () => {
  const { server, db, call, empresaLocal } = await subir();
  try {
    const a = await empresaLocal();
    const b = await empresaLocal();

    const sim = await call(`/api/companies/${a.companyId}/simulations`, { method: 'POST', body: {
      simulationType: 'COMPARATIVO', regime: 'SIMPLES_NACIONAL', operationType: 'SERVICO',
      transitionYear: 2027, baseValue: '20.000', currentTaxTotal: '1.460,00',
      reformTaxTotal: 1460, differenceAmount: 0, summaryText: 'teste'
    }});
    assert.equal(sim.status, 201);
    let lista = (await call(`/api/companies/${a.companyId}/simulations`, {})).data.simulations;
    assert.equal(lista.length, 1);
    assert.equal(lista[0].baseValue, '20000.00');
    assert.equal(lista[0].currentTaxTotal, '1460.00');
    // Outra empresa local não mistura histórico; excluir pela empresa
    // errada não apaga a simulação alheia.
    assert.equal((await call(`/api/companies/${b.companyId}/simulations`, {})).data.simulations.length, 0);
    assert.equal((await call(`/api/companies/${b.companyId}/simulations/${sim.data.id}`, { method: 'DELETE' })).status, 404);
    assert.equal((await call(`/api/companies/${a.companyId}/simulations/${sim.data.id}`, { method: 'DELETE' })).status, 200);
    lista = (await call(`/api/companies/${a.companyId}/simulations`, {})).data.simulations;
    assert.equal(lista.length, 0);

    const contrato = await call(`/api/companies/${a.companyId}/contracts`, { method: 'POST', body: {
      numeroContrato: '001/2026', orgaoContratante: 'Órgão Teste', objeto: 'Serviço',
      bdiOriginalPercent: '8.65', bdiReequilibradoPercent: '19,20',
      valorGlobalOriginal: '1500.50', valorGlobalReequilibrado: '1.650,00',
      impactoGlobalTributario: 149.5, indiceReajuste: 'IPCA',
      variacaoIndicePercent: '4,50', valorGlobalComIndice: '1.724,25'
    }});
    assert.equal(contrato.status, 201);
    const contratos = (await call(`/api/companies/${a.companyId}/contracts`, {})).data.contracts;
    assert.equal(contratos.length, 1);
    assert.equal(contratos[0].bdiOriginalPercent, '8.65', 'sem resíduo float32');
    assert.equal(contratos[0].valorGlobalOriginal, '1500.50');
    assert.equal((await call(`/api/companies/${a.companyId}/contracts/${contrato.data.id}`, { method: 'DELETE' })).status, 200);
    assert.equal((await call(`/api/companies/${a.companyId}/contracts`, {})).data.contracts.length, 0);
    // Valor inválido não grava.
    assert.equal((await call(`/api/companies/${a.companyId}/contracts`, { method: 'POST', body: { valorGlobalOriginal: 'x' } })).status, 400);
  } finally { server.close(); await db.close(); }
});

test('backup: exporta, importa com confirmação e transação; recusa adulterado', async () => {
  const { server, db, call, empresaLocal } = await subir();
  try {
    const a = await empresaLocal();
    const b = await empresaLocal();
    await call(`/api/companies/${a.companyId}/revenues`, { method: 'POST', body: {
      competencia: '2026-10', comercioNormal: '10.000,00', comercioSt: '77.77'
    }});
    await call(`/api/companies/${a.companyId}/contracts`, { method: 'POST', body: {
      numeroContrato: '9/2026', bdiOriginalPercent: 8.65, bdiReequilibradoPercent: 19.2,
      valorGlobalOriginal: 1000, valorGlobalReequilibrado: 1100, impactoGlobalTributario: 100,
      indiceReajuste: 'IPCA', variacaoIndicePercent: 0, valorGlobalComIndice: 1100
    }});
    const envelope = (await call(`/api/companies/${a.companyId}/backup`, {})).data;
    assert.equal(envelope.format, 'ferramentas-reforma-tributaria-backup-v1');

    // Sem confirmação: 409 e nada muda.
    let r = await call(`/api/companies/${b.companyId}/backup/import`, { method: 'POST', body: { envelope } });
    assert.equal(r.status, 409);
    assert.equal(r.data.code, 'CONFIRMAR_SOBRESCRITA');
    assert.equal(r.data.resumo.mesesFaturamento, 1);
    assert.equal((await call(`/api/companies/${b.companyId}/contracts`, {})).data.contracts.length, 0);

    // Com confirmação: importa para a outra empresa local,
    // mantendo a identidade dela; dados vêm do arquivo.
    r = await call(`/api/companies/${b.companyId}/backup/import`, { method: 'POST', body: { envelope, confirmOverwrite: true } });
    assert.equal(r.status, 200);
    const perfil = (await call(`/api/companies/${b.companyId}/profile`, {})).data;
    assert.equal(perfil.records.length, 1);
    assert.equal(perfil.records[0].comercioNormal, '10000.00');
    assert.equal(perfil.records[0].comercioSt, '77.77');
    assert.equal((await call(`/api/companies/${b.companyId}/contracts`, {})).data.contracts.length, 1);
    // Empresa de origem continua intacta.
    assert.equal((await call(`/api/companies/${a.companyId}/contracts`, {})).data.contracts.length, 1);

    // Adulterado: checksum recusa.
    const adulterado = JSON.parse(JSON.stringify(envelope));
    adulterado.companyProfile.razaoSocial = 'Outra Empresa';
    r = await call(`/api/companies/${b.companyId}/backup/import`, { method: 'POST', body: { envelope: adulterado, confirmOverwrite: true } });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /checksum/);
    // Formato errado e validação direta.
    assert.equal(validarBackupImport({ format: 'outro' }).ok, false);
    assert.equal(validarBackupImport(null).ok, false);
  } finally { server.close(); await db.close(); }
});

test('404 de verdade: API desconhecida, rota de tela desconhecida, JSON inválido é 400', async () => {
  const { server, db, call } = await subir();
  try {
    assert.equal((await call('/api/nao-existe')).status, 404);
    assert.equal((await call('/api/catalogs/inexistente')).status, 404);
    assert.equal((await call('/api/calc/inexistente', { method: 'POST', body: {} })).status, 404);
    assert.equal((await call('/api/simulations')).status, 404);
    assert.equal((await call('/api/contracts')).status, 404);
    assert.equal((await call('/api/companiesXYZ')).status, 404);
    const tela = await call('/rota-que-nao-existe');
    assert.equal(tela.status, 404);
    const arquivo = await call('/assets/nao-existe.js');
    assert.equal(arquivo.status, 404);
    const jsonRuim = await call('/api/calc/comparison', { method: 'POST', rawBody: '{quebrado' });
    assert.equal(jsonRuim.status, 400);
  } finally { server.close(); await db.close(); }
});

