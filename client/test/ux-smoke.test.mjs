// Smoke de UX da ferramenta local: garante que as telas mantidas seguem
// sem cara de produto (sem conta, sem landing de conversão, sem legal
// placeholder) e com o aviso de não ser parecer fiscal visível.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('componentes de produto não existem mais', () => {
  for (const f of ['PublicLanding', 'SettingsPage', 'LegalModal', 'EmailPages', 'OnboardingInterview', 'DashboardPage']) {
    assert.equal(existsSync(new URL(`../src/components/${f}.tsx`, import.meta.url)), false, f);
  }
});

test('nenhuma tela pede conta, e-mail ou plano', () => {
  const arquivos = {
    App: read('../src/App.tsx'),
    Inicio: read('../src/components/InicioPage.tsx'),
    Gancho: read('../src/components/Gancho.tsx'),
    Shell: read('../src/components/AppShell.tsx'),
    Empresa: read('../src/components/CompanyPage.tsx'),
    Tributos: read('../src/components/TaxPage.tsx'),
    Contratos: read('../src/components/ContractPage.tsx'),
    index: read('../index.html')
  };
  for (const [nome, src] of Object.entries(arquivos)) {
    assert.ok(!/criar conta|entre ou crie|esqueci a senha|confirmar e-mail/i.test(src), nome);
    assert.ok(!/vercel|brevo|resend/i.test(src), nome);
    assert.ok(!/og:|canonical|twitter:/i.test(src), nome);
    assert.ok(!/a preencher|placeholder legal/i.test(src), nome);
  }
});

test('aviso de não ser parecer fiscal visível no início, nas portas e no rodapé', () => {
  assert.match(read('../src/components/InicioPage.tsx'), /Não é parecer fiscal/);
  assert.match(read('../src/components/Gancho.tsx'), /Não é parecer fiscal/);
  assert.match(read('../src/components/AppShell.tsx'), /Não é\s+parecer fiscal/);
  assert.match(read('../index.html'), /Não é parecer fiscal/);
});

test('quatro portas e calculadoras ligadas', () => {
  const gancho = read('../src/components/Gancho.tsx');
  for (const rota of ['/reclassificar', '/nota-recusada', '/pessoa-fisica', '/consultar-ncm']) {
    assert.ok(gancho.includes(rota), rota);
  }
  const app = read('../src/App.tsx');
  for (const tela of ['InicioPage', 'TaxPage', 'CompanyPage', 'ContractPage', 'GanchoPage']) {
    assert.ok(app.includes(tela), tela);
  }
});

test('porta de reclassificação declara a base gerada localmente (CC BY-ND)', () => {
  const gancho = read('../src/components/Gancho.tsx');
  assert.match(gancho, /CC BY-ND 3\.0/);
  assert.match(gancho, /docs\/base-de-servicos\.md/);
  assert.match(read('../src/components/InicioPage.tsx'), /base-de-servicos\.md/);
});

test('sem chamada externa na tela (fonte, analytics, CDN)', () => {
  const index = read('../index.html');
  assert.ok(!/https?:\/\//.test(index), 'index sem URL externa');
  for (const f of ['../src/styles/theme.css', '../src/styles/ux-motion.css']) {
    assert.ok(!/@import|url\(https?:/.test(read(f)), f);
  }
});

test('sem marca de produto nem clichê de venda na tela', () => {
  for (const f of ['../src/components/Gancho.tsx', '../src/components/InicioPage.tsx',
    '../src/App.tsx', '../index.html']) {
    const src = read(f);
    assert.ok(!/Soluções Tributárias/.test(src), f);
    assert.ok(!/descubra|desbloqueie|potencialize|revolucione|transforme sua|jornada/i.test(src), f);
  }
});

test('porta de reclassificação mostra os passos quando a base falta', () => {
  const gancho = read('../src/components/Gancho.tsx');
  assert.match(gancho, /gerar-base-servicos\.py/);
  assert.match(gancho, /openpyxl/);
  assert.match(gancho, /baseAusente/);
  // Seletor da calculadora avisa o 503 em vez de lista vazia muda.
  const tributos = read('../src/components/TaxPage.tsx');
  assert.match(tributos, /BASE_SERVICOS_AUSENTE/);
  assert.match(tributos, /baseServicosAusente/);
});
