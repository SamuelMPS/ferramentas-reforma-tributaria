// Importação segura do backup ferramentas-reforma-tributaria-backup-v1.
// Valida envelope, checksum, schema e limites ANTES de qualquer escrita;
// a gravação em si roda em transação (server.mjs) e só com confirmação
// explícita de sobrescrita. Campos fora da lista branca são descartados;
// identidade da empresa (id/uuid/cnpj/dono) nunca vem do arquivo.
import { BACKUP_FORMAT, computeBackupChecksum } from './engines.mjs';
import { moneyToDecimalString, parseMoneyToCents } from './money.mjs';

export const BACKUP_MAX_BYTES = 1_500_000;
const MAX_REVENUES = 240;
const MAX_SIMULATIONS = 500;
const MAX_CONTRACTS = 500;

const REVENUE_MONEY = [
  'folhaSalarios', 'comercioNormal', 'comercioSt', 'comercioMonofasico',
  'industriaNormal', 'servicoAnexoIII', 'servicoAnexoIV', 'servicoAnexoV',
  'servicoIssRetido', 'exportacaoImune'
];
const COMPANY_TEXT = [
  'razaoSocial', 'nomeFantasia', 'regime', 'anexoPadrao', 'uf', 'municipio',
  'municipioIbge', 'dataAbertura', 'issAliquotaPadrao', 'aliquotaIcmsInterna',
  'ratFap', 'presuncaoIrpj', 'presuncaoCsll', 'prejuizoFiscalAcumulado',
  'baseNegativaCsllAcumulada', 'taxaCreditoInsumosMedio'
];

function texto(valor, max = 500) {
  if (valor === undefined || valor === null) return '';
  if (typeof valor !== 'string' && typeof valor !== 'number') return null;
  const s = String(valor);
  return s.length <= max ? s : null;
}

function dinheiro(valor, { negativo = false } = {}) {
  const cents = parseMoneyToCents(valor ?? 0);
  if (cents === null || (!negativo && cents < 0)) return null;
  return moneyToDecimalString(valor ?? 0);
}

function inteiro(valor, min, max) {
  const n = Number(valor);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

// Retorna { ok:true, dados } ou { ok:false, erro }.
export function validarBackupImport(envelope) {
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    return { ok: false, erro: `Arquivo de backup inválido: esperado um objeto JSON ${BACKUP_FORMAT}.` };
  }
  let tamanho = 0;
  try { tamanho = JSON.stringify(envelope).length; } catch { return { ok: false, erro: 'Arquivo de backup ilegível.' }; }
  if (tamanho > BACKUP_MAX_BYTES) {
    return { ok: false, erro: `Backup grande demais (limite de ${Math.round(BACKUP_MAX_BYTES / 1000)} KB).` };
  }
  if (envelope.format !== BACKUP_FORMAT) {
    return { ok: false, erro: `Formato não reconhecido: esperado ${BACKUP_FORMAT}, exportado pela própria ferramenta.` };
  }
  if (!String(envelope.schemaVersion || '').startsWith('1.')) {
    return { ok: false, erro: `Versão de backup não suportada: ${String(envelope.schemaVersion || '(sem versão)')}.` };
  }
  const perfil = envelope.companyProfile;
  if (!perfil || typeof perfil !== 'object' || Array.isArray(perfil)) {
    return { ok: false, erro: 'Backup sem os dados da empresa (companyProfile).' };
  }
  if (envelope.checksumSha256 !== computeBackupChecksum(perfil)) {
    return { ok: false, erro: 'O código de conferência (checksum) não bate: o arquivo foi alterado ou está corrompido. Nada foi importado.' };
  }

  const empresa = {};
  for (const campo of COMPANY_TEXT) {
    if (perfil[campo] === undefined) continue;
    const v = texto(perfil[campo], campo === 'razaoSocial' || campo === 'nomeFantasia' ? 200 : 60);
    if (v === null) return { ok: false, erro: `Campo da empresa inválido no backup: ${campo}.` };
    empresa[campo] = campo === 'uf' ? v.slice(0, 2).toUpperCase() : v;
  }
  if (empresa.razaoSocial !== undefined && empresa.razaoSocial.trim().length < 2) {
    return { ok: false, erro: 'Razão social inválida no backup.' };
  }
  if (perfil.cnaes !== undefined) {
    if (!Array.isArray(perfil.cnaes) || perfil.cnaes.length > 50) return { ok: false, erro: 'Lista de CNAEs inválida no backup.' };
    empresa.cnaes = perfil.cnaes.map((c) => String(c).slice(0, 20)).join(',');
  }
  if (perfil.taxProfileJson !== undefined) {
    const v = texto(perfil.taxProfileJson, 20000);
    if (v === null) return { ok: false, erro: 'Perfil fiscal (taxProfileJson) inválido no backup.' };
    if (v) { try { JSON.parse(v); } catch { return { ok: false, erro: 'Perfil fiscal (taxProfileJson) não é JSON válido.' }; } }
    empresa.taxProfileJson = v;
  }
  if (perfil.accountingBasis !== undefined) empresa.regimeContabil = texto(perfil.accountingBasis, 30) || 'COMPETENCIA';
  empresa.simplesHibrido2027 = perfil.simplesHibrido2027 ? 1 : 0;
  empresa.isMeiCaminhoneiro = perfil.isMeiCaminhoneiro ? 1 : 0;

  const historico = perfil.historico12Meses ?? [];
  const simulacoes = perfil.simulacoesSalvas ?? [];
  const contratos = perfil.contratosSalvos ?? [];
  if (!Array.isArray(historico) || historico.length > MAX_REVENUES) return { ok: false, erro: 'Histórico de faturamento inválido ou grande demais no backup.' };
  if (!Array.isArray(simulacoes) || simulacoes.length > MAX_SIMULATIONS) return { ok: false, erro: 'Simulações inválidas ou demais no backup.' };
  if (!Array.isArray(contratos) || contratos.length > MAX_CONTRACTS) return { ok: false, erro: 'Contratos inválidos ou demais no backup.' };

  const receitas = [];
  const competencias = new Set();
  for (const r of historico) {
    if (!r || typeof r !== 'object') return { ok: false, erro: 'Linha de faturamento inválida no backup.' };
    const competencia = String(r.competencia || '').slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia)) return { ok: false, erro: `Competência inválida no backup: ${competencia || '(vazia)'}.` };
    if (competencias.has(competencia)) return { ok: false, erro: `Competência repetida no backup: ${competencia}.` };
    competencias.add(competencia);
    const linha = { competencia, regimeCompetencia: r.regimeCompetencia === 0 || r.regimeCompetencia === false ? 0 : 1, observacoes: texto(r.observacoes, 500) ?? '' };
    for (const campo of REVENUE_MONEY) {
      const v = dinheiro(r[campo]);
      if (v === null) return { ok: false, erro: `Valor inválido no faturamento de ${competencia} (${campo}).` };
      linha[campo] = v;
    }
    receitas.push(linha);
  }

  const sims = [];
  for (const s of simulacoes) {
    if (!s || typeof s !== 'object') return { ok: false, erro: 'Simulação inválida no backup.' };
    const ano = inteiro(s.transitionYear ?? 2027, 2020, 2100);
    const base = dinheiro(s.baseValue); const atual = dinheiro(s.currentTaxTotal, { negativo: true });
    const reforma = dinheiro(s.reformTaxTotal, { negativo: true }); const dif = dinheiro(s.differenceAmount, { negativo: true });
    if (ano === null || base === null || atual === null || reforma === null || dif === null) {
      return { ok: false, erro: 'Simulação com ano ou valores inválidos no backup.' };
    }
    sims.push({
      simulationType: texto(s.simulationType, 40) || 'COMPARATIVO',
      regime: texto(s.regime, 40) || 'SIMPLES_NACIONAL',
      operationType: texto(s.operationType, 40) || 'SERVICO',
      transitionYear: ano,
      ncm: texto(s.ncm, 20) ?? '', nbs: texto(s.nbs, 20) ?? '',
      cst: texto(s.cst, 20) ?? '', cClassTrib: texto(s.cClassTrib, 20) ?? '',
      baseValue: base, currentTaxTotal: atual, reformTaxTotal: reforma, differenceAmount: dif,
      summaryText: texto(s.summaryText, 1000) ?? '',
      createdAtEpochMillis: inteiro(s.createdAtEpochMillis, 0, 4102444800000) ?? Date.now()
    });
  }

  const conts = [];
  for (const c of contratos) {
    if (!c || typeof c !== 'object') return { ok: false, erro: 'Contrato inválido no backup.' };
    const campos = ['bdiOriginalPercent', 'bdiReequilibradoPercent', 'valorGlobalOriginal',
      'valorGlobalReequilibrado', 'impactoGlobalTributario', 'variacaoIndicePercent', 'valorGlobalComIndice'];
    const linha = {
      numeroContrato: texto(c.numeroContrato, 100) ?? '',
      orgaoContratante: texto(c.orgaoContratante, 200) ?? '',
      objeto: texto(c.objeto, 500) ?? '',
      indiceReajuste: texto(c.indiceReajuste, 20) || 'IPCA',
      createdAtEpochMillis: inteiro(c.createdAtEpochMillis, 0, 4102444800000) ?? Date.now()
    };
    for (const campo of campos) {
      const v = dinheiro(c[campo], { negativo: true });
      if (v === null) return { ok: false, erro: `Valor inválido em contrato do backup (${campo}).` };
      linha[campo] = v;
    }
    conts.push(linha);
  }

  return {
    ok: true,
    dados: { empresa, receitas, simulacoes: sims, contratos: conts },
    resumo: {
      razaoSocial: empresa.razaoSocial || perfil.razaoSocial || '',
      mesesFaturamento: receitas.length,
      simulacoes: sims.length,
      contratos: conts.length,
      exportedAtIso: texto(envelope.exportedAtIso, 40) || ''
    }
  };
}
