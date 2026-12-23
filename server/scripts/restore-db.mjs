import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_DB_PATH } from '../src/db.mjs';

const backupFile = process.argv[2];
const targetPath = process.argv[3] || process.env.FERRAMENTAS_REFORMA_DB_PATH || DEFAULT_DB_PATH;

if (!backupFile || !fs.existsSync(backupFile)) {
  console.error('Uso: node scripts/restore-db.mjs <arquivo-backup.sqlite> [destino.sqlite]');
  process.exit(1);
}

const metaFile = `${backupFile}.meta.json`;
if (fs.existsSync(metaFile)) {
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
  const actualHash = crypto.createHash('sha256').update(fs.readFileSync(backupFile)).digest('hex');
  if (meta.sha256 && meta.sha256 !== actualHash) {
    console.error(`FALHA DE INTEGRIDADE: SHA-256 esperado ${meta.sha256}, obtido ${actualHash}`);
    process.exit(1);
  }
  console.log('Checksum SHA-256 verificado com sucesso.');
}

const integrityDb = new DatabaseSync(backupFile, { readOnly: true });
const check = integrityDb.prepare('PRAGMA integrity_check;').get();
integrityDb.close();

if (check?.integrity_check !== 'ok') {
  console.error('FALHA NA VERIFICAÇÃO DE INTEGRIDADE SQLite:', check);
  process.exit(1);
}

fs.mkdirSync(path.dirname(targetPath), { recursive: true });
fs.copyFileSync(backupFile, targetPath);
console.log(`Restauração concluída com integridade verificada em: ${targetPath}`);
