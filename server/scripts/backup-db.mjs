import { backup } from 'node:sqlite';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_DB_PATH } from '../src/db.mjs';

const sourcePath = process.env.FERRAMENTAS_REFORMA_DB_PATH || DEFAULT_DB_PATH;
const backupDir = path.resolve(path.dirname(sourcePath), 'backups');

if (!fs.existsSync(sourcePath)) {
  console.error(`Banco de dados não encontrado em: ${sourcePath}`);
  process.exit(1);
}

fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const destPath = path.join(backupDir, `ferramentas-reforma-tributaria-${stamp}.sqlite`);
const metaPath = `${destPath}.meta.json`;

const sourceDb = new DatabaseSync(sourcePath, { readOnly: true });
await backup(sourceDb, destPath);
sourceDb.close();

const hash = crypto.createHash('sha256').update(fs.readFileSync(destPath)).digest('hex');
const checkDb = new DatabaseSync(destPath, { readOnly: true });
const tables = [
  'companies',
  'accounts',
  'journal_entries',
  'journal_lines',
  'tax_simulations',
  'contract_rebalances',
  'monthly_revenue_records',
  'users',
  'company_owners'
];
const rowCounts = {};
for (const t of tables) {
  rowCounts[t] = checkDb.prepare(`SELECT COUNT(*) AS count FROM ${t}`).get().count;
}
checkDb.close();

fs.writeFileSync(
  metaPath,
  JSON.stringify({ sourcePath, destPath, createdAtIso: new Date().toISOString(), sha256: hash, rowCounts }, null, 2),
  'utf-8'
);

console.log(`Backup concluído e verificado: ${destPath}`);
console.log(`SHA-256: ${hash}`);
console.log('Contagem de registros:', rowCounts);
