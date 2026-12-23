import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = path.resolve(__dirname, '..', 'storage', 'ferramentas-reforma-tributaria.sqlite');

export function openDatabase(dbPath = process.env.FERRAMENTAS_REFORMA_DB_PATH || DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  initSchema(db);
  return db;
}

export function initSchema(db) {
  db.exec(`
    -- Banco local da ferramenta: empresas/cenários, faturamento de
    -- 12 meses, simulações e contratos salvos nesta máquina.
    -- Sem contas, sem usuários, sem sessões: é um arquivo SQLite local,
    -- desligável com FERRAMENTAS_REFORMA_SEM_HISTORICO=1 (tudo em memória).
    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
      uuid TEXT NOT NULL,
      cnpj TEXT NOT NULL,
      razaoSocial TEXT NOT NULL,
      nomeFantasia TEXT NOT NULL,
      regime TEXT NOT NULL,
      anexoPadrao TEXT NOT NULL,
      uf TEXT NOT NULL,
      municipio TEXT NOT NULL,
      municipioIbge TEXT NOT NULL DEFAULT '',
      dataAbertura TEXT NOT NULL DEFAULT '',
      issAliquotaPadrao TEXT NOT NULL DEFAULT '5.00',
      aliquotaIcmsInterna TEXT NOT NULL DEFAULT '17.00',
      ratFap TEXT NOT NULL DEFAULT '2.00',
      simplesHibrido2027 INTEGER NOT NULL DEFAULT 0,
      cnaes TEXT NOT NULL DEFAULT '',
      presuncaoIrpj TEXT NOT NULL DEFAULT '32.00',
      presuncaoCsll TEXT NOT NULL DEFAULT '32.00',
      prejuizoFiscalAcumulado TEXT NOT NULL DEFAULT '0.00',
      baseNegativaCsllAcumulada TEXT NOT NULL DEFAULT '0.00',
      taxaCreditoInsumosMedio TEXT NOT NULL DEFAULT '0.00',
      regimeContabil TEXT NOT NULL DEFAULT 'COMPETENCIA',
      ativa INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      taxProfileJson TEXT NOT NULL DEFAULT '',
      isMeiCaminhoneiro INTEGER NOT NULL DEFAULT 0
    );
    CREATE UNIQUE INDEX IF NOT EXISTS index_companies_cnpj ON companies (cnpj);

    CREATE TABLE IF NOT EXISTS tax_simulations (
      id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
      companyId INTEGER NOT NULL,
      simulationType TEXT NOT NULL,
      regime TEXT NOT NULL,
      operationType TEXT NOT NULL,
      transitionYear INTEGER NOT NULL,
      ncm TEXT NOT NULL DEFAULT '',
      nbs TEXT NOT NULL DEFAULT '',
      cst TEXT NOT NULL DEFAULT '',
      cClassTrib TEXT NOT NULL DEFAULT '',
      baseValue TEXT NOT NULL,
      currentTaxTotal TEXT NOT NULL,
      reformTaxTotal TEXT NOT NULL,
      differenceAmount TEXT NOT NULL,
      summaryText TEXT NOT NULL,
      createdAtEpochMillis INTEGER NOT NULL,
      FOREIGN KEY (companyId) REFERENCES companies (id) ON UPDATE NO ACTION ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS index_tax_simulations_companyId ON tax_simulations (companyId);
    CREATE INDEX IF NOT EXISTS index_tax_simulations_createdAtEpochMillis ON tax_simulations (createdAtEpochMillis);

    CREATE TABLE IF NOT EXISTS contract_rebalances (
      id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
      companyId INTEGER NOT NULL,
      numeroContrato TEXT NOT NULL,
      orgaoContratante TEXT NOT NULL,
      objeto TEXT NOT NULL,
      bdiOriginalPercent TEXT NOT NULL,
      bdiReequilibradoPercent TEXT NOT NULL,
      valorGlobalOriginal TEXT NOT NULL,
      valorGlobalReequilibrado TEXT NOT NULL,
      impactoGlobalTributario TEXT NOT NULL,
      indiceReajuste TEXT NOT NULL,
      variacaoIndicePercent TEXT NOT NULL,
      valorGlobalComIndice TEXT NOT NULL,
      createdAtEpochMillis INTEGER NOT NULL,
      FOREIGN KEY (companyId) REFERENCES companies (id) ON UPDATE NO ACTION ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS index_contract_rebalances_companyId ON contract_rebalances (companyId);
    CREATE INDEX IF NOT EXISTS index_contract_rebalances_createdAtEpochMillis ON contract_rebalances (createdAtEpochMillis);

    CREATE TABLE IF NOT EXISTS monthly_revenue_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
      companyId INTEGER NOT NULL,
      competencia TEXT NOT NULL,
      regimeCompetencia INTEGER NOT NULL DEFAULT 1,
      folhaSalarios TEXT NOT NULL DEFAULT '0.00',
      comercioNormal TEXT NOT NULL DEFAULT '0.00',
      comercioSt TEXT NOT NULL DEFAULT '0.00',
      comercioMonofasico TEXT NOT NULL DEFAULT '0.00',
      industriaNormal TEXT NOT NULL DEFAULT '0.00',
      servicoAnexoIII TEXT NOT NULL DEFAULT '0.00',
      servicoAnexoIV TEXT NOT NULL DEFAULT '0.00',
      servicoAnexoV TEXT NOT NULL DEFAULT '0.00',
      servicoIssRetido TEXT NOT NULL DEFAULT '0.00',
      exportacaoImune TEXT NOT NULL DEFAULT '0.00',
      observacoes TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (companyId) REFERENCES companies (id) ON UPDATE NO ACTION ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS index_monthly_revenue_records_companyId_competencia
      ON monthly_revenue_records (companyId, competencia);

  `);
}

// Interface assíncrona mínima usada pelo servidor (antes havia também um
// caminho Postgres para hospedagem; removido: a ferramenta é local).
export async function createLocalDb({ dbPath } = {}) {
  const semHistorico = process.env.FERRAMENTAS_REFORMA_SEM_HISTORICO === '1';
  const caminho = dbPath || (semHistorico ? ':memory:' : undefined);
  const sqlite = openDatabase(caminho);
  const runSync = (sql, params = []) => {
    const info = sqlite.prepare(sql).run(...params);
    return { rowCount: Number(info.changes), lastInsertRowid: Number(info.lastInsertRowid) };
  };
  return {
    mode: caminho === ':memory:' ? 'sqlite-memoria (sem histórico)' : 'sqlite-local',
    async get(sql, params = []) { return sqlite.prepare(sql).get(...params) || null; },
    async all(sql, params = []) { return sqlite.prepare(sql).all(...params); },
    async run(sql, params = []) { return runSync(sql, params); },
    async insertGetId(sql, params = []) { return runSync(sql, params).lastInsertRowid; },
    async transaction(fn) {
      const tx = {
        async get(sql, params = []) { return sqlite.prepare(sql).get(...params) || null; },
        async all(sql, params = []) { return sqlite.prepare(sql).all(...params); },
        async run(sql, params = []) { return runSync(sql, params); },
        async insertGetId(sql, params = []) { return runSync(sql, params).lastInsertRowid; }
      };
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const resultado = await fn(tx);
        sqlite.exec('COMMIT');
        return resultado;
      } catch (err) {
        try { sqlite.exec('ROLLBACK'); } catch { /* sem transação ativa */ }
        throw err;
      }
    },
    async close() { sqlite.close(); }
  };
}
