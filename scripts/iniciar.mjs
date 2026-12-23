#!/usr/bin/env node
// Um comando para rodar as Ferramentas da Reforma Tributária localmente: `npm start` na raiz.
// Na primeira vez instala as dependências do cliente e compila a tela
// (precisa de rede só nessa instalação); depois sobe o servidor local
// sem nenhuma chamada externa, sem conta e sem chave.
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliente = path.join(raiz, 'client');
const distIndex = path.join(cliente, 'dist', 'index.html');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const [maior, menor] = process.versions.node.split('.').map(Number);
if (maior < 22 || (maior === 22 && menor < 5)) {
  console.error(`As Ferramentas da Reforma Tributária precisam de Node.js 22.5 ou mais novo (você tem ${process.versions.node}).`);
  console.error('Baixe em https://nodejs.org e rode `npm start` de novo.');
  process.exit(1);
}

function rodar(comando, args, cwd) {
  const r = spawnSync(comando, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// Reinstala/recompila quando o código mudou desde a última vez (ex.:
// depois de um `git pull`), senão a tela velha seria servida em silêncio.
function maisNovoQue(arquivo, referencia) {
  try {
    return fs.statSync(arquivo).mtimeMs > fs.statSync(referencia).mtimeMs;
  } catch { return false; }
}
function algumMaisNovoQue(dir, referencia) {
  for (const nome of fs.readdirSync(dir, { withFileTypes: true })) {
    const caminho = path.join(dir, nome.name);
    if (nome.isDirectory()) { if (algumMaisNovoQue(caminho, referencia)) return true; }
    else if (maisNovoQue(caminho, referencia)) return true;
  }
  return false;
}
const lockInstalado = path.join(cliente, 'node_modules', '.package-lock.json');
if (!fs.existsSync(path.join(cliente, 'node_modules'))
  || maisNovoQue(path.join(cliente, 'package-lock.json'), lockInstalado)) {
  console.log('Instalando as dependências da tela (só agora precisa de rede)...');
  rodar(npm, ['ci', '--no-audit', '--no-fund'], cliente);
}
const fontes = [path.join(cliente, 'src'), path.join(cliente, 'public')];
if (!fs.existsSync(distIndex)
  || maisNovoQue(path.join(cliente, 'index.html'), distIndex)
  || maisNovoQue(path.join(cliente, 'package-lock.json'), distIndex)
  || fontes.some((d) => fs.existsSync(d) && algumMaisNovoQue(d, distIndex))) {
  console.log('Compilando a tela...');
  rodar(npm, ['run', 'build'], cliente);
}

console.log('Subindo as Ferramentas da Reforma Tributária localmente (Ctrl+C para parar)...');
const servidor = spawn(process.execPath, [path.join(raiz, 'server', 'src', 'server.mjs')], {
  cwd: raiz,
  stdio: 'inherit',
  env: process.env
});
servidor.on('exit', (codigo) => process.exit(codigo ?? 0));
for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.on(sinal, () => servidor.kill(sinal));
}
