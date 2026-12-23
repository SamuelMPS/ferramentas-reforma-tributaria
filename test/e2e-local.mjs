#!/usr/bin/env node
// E2E local sem rede externa: sobe o servidor nesta máquina (banco em
// memória, base de serviços = fixture sintética de teste) e exercita as
// quatro portas, as calculadoras e a empresa local por HTTP. Também sobe
// uma segunda instância sem a base de serviços e confere a degradação
// honesta da porta de reclassificação. Uso: npm run test:e2e
// (se a tela ainda não foi compilada, compila antes — precisa de rede
// só para instalar as dependências na primeira vez).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer } from '../server/src/server.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(raiz, 'server/test/fixtures/base-servicos-fixture.json');
if (!fs.existsSync(path.join(raiz, 'client/dist/index.html'))) {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const rodar = (args) => {
    const r = spawnSync(npm, args, { cwd: path.join(raiz, 'client'), stdio: 'inherit', shell: process.platform === 'win32' });
    assert.equal(r.status, 0, `falha ao preparar a tela para o E2E: npm ${args.join(' ')}`);
  };
  if (!fs.existsSync(path.join(raiz, 'client/node_modules'))) rodar(['ci', '--no-audit', '--no-fund']);
  rodar(['run', 'build']);
}

async function subir(opcoes) {
  const { server, db } = await createAppServer({ dbPath: ':memory:', ...opcoes });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, db, base: `http://127.0.0.1:${server.address().port}` };
}
const getJson = async (base, rota) => {
  const res = await fetch(`${base}${rota}`);
  return { status: res.status, data: await res.json().catch(() => ({})) };
};
const postJson = async (base, rota, body) => {
  const res = await fetch(`${base}${rota}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

let checks = 0;
const confere = (cond, msg) => {
  checks += 1;
  assert.ok(cond, msg);
  console.log(`ok ${checks} - ${msg}`);
};

const app = await subir({ baseServicosPath: fixture });
try {
  const { base } = app;
  confere((await getJson(base, '/api/health')).data.ok === true, 'health mínimo responde ok');

  for (const rota of ['/', '/tributos', '/empresa', '/contratos',
    '/reclassificar', '/nota-recusada', '/pessoa-fisica', '/consultar-ncm']) {
    const res = await fetch(`${base}${rota}`);
    const html = await res.text();
    confere(res.status === 200 && html.includes('Ferramentas da Reforma Tributária'), `página ${rota} abre (200)`);
    confere(!/vercel|og:image|fonts\.googleapis/.test(html), `página ${rota} sem referência externa/de produção`);
  }

  // Porta 1: reclassificar serviço (com base gerada; aqui, fixture)
  let r = await getJson(base, '/api/publico/reclassificar?q=contabilidade');
  confere(r.status === 200 && r.data.candidatas.some((c) =>
    c.cClassTribs.some((t) => t.codigo === '200052')), 'porta reclassificar devolve espécie e cClassTrib');

  // Porta 2: nota recusada
  r = await getJson(base, '/api/publico/erro/E160');
  confere(r.status === 200 && r.data.encontrado === true && r.data.checklist.length > 0,
    'porta nota recusada traduz o E160');

  // Porta 3: pessoa física (inconclusivo sem resposta, nada presumido)
  r = await postJson(base, '/api/publico/pf', { tipo: 'locacao', imoveisDistintos: 4 });
  confere(r.status === 200 && r.data.contribuinte === null, 'porta pessoa física não presume sem receita');

  // Porta 4: consultar NCM
  r = await getJson(base, '/api/publico/ncm/10063021');
  confere(r.status === 200 && r.data.ncmDigitos === '10063021', 'porta NCM consulta código de 8 dígitos');

  // Calculadora Tributos: atual x Reforma, com espécie confirmada
  r = await postJson(base, '/api/calc/comparison', {
    current: { regime: 'LUCRO_PRESUMIDO', operationType: 'SERVICO', valorServico: 10000, aliquotaIssPercent: 5 },
    reform: { ano: 2027, baseCalculo: 10000 },
    servico: { itemLc116: '17.19', nbs: '1.1302.21.00', confirmado: true }
  });
  confere(r.status === 200 && r.data.servicoAplicado.reducaoAplicada === true &&
    r.data.reform.cbsBruto > 0, 'calculadora Tributos compara e aplica redução confirmada');

  // Simples 2027 (guia única x híbrido)
  r = await postJson(base, '/api/calc/simples-2027', {
    faturamentoMensal: 10000, aliquotaEfetivaDasPercent: 6, anexoSimples: 'ANEXO_III', faixaSimples: 1
  });
  confere(r.status === 200 && r.data.cenarioA && r.data.cenarioB, 'calculadora Simples 2027 devolve os dois cenários');

  // Imóveis (com aviso IRPJ/CSLL fora do RET)
  r = await postJson(base, '/api/calc/real-estate', {
    operationType: 'VENDA', valorOperacao: 500000, ano: 2027, mes: 6,
    propertyType: 'RESIDENCIAL_NOVO', redutorAjuste: 0, creditosInsumos: 0
  });
  confere(r.status === 200 && r.data.observacoesLegais.some((o) => /fora do RET, IRPJ e CSLL/.test(o)),
    'calculadora Imóveis avisa IRPJ/CSLL fora do RET');

  // Contratos (reequilíbrio)
  r = await postJson(base, '/api/calc/contract-rebalance', {
    valorContrato: 100000, bdiOriginalPercent: 25, ano: 2027, mes: 6,
    regimeContratada: 'LUCRO_PRESUMIDO', operationType: 'SERVICO', aliquotaIssPercent: 5
  });
  confere(r.status === 200 && typeof r.data.bdiReequilibradoPercent === 'number',
    'calculadora Contratos reequilibra o BDI');

  // Consulta fiscal (catálogos)
  r = await getJson(base, '/api/catalogs/servicos/tipos?q=contabilidade');
  confere(r.status === 200 && r.data.itens.some((t) => t.item === '17.19'), 'consulta de tipos de serviço');
  r = await getJson(base, '/api/catalogs/summary');
  confere(r.status === 200 && r.data.servicos.disponivel === true, 'resumo declara base de serviços presente');

  // Empresa local sem conta: criar, listar, faturamento, excluir
  r = await postJson(base, '/api/companies', { razaoSocial: 'Empresa E2E', nomeFantasia: 'Empresa E2E' });
  confere(r.status === 201, 'empresa local criada sem conta');
  const id = r.data.company.id;
  r = await postJson(base, `/api/companies/${id}/revenues`, {
    competencia: '2026-11', folhaSalarios: 5000, servicoAnexoIII: 20000
  });
  confere(r.status === 200 && r.data.profile.rbt12 >= 0, 'faturamento local salvo e perfil calculado');
  const del = await fetch(`${base}/api/companies/${id}`, { method: 'DELETE' });
  confere(del.status === 200, 'empresa local excluída');
} finally {
  app.server.close();
  await app.db.close();
}

// Sem a base de serviços: degrada com aviso, outras portas seguem.
const semBase = await subir({ baseServicosPath: '/nao-existe/correlacao.json' });
try {
  let r = await getJson(semBase.base, '/api/publico/reclassificar?q=contabilidade');
  confere(r.status === 503 && r.data.code === 'BASE_SERVICOS_AUSENTE',
    'sem base gerada, reclassificar avisa (503) em vez de fingir');
  confere((await getJson(semBase.base, '/api/publico/erro/E160')).status === 200,
    'sem base de serviços, nota recusada segue funcionando');
  confere((await getJson(semBase.base, '/api/publico/ncm/10063021')).status === 200,
    'sem base de serviços, NCM segue funcionando');
  r = await getJson(semBase.base, '/api/catalogs/servicos/tipos?q=contabilidade');
  confere(r.status === 503 && /gerar-base-servicos\.py/.test(r.data.error),
    'sem base, seletor da calculadora recebe 503 com o comando do gerador');
  r = await getJson(semBase.base, '/api/catalogs/summary');
  confere(r.data.servicos.disponivel === false && /openpyxl/.test(r.data.servicos.aviso),
    'resumo sem base declara indisponível e como gerar');
  r = await postJson(semBase.base, '/api/publico/pf', { tipo: 'venda' });
  confere(r.status === 200 && r.data.contribuinte === null,
    'pessoa física (venda) sem respostas fica inconclusiva');
  r = await getJson(semBase.base, '/api/publico/erro/ZZ999');
  confere(r.status === 200 && r.data.encontrado === false,
    'código de rejeição desconhecido não é inventado');
} finally {
  semBase.server.close();
  await semBase.db.close();
}

console.log(`E2E local OK: ${checks} verificações, sem rede externa.`);
