#!/usr/bin/env node
// E2E visual opcional: renderiza as telas num Chromium headless local
// (sem rede externa) e confere o texto que aparece de fato no DOM.
// Não entra no `npm test` porque depende de um Chromium instalado.
// Uso: npm run test:visual   (CHROME_BIN=/caminho/do/chrome se preciso)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer } from '../server/src/server.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
assert.ok(
  fs.existsSync(path.join(raiz, 'client/dist/index.html')),
  'tela não compilada: rode `npm start` (ou `npm run test:e2e`) antes'
);

const candidatos = [
  process.env.CHROME_BIN,
  'chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'chrome'
].filter(Boolean);
const chrome = candidatos.find((c) => c.includes('/')
  ? fs.existsSync(c)
  : spawnSync('which', [c]).status === 0);
if (!chrome) {
  console.error('Nenhum Chromium encontrado. Instale um ou aponte CHROME_BIN=/caminho/do/chrome.');
  console.error('Sem ele, a cobertura é a do E2E por HTTP (npm run test:e2e).');
  process.exit(2);
}

// Sem base de serviços: a tela de reclassificação tem de mostrar os passos.
const { server, db } = await createAppServer({
  dbPath: ':memory:', baseServicosPath: '/nao-existe/correlacao.json'
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const TELAS = [
  ['/', ['Não é parecer fiscal', 'Quatro consultas diretas', 'base de serviços gerada']],
  ['/reclassificar', ['Qual é o código do meu serviço', 'Base de serviços ainda não gerada', 'gerar-base-servicos.py']],
  ['/nota-recusada', ['Sua nota foi recusada?', 'E160']],
  ['/pessoa-fisica', ['Aluga imóvel ou vende como pessoa física?', 'art. 251']],
  ['/consultar-ncm', ['Seu produto tem redução de IBS/CBS?']],
  ['/tributos', ['Ferramentas da Reforma Tributária']]
];

let checks = 0;
try {
  for (const [rota, trechos] of TELAS) {
    const r = spawnSync(chrome, [
      '--headless=new', '--no-sandbox', '--disable-gpu',
      '--virtual-time-budget=8000', '--dump-dom', `${base}${rota}`
    ], { encoding: 'utf-8', timeout: 60000 });
    if (r.status !== 0) {
      console.error(`Chromium (${chrome}) não renderizou ${rota} (status ${r.status}):`);
      console.error((r.stderr || '').slice(-400));
      console.error('Se este Chromium não roda headless nesta máquina, a cobertura fica no E2E por HTTP (npm run test:e2e).');
      process.exit(2);
    }
    for (const trecho of trechos) {
      checks += 1;
      assert.ok(r.stdout.includes(trecho), `${rota} deveria mostrar "${trecho}"`);
      console.log(`ok ${checks} - ${rota} mostra "${trecho}"`);
    }
    assert.ok(!/Soluções Tributárias/.test(r.stdout), `${rota} sem marca de produto`);
  }
} finally {
  server.close();
  await db.close();
}
console.log(`E2E visual OK: ${checks} verificações no DOM renderizado (${chrome}).`);
