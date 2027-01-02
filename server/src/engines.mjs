import crypto from 'node:crypto';
import { FONTE_ATO_CONJUNTO_29_2026, aliquotaAgregada2027,
  cbsAplicavel2027, ibs2027, redutorComprasPublicas2027 } from './aliquotas-2027.mjs';
export { ALIQUOTAS_2027_ATO29, FONTE_ATO_CONJUNTO_29_2026 } from './aliquotas-2027.mjs';

export function toNum(v, fallback = 0) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

export function maxZero(n) {
  return Math.max(0, toNum(n, 0));
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, toNum(n, min)));
}

export function roundMoney(n) {
  const num = toNum(n, 0);
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function fmtMoney(n) {
  return roundMoney(n).toFixed(2);
}

export function formatBrl(n) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(roundMoney(n));
}

export function safeDivide(a, b) {
  const denom = toNum(b, 0);
  if (denom === 0) return 0;
  return toNum(a, 0) / denom;
}

// Centavos inteiros: toda soma monetaria final passa por aqui (sem float32/float solto).
export function toCents(n) { return Math.round(toNum(n, 0) * 100); }
export function fromCents(c) { return Math.round(c) / 100; }
export function sumMoney(...vals) { return fromCents(vals.reduce((a, v) => a + toCents(v), 0)); }

// D01: chave de vigencia do adiamento. Decisao monocratica (Toffoli, 21/12/2026,
// ADIs 8.053/8.071), ad referendum do Plenario (destaque de Dino; sem referendo
// ate 22/12/2026): jan-fev/2027 mantem o regime de 31/12/2026; CBS, novas
// aliquotas do IBS e Imposto Seletivo so de 01/03/2027. Para desligar (se o
// Plenario derrubar), basta aplicarAdiamentoStf2027=false ou a chave no JSON.
export const VIGENCIA_REFORMA = {
  inicioNovosTributos: '2027-03-01',
  adiamentoStf2027: true,
  fonte: 'STF, ADIs 8.053/8.071, homologacao de acordo em 21/12/2026 (ad referendum, sem referendo ate 22/12/2026)'
};
export function mesValido(mes) {
  const m = Math.round(toNum(mes, 0));
  return m >= 1 && m <= 12 ? m : null;
}
export function isJanFev2027(ano, mes, input = {}, rtcTables = null) {
  const chave = input.aplicarAdiamentoStf2027 ?? rtcTables?.vigencia?.adiamentoStf2027 ?? VIGENCIA_REFORMA.adiamentoStf2027;
  return chave !== false && Number(ano) === 2027 && [1, 2].includes(mesValido(mes));
}
export const AVISO_JAN_FEV_2027 =
  'Janeiro e fevereiro de 2027: mantido o regime vigente em 31/12/2026 (PIS/COFINS, IPI, ICMS e ISS); CBS, novas alíquotas do IBS e Imposto Seletivo só a partir de 01/03/2027, pela homologação de acordo nas ADIs 8.053/8.071 (21/12/2026), ainda sem referendo do Plenário do STF. Se o Plenário decidir diferente, este resultado muda.';

// Limite documental (Atos Conjuntos RFB/CGIBS nº 12, 15 e 27/2026 e Atos
// Técnicos Conjuntos nº 15, 16 e 17/2026): cálculo de carga não é emissão,
// validação de leiaute, split payment nem vencimento.
export const NOTA_LIMITE_DOCUMENTO_FISCAL_ATOS_12_15_27 =
  'Documento fiscal e recolhimento não são modelados aqui: não emite documento, não valida XML/leiaute e não usa a NT SE/CGNFS-e nº 008 v1.03 da NFS-e (Ato Técnico Conjunto nº 15/2026), a NT 2025.002-RTC v1.61 da NF-e modelo 55/NFC-e modelo 65 (Ato Técnico Conjunto nº 16/2026) nem os manuais/OpenAPI do split payment (Ato Técnico Conjunto nº 17/2026: Guia Introdutório 1.0.0, Manual de Integração e Documento OpenAPI 1.2.0, Manual de Operações, de Segurança e de Tempos 1.1.0). Também não cobre emissão, eventos ou cancelamento dos 18 documentos fiscais eletrônicos do Ato Conjunto RFB/CGIBS nº 12/2026 (208 artigos, da NF-e modelo 55 à NF-e ABI modelo 77, com DeRE). Pelo Ato Conjunto RFB/CGIBS nº 27/2026, que altera o Ato nº 4/2026, a obrigatoriedade de DF-e começa em 01/03/2027 nos fornecimentos de bens imateriais fora da lista da LC 116/2003 e sem incidência de ICMS, na cobrança de taxas e receitas pelo condomínio edilício, nas locações de bens móveis e nas locações, cessões onerosas e arrendamentos de bens imóveis (ressalvados os fornecimentos da alínea "d" do inciso III do art. 1º do Ato nº 4/2026 (serviços também sujeitos ao ISS, da lista da LC 116/2003, fora das alíneas "a" a "c", com data própria)) e para o Simples Nacional não optante pelo regime regular. O recolhimento transitório de janeiro a outubro de 2027 do Ato Conjunto RFB/CGIBS nº 15/2026 (saldo estimado e saldo a recolher, com prazos próprios) não é calculado: resultado de janeiro/fevereiro de 2027 é de carga/regime, não de vencimento nem de documento.';

// D05: teto do MEI por ano (LC 238/2026, arts. 1o, 2o e 10). O art. 3o condiciona
// a ampliacao a inclusao da renuncia na lei orcamentaria de 2027-2029: condicao
// declarada, nao confirmada ate 22/12/2026 (pergunta 11 do relatorio).
export function meiLimiteAnual(ano, { caminhoneiro = false } = {}) {
  if (caminhoneiro) return 251600; // valor preexistente, nao confirmado na LC 238/2026
  const a = Math.round(toNum(ano, 2026));
  if (a <= 2026) return 81000;
  if (a === 2027) return 110000;
  return 140000;
}
export const AVISO_CONDICAO_MEI =
  'Teto do MEI pela LC 238/2026 (R$ 110 mil em 2027 e R$ 140 mil de 2028), condicionado pelo art. 3º à inclusão da renúncia de receita na lei orçamentária de 2027 a 2029, ainda não confirmada em 22/12/2026.';
// D15: parcelas fixas do DAS-MEI (LC 214/2025, Anexo XXIII = Anexo VII da LC 123).
export function meiParcelasFixas(ano, mes = null) {
  const a = Math.round(toNum(ano, 2026));
  if (a <= 2026 || isJanFev2027(a, mes)) return { icms: 1, iss: 5, cbs: 0, ibs: 0 };
  if (a <= 2028) return { icms: 1, iss: 5, cbs: 0.994, ibs: 0.006 };
  if (a === 2029) return { icms: 0.9, iss: 4.5, cbs: 1, ibs: 0.2 };
  if (a === 2030) return { icms: 0.8, iss: 4, cbs: 1, ibs: 0.4 };
  if (a === 2031) return { icms: 0.7, iss: 3.5, cbs: 1, ibs: 0.6 };
  if (a === 2032) return { icms: 0.6, iss: 3, cbs: 1, ibs: 0.8 };
  return { icms: 0, iss: 0, cbs: 1, ibs: 2 };
}
// D23: nanoempreendedor = PF nao-MEI com receita anual inferior a 50% do teto
// do MEI do ano (LC 214/2025, art. 26, IV); transporte/entrega conta 25% (par. 10).
export function avaliarNanoempreendedor({ ano = 2027, receitaAnualPf = null, transporteEntregaApp = false, optouRegimeRegular = false } = {}) {
  const limite = meiLimiteAnual(ano) / 2;
  if (receitaAnualPf == null || receitaAnualPf === '') return { informado: false, limite, nano: null };
  const receitaConsiderada = roundMoney(maxZero(receitaAnualPf) * (transporteEntregaApp ? 0.25 : 1));
  return { informado: true, limite, receitaConsiderada, nano: receitaConsiderada < limite && !optouRegimeRegular };
}

// =========================================================================
// Tabelas oficiais do Simples Nacional (LC 123/2006, redação LC 155/2016)
// Portadas integralmente de CurrentTaxEngine.kt
// =========================================================================
export const SIMPLES_TABLES = {
  ANEXO_I: [
    { faixa: 1, limite: 180000, aliq: 4.0, deducao: 0, rep: { irpj: 0.055, csll: 0.035, cofins: 0.1274, pis: 0.0276, cpp: 0.415, icms: 0.34, iss: 0, ipi: 0 } },
    { faixa: 2, limite: 360000, aliq: 7.3, deducao: 5940, rep: { irpj: 0.055, csll: 0.035, cofins: 0.1274, pis: 0.0276, cpp: 0.415, icms: 0.34, iss: 0, ipi: 0 } },
    { faixa: 3, limite: 720000, aliq: 9.5, deducao: 13860, rep: { irpj: 0.055, csll: 0.035, cofins: 0.1274, pis: 0.0276, cpp: 0.42, icms: 0.335, iss: 0, ipi: 0 } },
    { faixa: 4, limite: 1800000, aliq: 10.7, deducao: 22500, rep: { irpj: 0.055, csll: 0.035, cofins: 0.1274, pis: 0.0276, cpp: 0.42, icms: 0.335, iss: 0, ipi: 0 } },
    { faixa: 5, limite: 3600000, aliq: 14.3, deducao: 87300, rep: { irpj: 0.055, csll: 0.035, cofins: 0.1274, pis: 0.0276, cpp: 0.42, icms: 0.335, iss: 0, ipi: 0 } },
    { faixa: 6, limite: 4800000, aliq: 19.0, deducao: 378000, rep: { irpj: 0.135, csll: 0.1, cofins: 0.2827, pis: 0.0613, cpp: 0.421, icms: 0, iss: 0, ipi: 0 } }
  ],
  ANEXO_II: [
    { faixa: 1, limite: 180000, aliq: 4.5, deducao: 0, rep: { irpj: 0.055, csll: 0.035, cofins: 0.1151, pis: 0.0249, cpp: 0.375, icms: 0.32, iss: 0, ipi: 0.075 } },
    { faixa: 2, limite: 360000, aliq: 7.8, deducao: 5940, rep: { irpj: 0.055, csll: 0.035, cofins: 0.1151, pis: 0.0249, cpp: 0.375, icms: 0.32, iss: 0, ipi: 0.075 } },
    { faixa: 3, limite: 720000, aliq: 10.0, deducao: 13860, rep: { irpj: 0.055, csll: 0.035, cofins: 0.1151, pis: 0.0249, cpp: 0.375, icms: 0.32, iss: 0, ipi: 0.075 } },
    { faixa: 4, limite: 1800000, aliq: 11.2, deducao: 22500, rep: { irpj: 0.055, csll: 0.035, cofins: 0.1151, pis: 0.0249, cpp: 0.375, icms: 0.32, iss: 0, ipi: 0.075 } },
    { faixa: 5, limite: 3600000, aliq: 14.7, deducao: 85500, rep: { irpj: 0.055, csll: 0.035, cofins: 0.1151, pis: 0.0249, cpp: 0.375, icms: 0.32, iss: 0, ipi: 0.075 } },
    { faixa: 6, limite: 4800000, aliq: 30.0, deducao: 720000, rep: { irpj: 0.085, csll: 0.075, cofins: 0.2096, pis: 0.0454, cpp: 0.235, icms: 0, iss: 0, ipi: 0.35 } }
  ],
  ANEXO_III: [
    { faixa: 1, limite: 180000, aliq: 6.0, deducao: 0, rep: { irpj: 0.04, csll: 0.035, cofins: 0.1282, pis: 0.0278, cpp: 0.434, icms: 0, iss: 0.335, ipi: 0 } },
    { faixa: 2, limite: 360000, aliq: 11.2, deducao: 9360, rep: { irpj: 0.04, csll: 0.035, cofins: 0.1405, pis: 0.0305, cpp: 0.434, icms: 0, iss: 0.32, ipi: 0 } },
    { faixa: 3, limite: 720000, aliq: 13.5, deducao: 17640, rep: { irpj: 0.04, csll: 0.035, cofins: 0.1364, pis: 0.0296, cpp: 0.434, icms: 0, iss: 0.325, ipi: 0 } },
    { faixa: 4, limite: 1800000, aliq: 16.0, deducao: 35640, rep: { irpj: 0.04, csll: 0.035, cofins: 0.1364, pis: 0.0296, cpp: 0.434, icms: 0, iss: 0.325, ipi: 0 } },
    { faixa: 5, limite: 3600000, aliq: 21.0, deducao: 125640, rep: { irpj: 0.04, csll: 0.035, cofins: 0.1282, pis: 0.0278, cpp: 0.434, icms: 0, iss: 0.335, ipi: 0 } },
    { faixa: 6, limite: 4800000, aliq: 33.0, deducao: 648000, rep: { irpj: 0.35, csll: 0.15, cofins: 0.1603, pis: 0.0347, cpp: 0.305, icms: 0, iss: 0, ipi: 0 } }
  ],
  ANEXO_IV: [
    { faixa: 1, limite: 180000, aliq: 4.5, deducao: 0, rep: { irpj: 0.188, csll: 0.152, cofins: 0.1767, pis: 0.0383, cpp: 0, icms: 0, iss: 0.445, ipi: 0 } },
    { faixa: 2, limite: 360000, aliq: 9.0, deducao: 8100, rep: { irpj: 0.198, csll: 0.152, cofins: 0.2055, pis: 0.0445, cpp: 0, icms: 0, iss: 0.4, ipi: 0 } },
    { faixa: 3, limite: 720000, aliq: 10.2, deducao: 12420, rep: { irpj: 0.208, csll: 0.152, cofins: 0.1973, pis: 0.0427, cpp: 0, icms: 0, iss: 0.4, ipi: 0 } },
    { faixa: 4, limite: 1800000, aliq: 14.0, deducao: 39780, rep: { irpj: 0.178, csll: 0.192, cofins: 0.189, pis: 0.041, cpp: 0, icms: 0, iss: 0.4, ipi: 0 } },
    { faixa: 5, limite: 3600000, aliq: 22.0, deducao: 183780, rep: { irpj: 0.188, csll: 0.192, cofins: 0.1808, pis: 0.0392, cpp: 0, icms: 0, iss: 0.4, ipi: 0 } },
    { faixa: 6, limite: 4800000, aliq: 33.0, deducao: 828000, rep: { irpj: 0.535, csll: 0.215, cofins: 0.2055, pis: 0.0445, cpp: 0, icms: 0, iss: 0, ipi: 0 } }
  ],
  ANEXO_V: [
    { faixa: 1, limite: 180000, aliq: 15.5, deducao: 0, rep: { irpj: 0.25, csll: 0.15, cofins: 0.141, pis: 0.0305, cpp: 0.2885, icms: 0, iss: 0.14, ipi: 0 } },
    { faixa: 2, limite: 360000, aliq: 18.0, deducao: 4500, rep: { irpj: 0.23, csll: 0.15, cofins: 0.141, pis: 0.0305, cpp: 0.2785, icms: 0, iss: 0.17, ipi: 0 } },
    { faixa: 3, limite: 720000, aliq: 19.5, deducao: 9900, rep: { irpj: 0.24, csll: 0.15, cofins: 0.1492, pis: 0.0323, cpp: 0.2385, icms: 0, iss: 0.19, ipi: 0 } },
    { faixa: 4, limite: 1800000, aliq: 20.5, deducao: 17100, rep: { irpj: 0.21, csll: 0.15, cofins: 0.1574, pis: 0.0341, cpp: 0.2385, icms: 0, iss: 0.21, ipi: 0 } },
    { faixa: 5, limite: 3600000, aliq: 23.0, deducao: 62100, rep: { irpj: 0.23, csll: 0.125, cofins: 0.141, pis: 0.0305, cpp: 0.2385, icms: 0, iss: 0.235, ipi: 0 } },
    { faixa: 6, limite: 4800000, aliq: 30.5, deducao: 540000, rep: { irpj: 0.35, csll: 0.155, cofins: 0.1644, pis: 0.0356, cpp: 0.295, icms: 0, iss: 0, ipi: 0 } }
  ]
};

// D14: 6a faixa cai 0,1 p.p. em 2027-2028 (LC 214/2025, Anexos XVIII-XXII);
// de 2029 volta ao valor anterior (divergencia entre fontes p/ Anexo I: adotado
// o retorno, leitura majoritaria; pergunta registrada no relatorio fiscal).
export const SIMPLES_FAIXA6_2027_2028 = { ANEXO_I: 18.9, ANEXO_II: 29.9, ANEXO_III: 32.9, ANEXO_IV: 32.9, ANEXO_V: 30.4 };
export function aliquotaNominalSimples(anexo, bracket, ano) {
  const a = Math.round(toNum(ano, 2026));
  if (bracket.faixa === 6 && (a === 2027 || a === 2028)) return SIMPLES_FAIXA6_2027_2028[anexo] ?? bracket.aliq;
  return bracket.aliq;
}
// D16: ISS efetivo maximo de 5% nos Anexos III/IV (nota dos anexos, LC 155/2016);
// o excesso e redistribuido aos tributos federais na proporcao da partilha.
export function reparticaoComTetoIss(anexo, rep, aliquotaEfetivaPercent) {
  if (!rep || !(rep.iss > 0) || !(aliquotaEfetivaPercent > 0)) return { rep, issEfetivoPercent: roundMoney((rep?.iss || 0) * aliquotaEfetivaPercent), tetoAplicado: false };
  const issEfetivo = rep.iss * aliquotaEfetivaPercent;
  if (issEfetivo <= 5) return { rep, issEfetivoPercent: roundMoney(issEfetivo), tetoAplicado: false };
  const shareIssTeto = 5 / aliquotaEfetivaPercent;
  const excesso = rep.iss - shareIssTeto;
  const federais = ['irpj', 'csll', 'cofins', 'pis', 'cpp', 'ipi'];
  const somaFed = federais.reduce((a, k) => a + (rep[k] || 0), 0);
  const novo = { ...rep, iss: shareIssTeto };
  for (const k of federais) novo[k] = (rep[k] || 0) + (somaFed > 0 ? excesso * ((rep[k] || 0) / somaFed) : 0);
  return { rep: novo, issEfetivoPercent: 5, tetoAplicado: true };
}

export function repartitionFor(anexo, faixa) {
  const table = SIMPLES_TABLES[anexo] || SIMPLES_TABLES.ANEXO_III;
  const idx = clamp(faixa, 1, table.length) - 1;
  return table[idx].rep;
}

export function calculateMei({
  salarioMinimo = 1621.0,
  tipoMei = 'COMERCIO_SERVICO',
  caminhoneiroIncluiIcms = true,
  caminhoneiroIncluiIss = true,
  ano = 2026,
  mes = null
} = {}) {
  const sm = maxZero(salarioMinimo) || 1621.0;
  const isCaminhoneiro = tipoMei === 'CAMINHONEIRO';
  const inssPercent = isCaminhoneiro ? 12.0 : 5.0;
  const inss = roundMoney((sm * inssPercent) / 100);
  // D15: parcelas fixas por ano (CBS/IBS fixos entram em 2027; jan-fev/2027 sem eles, D01).
  const fixas = meiParcelasFixas(ano, mes);
  const temIcms = tipoMei === 'COMERCIO' || tipoMei === 'INDUSTRIA' || tipoMei === 'COMERCIO_SERVICO' || (isCaminhoneiro && caminhoneiroIncluiIcms);
  const temIss = tipoMei === 'SERVICO' || tipoMei === 'COMERCIO_SERVICO' || (isCaminhoneiro && caminhoneiroIncluiIss);
  const icms = temIcms ? fixas.icms : 0;
  const iss = temIss ? fixas.iss : 0;
  // CBS/IBS fixos acompanham a atividade: comercio paga a parcela ligada ao ICMS,
  // servico a ligada ao ISS; misto paga uma so vez o par CBS+IBS (total do anexo).
  const cbs = temIcms || temIss ? fixas.cbs : 0;
  const ibs = temIcms || temIss ? fixas.ibs : 0;
  const totalDas = sumMoney(inss, icms, iss, cbs, ibs);
  return { tipoMei, ano: Math.round(toNum(ano, 2026)), mes: mesValido(mes), salarioMinimo: roundMoney(sm), inss, icms, iss, cbs, ibs, totalDas, limiteAnual: meiLimiteAnual(ano, { caminhoneiro: isCaminhoneiro }) };
}

export function calculateSimplesNacional({
  anexoDesejado = 'ANEXO_III',
  rbt12 = 0,
  faturamentoMes = 0,
  folhaSalarios12m = 0,
  sujeitoFatorR = false,
  ano = 2026
} = {}) {
  const fat = maxZero(faturamentoMes);
  const rbt = maxZero(rbt12); // sem RBT12 informado não se presume faturamento (nada de valor x 12)
  const fs12 = maxZero(folhaSalarios12m);
  const fatorR = safeDivide(fs12, rbt);
  const anexoEfetivo =
    sujeitoFatorR && (anexoDesejado === 'ANEXO_III' || anexoDesejado === 'ANEXO_V')
      ? fatorR >= 0.28
        ? 'ANEXO_III'
        : 'ANEXO_V'
      : anexoDesejado;
  const table = SIMPLES_TABLES[anexoEfetivo] || SIMPLES_TABLES.ANEXO_III;
  const bracket = table.find((b) => rbt <= b.limite) || table[table.length - 1];
  const aliqNominal = aliquotaNominalSimples(anexoEfetivo, bracket, ano);
  const aliquotaEfetivaPercent =
    rbt > 0 ? Math.max(0, ((rbt * (aliqNominal / 100) - bracket.deducao) / rbt) * 100) : aliqNominal;
  const { rep: repAjustada, issEfetivoPercent, tetoAplicado } = reparticaoComTetoIss(anexoEfetivo, bracket.rep, aliquotaEfetivaPercent);
  const das = roundMoney((fat * aliquotaEfetivaPercent) / 100);
  return {
    anexoDesejado,
    anexoEfetivo,
    faixa: bracket.faixa,
    rbt12: roundMoney(rbt),
    faturamentoMes: roundMoney(fat),
    fatorRPercent: roundMoney(fatorR * 100),
    aliquotaNominalPercent: aliqNominal,
    ano: Math.round(toNum(ano, 2026)),
    issEfetivoPercent,
    tetoIssAplicado: tetoAplicado,
    parcelaDeduzir: bracket.deducao,
    aliquotaEfetivaPercent: roundMoney(aliquotaEfetivaPercent),
    das,
    reparticao: repAjustada
  };
}

const SUL_SUDESTE_SEM_ES = new Set(['SP', 'RJ', 'MG', 'PR', 'SC', 'RS']);

export function resolveRegionalRates(input = {}, catalogs = null) {
  const states = catalogs?.estadosIcms?.estados || [];
  const municipalities = catalogs?.municipiosIssEs?.municipios || [];
  const ufOrigem = String(input.ufOrigem || '').toUpperCase();
  const ufDestino = String(input.ufDestino || ufOrigem).toUpperCase();
  const stateOrig = states.find((s) => s.uf === ufOrigem) || null;
  const stateDest = states.find((s) => s.uf === ufDestino) || stateOrig;
  // D12: municipio informado fora do catalogo NUNCA recebe lei/alíquota de outra
  // cidade. Sem alíquota declarada pelo usuario, issPercent fica null e quem
  // calcula servico deve pedir o dado (erro claro), nunca presumir.
  const municipioInformado = input.municipio ? String(input.municipio) : null;
  const mun =
    municipalities.find(
      (m) =>
        (input.municipioIbge && m.codigoIbge === input.municipioIbge) ||
        (municipioInformado && m.uf === ufOrigem && m.nome.toLowerCase() === municipioInformado.toLowerCase())
    ) || null;
  const municipioNaoCadastrado = Boolean(municipioInformado && !mun);

  const isInterestadual = Boolean(ufOrigem && ufDestino && ufOrigem !== ufDestino);
  const beneficioCatalogo = stateOrig?.beneficios?.find((b) => b.id === input.beneficioId) || null;
  // D08: COMPETE-ES atacado/INVEST so em saída interestadual; industria exige
  // setor compatível declarado. Beneficio recusado nao zera DIFAL (ver current).
  let beneficio = beneficioCatalogo;
  let beneficioRecusado = null;
  if (beneficioCatalogo) {
    const exigeInterestadual = ['COMPETE_ES_ATACADO', 'INVEST_ES_IMPORTACAO'].includes(beneficioCatalogo.id);
    if (exigeInterestadual && !isInterestadual) {
      beneficioRecusado = `${beneficioCatalogo.nome} recusado: o benefício vale para saídas interestaduais (Lei ES 10.568/2016, art. 5o); venda interna segue a alíquota interna.`;
      beneficio = null;
    } else if (beneficioCatalogo.id === 'COMPETE_ES_INDUSTRIA' && input.setorCompativelBeneficio !== true) {
      beneficioRecusado = `${beneficioCatalogo.nome} não aplicado: a carga varia por setor (ex.: metalmecânica, saídas internas) e o enquadramento setorial não foi confirmado. Confirme o setor compatível para aplicar.`;
      beneficio = null;
    }
  }
  const issOption = mun?.opcoes?.find((o) => o.id === input.issOptionId) || null;

  let icmsPercent = toNum(input.aliquotaIcmsPercent, stateOrig ? stateOrig.aliquotaInternaPercent + (stateOrig.fecopPercent || 0) : 17);
  let fecopPercent = stateOrig?.fecopPercent || 0;
  let icmsNote = null;

  if (beneficio) {
    icmsPercent = beneficio.aliquotaEfetivaPercent;
    icmsNote = `Benefício fiscal aplicado: ${beneficio.nome} (${beneficio.baseLegal}), em saída interestadual. O DIFAL do destino, quando devido, é calculado à parte pela alíquota interestadual, sem desconto do benefício da origem.`;
  } else if (stateOrig && isInterestadual) {
    if (input.isImportado) {
      icmsPercent = stateOrig.interestadualImportadoPercent ?? 4.0;
      icmsNote = `Operação interestadual com bem importado (${ufOrigem} -> ${ufDestino}): alíquota de ${icmsPercent}% (Res. Senado 13/2012).`;
    } else if (SUL_SUDESTE_SEM_ES.has(ufDestino)) {
      icmsPercent = stateOrig.interestadualSaidaSulSudestePercent ?? 12.0;
      icmsNote = `Saída interestadual ${ufOrigem} -> ${ufDestino}: alíquota de ${icmsPercent}% (${stateOrig.baseLegal}).`;
    } else {
      icmsPercent = stateOrig.interestadualSaidaOutrosPercent ?? 7.0;
      icmsNote = `Saída interestadual ${ufOrigem} -> ${ufDestino}: alíquota de ${icmsPercent}% (${stateOrig.baseLegal}).`;
    }
  } else if (stateOrig && input.aliquotaIcmsPercent == null) {
    icmsPercent = stateOrig.aliquotaInternaPercent + fecopPercent;
    icmsNote = fecopPercent > 0
      ? `ICMS interno ${stateOrig.uf}: ${stateOrig.aliquotaInternaPercent}% + ${fecopPercent}% FECP/FECOEP (${stateOrig.baseLegal}).`
      : `ICMS interno ${stateOrig.uf}: ${stateOrig.aliquotaInternaPercent}% (${stateOrig.baseLegal}).`;
  }
  if (beneficioRecusado) icmsNote = beneficioRecusado;

  let issPercent = null;
  let issNote = null;
  if (issOption) {
    issPercent = issOption.aliquotaPercent;
    issNote = `ISS ${mun.nome}/${mun.uf} - ${issOption.categoria}: ${issPercent}% (${mun.baseLegal}).`;
  } else if (input.aliquotaIssPercent != null && input.aliquotaIssPercent !== '') {
    issPercent = toNum(input.aliquotaIssPercent, 0);
    issNote = municipioNaoCadastrado
      ? `ISS de ${municipioInformado}/${ufOrigem}: município fora do catálogo; alíquota de ${issPercent}% declarada por você, sem citação de lei de outra cidade. Confira na lei municipal.`
      : `ISS: alíquota de ${issPercent}% declarada por você.`;
  } else if (mun) {
    issPercent = mun.aliquotaPadraoPercent;
    issNote = `ISS padrão ${mun.nome}/${mun.uf}: ${issPercent}% (${mun.baseLegal}).`;
  } else if (municipioNaoCadastrado) {
    issNote = `Município ${municipioInformado}/${ufOrigem} fora do catálogo de ISS: informe a alíquota do ISS da lei municipal para calcular. Nenhuma alíquota de outra cidade foi usada.`;
  } else if (!municipioInformado) {
    // Sem município nem alíquota: teto legal declarado (compatibilidade de API);
    // a tela sempre envia município/alíquota. Nunca é lei de outra cidade.
    issPercent = 5;
    issNote = 'Município e alíquota de ISS não informados: usado o teto legal de 5% como premissa declarada. Informe o município ou a alíquota para o valor real.';
  }

  return {
    ufOrigem,
    ufDestino,
    stateOrig,
    stateDest,
    municipality: mun,
    municipioInformado,
    municipioNaoCadastrado,
    isInterestadual,
    beneficio,
    beneficioRecusado,
    issOption,
    icmsPercent,
    issPercent,
    icmsNote,
    issNote
  };
}

// DIFAL na venda a consumidor final não contribuinte. A base é única e já inclui a alíquota
// interna do destino: LC 87/1996, art. 13, X e §§ 3º e 7º (redação da LC 190/2022), e
// Convênio ICMS 236/2021, cláusula segunda, § 1º. `base` é o preço com esse imposto incluído.
export function calculateDifal({ base = 0, aliqInterestadual = 12, aliqInternaDestino = 18 } = {}) {
  const v = maxZero(base);
  const inter = maxZero(aliqInterestadual) / 100;
  const dest = maxZero(aliqInternaDestino) / 100;
  if (v <= 0 || dest <= inter || dest >= 1) return 0;
  return roundMoney(v * (dest - inter));
}

// PF: IRPF mensal (tabela progressiva 2026, Lei 15.191/2025; redução da Lei
// 15.270/2025 até R$ 7.350) e INSS contribuinte individual 20% até o teto de
// 2026 (R$ 8.475,55, Portaria MPS/MF 13/2026). Sem deduções informadas, a base
// é o rendimento menos o INSS calculado (declarado na memória); livro-caixa,
// dependentes e desconto simplificado só se informados.
export function calcularIrpfInssPf({ rendimento = 0, deducoesInformadas = null, inssAliquotaPercent = 20, tetoInss = 8475.55, incluirInss = true } = {}) {
  const rend = maxZero(rendimento);
  const inss = incluirInss ? roundMoney(Math.min(rend, maxZero(tetoInss)) * clamp(inssAliquotaPercent, 0, 100) / 100) : 0;
  const deducoes = deducoesInformadas == null ? inss : maxZero(deducoesInformadas);
  const base = roundMoney(Math.max(0, rend - deducoes));
  const faixas = [[2428.8, 0, 0], [2826.65, 7.5, 182.16], [3751.05, 15, 394.16], [4664.68, 22.5, 675.49], [Infinity, 27.5, 908.73]];
  const [, aliq, ded] = faixas.find(([lim]) => base <= lim);
  let irpf = Math.max(0, base * aliq / 100 - ded);
  // Lei 15.270/2025: redução sobre o rendimento tributável mensal
  let reducao = 0;
  if (rend > 0 && rend <= 5000) reducao = Math.min(irpf, 312.89);
  else if (rend > 5000 && rend <= 7350) reducao = Math.min(irpf, Math.max(0, 978.62 - 0.133145 * rend));
  irpf = roundMoney(Math.max(0, irpf - reducao));
  return { inss, baseIrpf: base, aliquotaIrpfPercent: aliq, parcelaDeduzir: ded, reducaoLei15270: roundMoney(reducao), irpf, deducoesAplicadas: roundMoney(deducoes) };
}
// D04: tipo de entidade, art. 14 CTN e CEBAS são perguntas separadas.
export function avaliarEntidade(input = {}) {
  const tipo = input.tipoEntidade || (input.isCebas ? 'CEBAS_LEGADO' : null);
  const imuneArt9 = ['TEMPLO', 'PARTIDO_POLITICO', 'SINDICATO_TRABALHADORES', 'EDUCACAO_ASSISTENCIA_SOCIAL'].includes(tipo);
  const requisitosArt14 = input.requisitosArt14Ctn; // true/false/undefined
  const cebas = input.isCebas === true || tipo === 'CEBAS_LEGADO';
  const imuneCbsIbs = imuneArt9 && requisitosArt14 === true;
  return { tipo, imuneArt9, requisitosArt14, cebas, imuneCbsIbs,
    pendente: imuneArt9 && requisitosArt14 === undefined,
    isentaSemImunidade: tipo === 'ISENTA_OUTRA' || (!imuneArt9 && tipo != null && tipo !== 'CEBAS_LEGADO') };
}

export function calculateCurrentTax(input = {}, catalogs = null) {
  const regime = input.regime || 'SIMPLES_NACIONAL';
  const operationType = input.operationType || 'SERVICO';
  const baseMercadoria = operationType === 'SERVICO' ? 0 : maxZero(input.valorMercadoria);
  const baseServico = operationType === 'MERCADORIA' ? 0 : maxZero(input.valorServico);
  const faturamento = roundMoney(baseMercadoria + baseServico);
  const anoAtual = Math.round(toNum(input.ano ?? 2026, 2026));
  const mesAtual = mesValido(input.mes);
  if (toNum(input.valorMercadoria, 0) < 0 || toNum(input.valorServico, 0) < 0) {
    throw new Error('Valor da operação não pode ser negativo. Informe um valor maior ou igual a zero.');
  }
  const regional = resolveRegionalRates(input, catalogs);
  const observacoesLegais = [];
  const memoriaCalculo = [];
  if (baseServico > 0 && regional.issPercent == null && regime !== 'MEI' && regime !== 'IMUNE_ISENTA') {
    throw new Error(regional.issNote || 'Informe a alíquota do ISS do município para calcular o serviço.');
  }
  if (operationType !== 'SERVICO' && regional.icmsNote) observacoesLegais.push(regional.icmsNote);
  if (operationType !== 'MERCADORIA' && regional.issNote) observacoesLegais.push(regional.issNote);

  if (regime === 'PESSOA_FISICA') {
    const issDevido = roundMoney((baseServico * maxZero(regional.issPercent)) / 100);
    const iss = input.issRetidoNaFonte && issDevido > 0 ? 0 : issDevido;
    // QA R3-D3/D23: IRPF + INSS entram na conta (ou declaração explícita de
    // exclusão), e a habitualidade/limite de contribuinte é testada.
    const incluirIrpfInss = input.incluirIrpfInssPf !== false;
    const pf = incluirIrpfInss
      ? calcularIrpfInssPf({ rendimento: faturamento, deducoesInformadas: input.deducoesIrpfInformadas ?? null, inssAliquotaPercent: input.inssPfAliquotaPercent ?? 20, tetoInss: input.tetoInssPf ?? 8475.55 })
      : { inss: 0, irpf: 0, baseIrpf: 0, aliquotaIrpfPercent: 0, reducaoLei15270: 0, deducoesAplicadas: 0 };
    const nano = avaliarNanoempreendedor({ ano: anoAtual, receitaAnualPf: input.receitaAnualPf ?? null, transporteEntregaApp: Boolean(input.transporteEntregaApp), optouRegimeRegular: Boolean(input.optouRegimeRegularPf) });
    if (baseServico > 0) {
      memoriaCalculo.push({ label: 'ISS (autônomo)', formula: `${formatBrl(baseServico)} × ${regional.issPercent.toFixed(2).replace('.', ',')}%`, valor: issDevido });
    }
    if (input.issRetidoNaFonte && issDevido > 0) {
      memoriaCalculo.push({ label: 'Abatimento ISS retido na fonte', formula: 'Recolhido pelo tomador', valor: -issDevido });
      observacoesLegais.push(`ISS retido na fonte pelo tomador: ${formatBrl(issDevido)} devido na operação e abatido do ISS a recolher.`);
    }
    if (incluirIrpfInss) {
      memoriaCalculo.push(
        { label: 'INSS contribuinte individual (20% até o teto)', formula: `min(${formatBrl(faturamento)}, teto) × ${input.inssPfAliquotaPercent ?? 20}%`, valor: pf.inss },
        { label: `IRPF carnê-leão (${pf.aliquotaIrpfPercent}%)`, formula: `base ${formatBrl(pf.baseIrpf)} (rendimento − deduções de ${formatBrl(pf.deducoesAplicadas)})${pf.reducaoLei15270 > 0 ? `, redução Lei 15.270/2025 de ${formatBrl(pf.reducaoLei15270)}` : ''}`, valor: pf.irpf }
      );
      observacoesLegais.push('Pessoa física: IRPF pela tabela progressiva mensal de 2026 (Lei 15.191/2025) com a redução da Lei 15.270/2025, e INSS de contribuinte individual. Sem livro-caixa/dependentes informados, a única dedução aplicada é o INSS calculado; informe deduções para refinar. Quem recebe de PJ pode ter retenção na fonte em vez de carnê-leão.');
    } else {
      observacoesLegais.push('ATENÇÃO: IRPF e INSS da pessoa física foram EXCLUÍDOS desta conta por opção declarada; o total não é comparável ao de uma PJ.');
    }
    if (nano.informado) {
      observacoesLegais.push(nano.nano
        ? `Nanoempreendedor (LC 214/2025, art. 26, IV): receita considerada de ${formatBrl(nano.receitaConsiderada)} abaixo de ${formatBrl(nano.limite)} (50% do teto do MEI de ${anoAtual}); não é contribuinte de CBS/IBS, salvo opção.`
        : `Receita anual considerada de ${formatBrl(nano.receitaConsiderada)} atinge/supera ${formatBrl(nano.limite)}: não é nanoempreendedor; CBS/IBS incidem se houver habitualidade (art. 26 c/c art. 21 da LC 214/2025).`);
    } else {
      observacoesLegais.push('Receita anual da pessoa física não informada: não foi possível testar o nanoempreendedor (limite de 50% do teto do MEI) nem a habitualidade. Informe a receita do ano para saber se CBS/IBS incidem.');
    }
    const totalPf = sumMoney(iss, pf.irpf, pf.inss);
    return {
      faturamentoTotal: faturamento, ano: anoAtual, mes: mesAtual,
      pis: 0, cofins: 0, ipi: 0, icms: 0, difal: 0, iss, issDevido,
      irpj: 0, irpjAdicional: 0, csll: 0, irpf: pf.irpf, inssPf: pf.inss, pfDetails: { ...pf, nano },
      dasSimples: 0, cppAnexoIv: 0, totalTributos: totalPf,
      cargaEfetivaPercent: roundMoney(safeDivide(totalPf * 100, faturamento)),
      simplesDetails: null, observacoesLegais, memoriaCalculo
    };
  }

  if (regime === 'MEI') {
    const tipoMei =
      input.meiTipo ||
      (operationType === 'MERCADORIA'
        ? 'COMERCIO'
        : operationType === 'SERVICO'
          ? 'SERVICO'
          : 'COMERCIO_SERVICO');
    const mei = calculateMei({
      salarioMinimo: input.salarioMinimoMei ?? 1621.0,
      tipoMei,
      caminhoneiroIncluiIcms: operationType !== 'SERVICO',
      caminhoneiroIncluiIss: operationType !== 'MERCADORIA',
      ano: anoAtual, mes: mesAtual
    });
    const inssPct = mei.tipoMei === 'CAMINHONEIRO' ? 12 : 5;
    memoriaCalculo.push({
      label: `INSS MEI (${inssPct}%)`,
      formula: `${formatBrl(mei.salarioMinimo)} × ${inssPct}%`,
      valor: mei.inss
    });
    if (mei.icms > 0) memoriaCalculo.push({ label: 'ICMS fixo MEI', formula: 'Atividade de comércio/indústria', valor: mei.icms });
    if (mei.iss > 0) memoriaCalculo.push({ label: 'ISS fixo MEI', formula: 'Atividade de serviço', valor: mei.iss });
    if (mei.cbs > 0) memoriaCalculo.push({ label: 'CBS fixa MEI', formula: `Parcela fixa de ${anoAtual} (LC 214/2025, Anexo XXIII)`, valor: mei.cbs });
    if (mei.ibs > 0) memoriaCalculo.push({ label: 'IBS fixo MEI', formula: `Parcela fixa de ${anoAtual} (LC 214/2025, Anexo XXIII)`, valor: mei.ibs });
    const meiObs = [`MEI (SIMEI) em ${anoAtual}: DAS fixo mensal de ${formatBrl(mei.totalDas)}, teto anual de ${formatBrl(mei.limiteAnual)}.`, AVISO_CONDICAO_MEI];
    if (isJanFev2027(anoAtual, mesAtual)) meiObs.push(AVISO_JAN_FEV_2027);
    const limiteMeiMensal = roundMoney(mei.limiteAnual / 12);
    if (faturamento > limiteMeiMensal) {
      meiObs.push(
        `Atenção: faturamento mensal de ${formatBrl(faturamento)} excede a média mensal do limite do MEI (${formatBrl(limiteMeiMensal)}/mês).`
      );
    }
    return {
      faturamentoTotal: faturamento,
      pis: 0,
      cofins: 0,
      ipi: 0,
      icms: 0,
      difal: 0,
      iss: 0,
      irpj: 0,
      irpjAdicional: 0,
      csll: 0,
      dasSimples: mei.totalDas,
      cppAnexoIv: 0,
      totalTributos: mei.totalDas,
      cargaEfetivaPercent: roundMoney(safeDivide(mei.totalDas * 100, faturamento)),
      simplesDetails: null,
      meiDetails: mei,
      observacoesLegais: meiObs,
      memoriaCalculo
    };
  }

  if (regime === 'SIMPLES_NACIONAL') {
    // D1: Se operação for exclusivamente MERCADORIA e anexo informado for de serviço (III/IV/V), força Anexo I (Comércio)
    const rawAnexo = input.anexoSimples;
    const anexo =
      operationType === 'MERCADORIA' && (!rawAnexo || rawAnexo === 'ANEXO_III' || rawAnexo === 'ANEXO_IV' || rawAnexo === 'ANEXO_V')
        ? 'ANEXO_I'
        : operationType === 'SERVICO' && (!rawAnexo || rawAnexo === 'ANEXO_I' || rawAnexo === 'ANEXO_II')
          ? 'ANEXO_III'
          : rawAnexo || (operationType === 'SERVICO' ? 'ANEXO_III' : 'ANEXO_I');
    const simples = calculateSimplesNacional({
      anexoDesejado: anexo,
      rbt12: input.rbt12 ?? 0, // ausência de RBT12 nunca vira estimativa silenciosa
      faturamentoMes: faturamento,
      folhaSalarios12m: input.folhaSalarios12m ?? 0,
      sujeitoFatorR: Boolean(input.sujeitoFatorR),
      ano: anoAtual
    });
    if (simples.rbt12 > 4800000) {
      observacoesLegais.push(
        `Alerta de inelegibilidade: RBT12 de ${formatBrl(simples.rbt12)} supera o teto legal do Simples Nacional (R$ 4.800.000,00 — LC 123/2006, art. 3º).`
      );
    }
    const sublimiteEstadual = maxZero(input.sublimiteEstadual ?? 3600000);
    const excedeuSublimite = simples.rbt12 > sublimiteEstadual;
    const folhaMensal = maxZero(input.folhaSalariosMensal || (input.folhaSalarios12m ? input.folhaSalarios12m / 12 : 0));
    const cppRate = maxZero(input.aliquotaCppPatronalPercent ?? 20);
    const cppAnexoIv =
      simples.anexoEfetivo === 'ANEXO_IV' ? roundMoney((folhaMensal * cppRate) / 100) : 0;

    // Segregação de ICMS/ISS fora do DAS quando acima do sublimite (LC 123/2006, art. 19 e 20)
    const shareIcms = simples.reparticao.icms || 0;
    const shareIss = simples.reparticao.iss || 0;
    const dasSemSublimite = excedeuSublimite
      ? roundMoney(simples.das * Math.max(0, 1 - shareIcms - shareIss))
      : simples.das;
    const icmsForaDas =
      excedeuSublimite && baseMercadoria > 0
        ? roundMoney((baseMercadoria * maxZero(regional.icmsPercent)) / 100)
        : 0;
    const issForaDas =
      excedeuSublimite && baseServico > 0
        ? roundMoney((baseServico * maxZero(regional.issPercent)) / 100)
        : 0;

    const totalTributos = roundMoney(dasSemSublimite + icmsForaDas + issForaDas + cppAnexoIv);
    const partilhaDas = {
      irpj: roundMoney(dasSemSublimite * simples.reparticao.irpj),
      csll: roundMoney(dasSemSublimite * simples.reparticao.csll),
      cofins: roundMoney(dasSemSublimite * simples.reparticao.cofins),
      pis: roundMoney(dasSemSublimite * simples.reparticao.pis),
      cpp: roundMoney(dasSemSublimite * simples.reparticao.cpp),
      icms: excedeuSublimite ? 0 : roundMoney(dasSemSublimite * shareIcms),
      iss: excedeuSublimite ? 0 : roundMoney(dasSemSublimite * shareIss),
      ipi: roundMoney(dasSemSublimite * simples.reparticao.ipi),
      // De 2027 a fatia de PIS/COFINS da guia vira CBS e a de ICMS/ISS vira IBS
      // gradualmente; os valores acima mantêm os nomes antigos por compatibilidade.
      cbsNaGuia: anoAtual >= 2027 ? roundMoney(dasSemSublimite * (simples.reparticao.pis + simples.reparticao.cofins)) : 0,
      ibsNaGuia: 0
    };

    memoriaCalculo.push(
      {
        label: `Alíquota efetiva (${simples.anexoEfetivo.replace('_', ' ')} — Faixa ${simples.faixa})`,
        formula: `(${formatBrl(simples.rbt12)} × ${simples.aliquotaNominalPercent.toFixed(2).replace('.', ',')}% − ${formatBrl(simples.parcelaDeduzir)}) ÷ ${formatBrl(simples.rbt12)} = ${simples.aliquotaEfetivaPercent.toFixed(2).replace('.', ',')}%`,
        valor: simples.aliquotaEfetivaPercent,
        isPercent: true
      },
      {
        label: excedeuSublimite ? 'DAS federal (sem ICMS/ISS)' : 'DAS do mês (tributos unificados)',
        formula: excedeuSublimite
          ? `${formatBrl(simples.das)} × (1 − ${roundMoney((shareIcms + shareIss) * 100)}%)`
          : `${formatBrl(faturamento)} × ${simples.aliquotaEfetivaPercent.toFixed(2).replace('.', ',')}%`,
        valor: dasSemSublimite
      }
    );
    if (icmsForaDas > 0) {
      memoriaCalculo.push({
        label: `ICMS fora do DAS (${regional.ufOrigem || 'UF'})`,
        formula: `${formatBrl(baseMercadoria)} × ${regional.icmsPercent.toFixed(2).replace('.', ',')}%`,
        valor: icmsForaDas
      });
    }
    if (issForaDas > 0) {
      memoriaCalculo.push({
        label: `ISS fora do DAS (${regional.municipality?.nome || regional.ufOrigem || 'Município'})`,
        formula: `${formatBrl(baseServico)} × ${regional.issPercent.toFixed(2).replace('.', ',')}%`,
        valor: issForaDas
      });
    }
    if (cppAnexoIv > 0) {
      memoriaCalculo.push({
        label: `CPP Patronal (Anexo IV fora do DAS)`,
        formula: `${formatBrl(folhaMensal)} × ${cppRate}%`,
        valor: cppAnexoIv
      });
    }
    if (excedeuSublimite) {
      observacoesLegais.push(
        `RBT12 acima do sublimite estadual de ${formatBrl(sublimiteEstadual)}: ICMS e ISS apurados fora do DAS (LC 123/2006, art. 19/20).`
      );
    }
    if (simples.tetoIssAplicado) observacoesLegais.push('ISS efetivo limitado a 5% na partilha do DAS (nota dos Anexos III/IV); o excesso foi redistribuído aos tributos federais.');
    if (simples.faixa === 6 && (anoAtual === 2027 || anoAtual === 2028)) observacoesLegais.push(`6ª faixa de ${anoAtual}: alíquota nominal de ${simples.aliquotaNominalPercent}% (LC 214/2025, Anexos XVIII-XXII), 0,1 p.p. abaixo da tabela anterior.`);
    if (simples.anexoEfetivo === 'ANEXO_IV' && folhaMensal <= 0) observacoesLegais.push('Anexo IV sem folha informada: a CPP patronal fora do DAS ficou em R$ 0,00 por falta do dado, não por isenção.');
    return {
      faturamentoTotal: faturamento,
      // No Simples Nacional os tributos unificados estão em dasSimples (nunca duplicados em pis/cofins/icms/iss)
      pis: 0,
      cofins: 0,
      ipi: 0,
      icms: icmsForaDas,
      difal: 0,
      iss: issForaDas,
      irpj: 0,
      irpjAdicional: 0,
      csll: 0,
      dasSimples: dasSemSublimite,
      cppAnexoIv,
      totalTributos,
      cargaEfetivaPercent: roundMoney(safeDivide(totalTributos * 100, faturamento)),
      simplesDetails: { ...simples, excedeuSublimite, icmsForaDas, issForaDas, partilhaDas },
      regionalApplied: {
        ufOrigem: regional.ufOrigem,
        ufDestino: regional.ufDestino,
        municipio: regional.municipality?.nome || null,
        icmsPercent: regional.icmsPercent,
        issPercent: regional.issPercent,
        isInterestadual: regional.isInterestadual,
        beneficio: regional.beneficio?.nome || null
      },
      observacoesLegais,
      memoriaCalculo
    };
  }

  if (regime === 'IMUNE_ISENTA') {
    const folha = maxZero(input.folhaSalariosMensal);
    const ent = avaliarEntidade(input);
    // CEBAS trata das contribuições sobre a folha; imunidade de CBS/IBS é do
    // art. 9º da LC 214/2025 + art. 14 do CTN. São efeitos distintos (D04).
    const pisFolha = ent.cebas ? 0 : roundMoney(folha * 0.01);
    const cpp = ent.cebas ? 0 : roundMoney((folha * maxZero(input.aliquotaCppPatronalPercent ?? 20)) / 100);
    const total = sumMoney(pisFolha, cpp);
    if (folha > 0 && !ent.cebas) {
      memoriaCalculo.push(
        { label: 'PIS sobre folha (1%)', formula: `${formatBrl(folha)} × 1%`, valor: pisFolha },
        { label: 'CPP patronal', formula: `${formatBrl(folha)} × ${maxZero(input.aliquotaCppPatronalPercent ?? 20)}%`, valor: cpp }
      );
    } else {
      memoriaCalculo.push({ label: ent.cebas ? 'CEBAS: sem PIS-folha/CPP' : 'Folha não informada', formula: ent.cebas ? 'Isenção das contribuições sobre a folha' : 'PIS-folha e CPP em R$ 0,00 por falta do dado', valor: 0 });
    }
    if (ent.imuneCbsIbs) observacoesLegais.push('Entidade do art. 9º da LC 214/2025 com requisitos do art. 14 do CTN declarados: imune de CBS/IBS mesmo sem CEBAS. O CEBAS, se houver, trata das contribuições sobre a folha.');
    else if (ent.pendente) observacoesLegais.push('Tipo de entidade do art. 9º informado, mas os requisitos do art. 14 do CTN não foram confirmados: a imunidade de CBS/IBS NÃO foi aplicada. Confirme os requisitos para aplicar.');
    else if (ent.isentaSemImunidade) observacoesLegais.push('Entidade isenta fora da lista do art. 9º da LC 214/2025: isenção de IRPJ/CSLL não afasta CBS/IBS sobre fornecimentos tributados (contribuições de associados podem ter tratamento próprio, não modelado).');
    else if (!ent.tipo) observacoesLegais.push('Tipo de entidade não informado: não foi possível decidir imunidade (art. 9º + art. 14 CTN) versus isenção. Informe tipo, art. 14 e CEBAS separadamente.');
    if (!ent.cebas) observacoesLegais.push('Sem CEBAS: PIS de 1% sobre a folha e CPP patronal mantidos (se a folha foi informada).');
    return {
      faturamentoTotal: faturamento, ano: anoAtual, mes: mesAtual,
      pis: pisFolha, cofins: 0, ipi: 0, icms: 0, difal: 0, iss: 0,
      irpj: 0, irpjAdicional: 0, csll: 0, dasSimples: 0, cppAnexoIv: cpp,
      entidade: ent, totalTributos: total,
      cargaEfetivaPercent: roundMoney(safeDivide(total * 100, faturamento)),
      simplesDetails: null, observacoesLegais, memoriaCalculo
    };
  }

  // Lucro Presumido ou Lucro Real
  const isReal = regime === 'LUCRO_REAL';
  const isExportacao = input.exportacaoImune === true || input.isExportacaoImune === true;
  const icmsBruto = isExportacao ? 0 : roundMoney((baseMercadoria * maxZero(regional.icmsPercent)) / 100);
  // QA R3-D5: crédito de ICMS dos insumos vale nos dois regimes quando informado
  // (valor direto ou insumos × alíquota de crédito declarada); nunca presumido.
  const creditosIcmsInformados = input.creditosIcms != null && input.creditosIcms !== ''
    ? maxZero(input.creditosIcms)
    : (input.aliquotaCreditoIcmsInsumosPercent != null && input.insumosCreditaveis != null
        ? roundMoney(maxZero(input.insumosCreditaveis) * maxZero(input.aliquotaCreditoIcmsInsumosPercent) / 100)
        : 0);
  const creditosIcms = Math.min(icmsBruto, creditosIcmsInformados);
  const saldoCredorIcms = roundMoney(Math.max(0, creditosIcmsInformados - icmsBruto));
  const icms = roundMoney(Math.max(0, icmsBruto - creditosIcms));
  const issDevido = isExportacao ? 0 : roundMoney((baseServico * maxZero(regional.issPercent)) / 100);
  const iss = input.issRetidoNaFonte && issDevido > 0 ? 0 : issDevido;
  const ipi = isExportacao ? 0 : roundMoney((baseMercadoria * maxZero(input.aliquotaIpiPercent ?? 0)) / 100);

  // D08: benefício da origem não apaga o DIFAL; a parcela do destino usa a
  // alíquota interestadual cheia (12% na saída do ES), não a carga do benefício.
  const aliqInterDifal = input.isImportado
    ? (regional.stateOrig?.interestadualImportadoPercent ?? 4)
    : SUL_SUDESTE_SEM_ES.has(regional.ufDestino)
      ? (regional.stateOrig?.interestadualSaidaSulSudestePercent ?? 12)
      : (regional.stateOrig?.interestadualSaidaOutrosPercent ?? 7);
  const destAliq = regional.stateDest ? regional.stateDest.aliquotaInternaPercent + (regional.stateDest.fecopPercent || 0) : 0;
  const difal = (!isExportacao && baseMercadoria > 0 && regional.isInterestadual && input.consumidorFinalNaoContribuinte && regional.stateDest)
    ? calculateDifal({ base: baseMercadoria, aliqInterestadual: aliqInterDifal, aliqInternaDestino: destAliq })
    : 0;

  // D25: DIFAL fora da base de PIS/COFINS (STJ, Tema 1.372). ICMS fora (Tema 69).
  // ISS fora só se declarado (Tema 118, modulação pendente — pergunta 2).
  const excluirIcms = input.excluirIcmsBasePisCofins !== false;
  const excluirIss = input.excluirIssBasePisCofins === true;
  const deducaoIcmsBase = excluirIcms ? icmsBruto : 0;
  const deducaoDifalBase = difal;
  const deducaoIssBase = excluirIss ? issDevido : 0;
  const basePisCofins = isExportacao ? 0 : roundMoney(Math.max(0, faturamento - deducaoIcmsBase - deducaoDifalBase - deducaoIssBase));

  const pisRate = isReal ? 1.65 : 0.65;
  const cofinsRate = isReal ? 7.6 : 3.0;
  const hasExplicitCredPisCofins = input.creditosPisCofins !== undefined && input.creditosPisCofins !== null && input.creditosPisCofins !== '';
  const pisCofinsBruto = roundMoney((basePisCofins * (pisRate + cofinsRate)) / 100);
  let pis = 0; let cofins = 0; let creditoPisCofinsAplicado = 0; let creditoPisCofinsBruto = 0;
  if (isReal && hasExplicitCredPisCofins) {
    creditoPisCofinsBruto = maxZero(input.creditosPisCofins);
    creditoPisCofinsAplicado = Math.min(pisCofinsBruto, creditoPisCofinsBruto);
    const pisCofinsLiq = roundMoney(pisCofinsBruto - creditoPisCofinsAplicado);
    pis = roundMoney(pisCofinsLiq * (pisRate / (pisRate + cofinsRate)));
    cofins = roundMoney(pisCofinsLiq - pis);
  } else {
    const baseCred = isReal ? maxZero(input.insumosCreditaveis) : 0;
    creditoPisCofinsBruto = roundMoney((baseCred * (pisRate + cofinsRate)) / 100);
    creditoPisCofinsAplicado = Math.min(pisCofinsBruto, creditoPisCofinsBruto);
    const pisBruto = roundMoney((basePisCofins * pisRate) / 100);
    const cofinsBruto = roundMoney((basePisCofins * cofinsRate) / 100);
    pis = roundMoney(Math.max(0, pisBruto - (baseCred * pisRate) / 100));
    cofins = roundMoney(Math.max(0, cofinsBruto - (baseCred * cofinsRate) / 100));
    // Ajuste de centavo para a memória fechar: pis+cofins = bruto − crédito aplicado
    const esperado = roundMoney(pisCofinsBruto - creditoPisCofinsAplicado);
    if (roundMoney(pis + cofins) !== esperado) cofins = roundMoney(Math.max(0, esperado - pis));
  }
  const saldoCredorPisCofins = roundMoney(Math.max(0, creditoPisCofinsBruto - pisCofinsBruto));
  if (maxZero(input.insumosCreditaveis) > faturamento && faturamento > 0) {
    observacoesLegais.push(`Insumos creditáveis informados (${formatBrl(maxZero(input.insumosCreditaveis))}) maiores que o faturamento (${formatBrl(faturamento)}): crédito limitado ao débito do mês e saldo credor declarado na memória, sem zerar silenciosamente.`);
  }

  // Memória que fecha (QA R3-D4/D6): cada linha mostra bruto − crédito = líquido.
  if (deducaoIcmsBase > 0 || deducaoDifalBase > 0 || deducaoIssBase > 0) {
    memoriaCalculo.push({
      label: 'Base de PIS/COFINS', tipo: 'base',
      formula: `${formatBrl(faturamento)}${deducaoIcmsBase ? ` − ICMS ${formatBrl(deducaoIcmsBase)} (Tema 69)` : ''}${deducaoDifalBase ? ` − DIFAL ${formatBrl(deducaoDifalBase)} (Tema 1.372 STJ)` : ''}${deducaoIssBase ? ` − ISS ${formatBrl(deducaoIssBase)} (Tema 118, declarado)` : ''} = ${formatBrl(basePisCofins)}`,
      valor: basePisCofins
    });
  }
  memoriaCalculo.push(
    { label: `PIS (${pisRate.toFixed(2).replace('.', ',')}%)`, formula: `${formatBrl(basePisCofins)} × ${pisRate.toFixed(2).replace('.', ',')}% = ${formatBrl(roundMoney(basePisCofins * pisRate / 100))}${creditoPisCofinsAplicado > 0 ? `, parte do crédito total de ${formatBrl(creditoPisCofinsAplicado)}` : ''} → ${formatBrl(pis)}`, valor: pis },
    { label: `COFINS (${cofinsRate.toFixed(2).replace('.', ',')}%)`, formula: `${formatBrl(basePisCofins)} × ${cofinsRate.toFixed(2).replace('.', ',')}% = ${formatBrl(roundMoney(basePisCofins * cofinsRate / 100))}${creditoPisCofinsAplicado > 0 ? `, parte do crédito total de ${formatBrl(creditoPisCofinsAplicado)}` : ''} → ${formatBrl(cofins)}`, valor: cofins }
  );
  if (creditoPisCofinsBruto > 0) memoriaCalculo.push({ label: 'Crédito PIS/COFINS aplicado (já abatido nas linhas acima)', tipo: 'info', formula: `min(crédito ${formatBrl(creditoPisCofinsBruto)}, débito ${formatBrl(pisCofinsBruto)})${saldoCredorPisCofins > 0 ? `; saldo credor de ${formatBrl(saldoCredorPisCofins)} para compensar depois` : ''}`, valor: -creditoPisCofinsAplicado });
  if (baseMercadoria > 0) {
    memoriaCalculo.push({
      label: `ICMS (${regional.ufOrigem || 'UF'}${regional.isInterestadual ? ` → ${regional.ufDestino}` : ''})`,
      formula: isExportacao ? 'Exportação imune de ICMS' : `${formatBrl(baseMercadoria)} × ${regional.icmsPercent.toFixed(2).replace('.', ',')}% = ${formatBrl(icmsBruto)}${creditosIcmsInformados > 0 ? ` − crédito de insumos ${formatBrl(creditosIcms)}${saldoCredorIcms > 0 ? ` (saldo credor de ${formatBrl(saldoCredorIcms)})` : ''}` : ''} = ${formatBrl(icms)}`,
      valor: icms
    });
  }
  if (difal > 0) {
    memoriaCalculo.push({ label: `DIFAL ${regional.stateDest.uf} (base única)`, formula: `${formatBrl(baseMercadoria)} × (${destAliq}% − ${aliqInterDifal}%)`, valor: difal });
    observacoesLegais.push(`DIFAL ${regional.stateDest.uf}: ${formatBrl(difal)} em base única (LC 87/1996, art. 13, X e §§ 3º e 7º; Convênio ICMS 236/2021), presumindo preço com o ICMS do destino incluído.${regional.beneficio ? ' O benefício da origem não reduz esta parcela.' : ''} O DIFAL ficou fora da base de PIS/COFINS (STJ, Tema 1.372).`);
  }
  if (baseServico > 0) {
    memoriaCalculo.push({
      label: `ISS (${regional.municipality?.nome || regional.municipioInformado || regional.ufOrigem || 'Município'})`,
      formula: isExportacao ? 'Exportação de serviço: ISS não incide (LC 116/2003, art. 2º, I, se resultado no exterior)' : input.issRetidoNaFonte ? `${formatBrl(issDevido)} devido, retido na fonte pelo tomador` : `${formatBrl(baseServico)} × ${regional.issPercent.toFixed(2).replace('.', ',')}%`,
      valor: iss
    });
  }
  if (ipi > 0) memoriaCalculo.push({ label: `IPI (${maxZero(input.aliquotaIpiPercent)}%)`, formula: `${formatBrl(baseMercadoria)} × ${maxZero(input.aliquotaIpiPercent)}%`, valor: ipi });
  if (isExportacao) observacoesLegais.push('Exportação: imunidade/não incidência dos tributos sobre consumo (ICMS, ISS, PIS, COFINS, IPI); IRPJ e CSLL continuam devidos sobre o lucro/receita presumida.');

  // IRPJ/CSLL
  let baseIrpj = 0; let baseCsll = 0; let acrescimoPresuncao = null;
  if (isReal) {
    const lair = toNum(input.lairMensal ?? 0, 0);
    if (input.lairMensal == null) observacoesLegais.push('Lucro Real sem LAIR informado: IRPJ/CSLL em R$ 0,00 por falta do dado, não por prejuízo presumido.');
    if (lair > 0) {
      const lim30 = roundMoney(lair * 0.3);
      const compIrpj = Math.min(lim30, maxZero(input.prejuizoFiscalCompensavel));
      const compCsll = Math.min(lim30, maxZero(input.baseNegativaCsllCompensavel));
      baseIrpj = roundMoney(Math.max(0, lair - compIrpj));
      baseCsll = roundMoney(Math.max(0, lair - compCsll));
      memoriaCalculo.push({ label: 'Base IRPJ (LAIR − compensação, trava 30%)', tipo: 'base', formula: `${formatBrl(lair)} − ${formatBrl(compIrpj)} = ${formatBrl(baseIrpj)}`, valor: baseIrpj });
      memoriaCalculo.push({ label: 'Base CSLL (LAIR − compensação, trava 30%)', tipo: 'base', formula: `${formatBrl(lair)} − ${formatBrl(compCsll)} = ${formatBrl(baseCsll)}`, valor: baseCsll });
    } else if (lair < 0) {
      observacoesLegais.push(`LAIR negativo de ${formatBrl(lair)}: sem IRPJ/CSLL no mês; o prejuízo pode compensar lucros futuros com trava de 30%.`);
    }
  } else {
    const presIrpjMerc = maxZero(input.presuncaoIrpjMercPercent ?? input.presuncaoIrpjPercent ?? 8);
    const presIrpjServ = maxZero(input.presuncaoIrpjServPercent ?? input.presuncaoIrpjPercent ?? 32);
    const presCsllMerc = maxZero(input.presuncaoCsllMercPercent ?? input.presuncaoCsllPercent ?? 12);
    const presCsllServ = maxZero(input.presuncaoCsllServPercent ?? input.presuncaoCsllPercent ?? 32);
    baseIrpj = roundMoney((baseMercadoria * presIrpjMerc) / 100 + (baseServico * presIrpjServ) / 100);
    baseCsll = roundMoney((baseMercadoria * presCsllMerc) / 100 + (baseServico * presCsllServ) / 100);
    // D06: acréscimo na presunção sobre o excedente de R$ 5 mi/ano (R$ 1,25 mi/
    // trimestre). 2026: +10% (IRPJ de jan, CSLL de abr — LC 224/2025).
    // 2027: +20% (IRPJ de jan, CSLL de mar — LC 239/2026, art. 15).
    const receitaTrimInformada = input.receitaBrutaTrimestre != null && input.receitaBrutaTrimestre !== '';
    const receitaTrimestre = receitaTrimInformada ? maxZero(input.receitaBrutaTrimestre) : roundMoney(faturamento * 3);
    const excedenteTrimestre = Math.max(0, receitaTrimestre - 1250000);
    const mesRef = mesAtual ?? 12; // sem mês, assume vigência plena do ano e declara
    const acrescIrpj = anoAtual < 2026 ? 0 : anoAtual === 2026 ? 10 : 20;
    const acrescCsll = anoAtual < 2026 ? 0 : anoAtual === 2026 ? (mesRef >= 4 ? 10 : 0) : anoAtual === 2027 ? (mesRef >= 3 ? 20 : 10) : 20;
    if (excedenteTrimestre > 0 && (acrescIrpj > 0 || acrescCsll > 0)) {
      const excedenteMes = excedenteTrimestre / 3;
      const shareMerc = faturamento > 0 ? baseMercadoria / faturamento : 0;
      const shareServ = faturamento > 0 ? baseServico / faturamento : 0;
      const extraIrpj = roundMoney(excedenteMes * (shareMerc * presIrpjMerc + shareServ * presIrpjServ) / 100 * acrescIrpj / 100);
      const extraCsll = roundMoney(excedenteMes * (shareMerc * presCsllMerc + shareServ * presCsllServ) / 100 * acrescCsll / 100);
      baseIrpj = roundMoney(baseIrpj + extraIrpj);
      baseCsll = roundMoney(baseCsll + extraCsll);
      acrescimoPresuncao = { receitaTrimestre, receitaTrimInformada, excedenteTrimestre: roundMoney(excedenteTrimestre), acrescIrpjPercent: acrescIrpj, acrescCsllPercent: acrescCsll, extraBaseIrpjMes: extraIrpj, extraBaseCsllMes: extraCsll };
      memoriaCalculo.push({ label: `Acréscimo de presunção (excedente do trimestre)`, tipo: 'info', formula: `excedente trimestral ${formatBrl(excedenteTrimestre)} ÷ 3 × presunção × acréscimo (IRPJ ${acrescIrpj}%, CSLL ${acrescCsll}%)`, valor: roundMoney(extraIrpj + extraCsll) });
      observacoesLegais.push(`Presunção majorada sobre o excedente de R$ 1,25 milhão no trimestre: IRPJ +${acrescIrpj}% e CSLL +${acrescCsll}% em ${anoAtual}${mesAtual ? `/${String(mesAtual).padStart(2, '0')}` : ' (mês não informado: vigência plena do ano assumida)'} (LC 224/2025 e LC 239/2026).${receitaTrimInformada ? '' : ' Receita do trimestre estimada como 3× o mês informado; informe a receita trimestral real para refinar.'} Há ADIs no STF sem liminar conhecida até 22/12/2026.`);
    } else if (receitaTrimestre > 0) {
      observacoesLegais.push(`Sem acréscimo de presunção: receita trimestral ${receitaTrimInformada ? 'informada' : 'estimada (3× o mês)'} de ${formatBrl(receitaTrimestre)} não supera R$ 1,25 milhão.`);
    }
    observacoesLegais.push('Presunções usadas são as gerais (8%/12% mercadoria, 32% serviço), salvo percentuais informados; atividades com presunção especial (transporte, saúde etc.) exigem informar o percentual.');
    observacoesLegais.push('Adicional de IRPJ calculado por mês (base acima de R$ 20 mil); a apuração legal é trimestral (R$ 60 mil), então meses desiguais podem divergir do trimestre.');
  }
  const irpj = roundMoney(baseIrpj * 0.15);
  const irpjAdicional = baseIrpj > 20000 ? roundMoney((baseIrpj - 20000) * 0.1) : 0;
  const csll = roundMoney(baseCsll * 0.09);
  memoriaCalculo.push({ label: 'IRPJ (15%)', formula: `${formatBrl(baseIrpj)} × 15%`, valor: irpj });
  if (irpjAdicional > 0) memoriaCalculo.push({ label: 'Adicional IRPJ (10%)', formula: `(${formatBrl(baseIrpj)} − R$ 20.000,00) × 10%`, valor: irpjAdicional });
  memoriaCalculo.push({ label: 'CSLL (9%)', formula: `${formatBrl(baseCsll)} × 9%`, valor: csll });

  // Folha patronal (simplificação 4): só se informada; 20% é a parcela básica,
  // sem RAT/FAP/terceiros, declarado.
  const folhaMensalLpLr = maxZero(input.folhaSalariosMensal);
  const cppPatronal = folhaMensalLpLr > 0 ? roundMoney(folhaMensalLpLr * maxZero(input.aliquotaCppPatronalPercent ?? 20) / 100) : 0;
  if (cppPatronal > 0) {
    memoriaCalculo.push({ label: 'CPP patronal sobre a folha (parcela básica)', formula: `${formatBrl(folhaMensalLpLr)} × ${maxZero(input.aliquotaCppPatronalPercent ?? 20)}% (sem RAT/FAP/terceiros)`, valor: cppPatronal });
  } else {
    observacoesLegais.push('Folha não informada: INSS patronal fora desta conta; a comparação entre regimes fica incompleta sem ele.');
  }

  const totalTributos = sumMoney(pis, cofins, ipi, icms, difal, iss, irpj, irpjAdicional, csll, cppPatronal);
  observacoesLegais.push(
    isReal
      ? 'Lucro Real: PIS/COFINS não cumulativo (1,65% / 7,60%), ICMS e DIFAL fora da base (Temas 69 e 1.372) e trava de 30% para prejuízo fiscal.'
      : 'Lucro Presumido: PIS/COFINS cumulativo (0,65% / 3,00%), ICMS e DIFAL fora da base (Temas 69 e 1.372). ISS só sai da base se declarado (Tema 118, modulação pendente).'
  );
  if (input.issRetidoNaFonte && issDevido > 0) {
    observacoesLegais.push(`ISS retido na fonte pelo tomador (${formatBrl(issDevido)}): devido na operação, recolhido pelo tomador; fora da base de CBS/IBS na Reforma (LC 214/2025, art. 12, § 2º, V).`);
  }
  return {
    faturamentoTotal: faturamento, ano: anoAtual, mes: mesAtual, isExportacao,
    basePisCofins, pis, cofins, ipi, icms, icmsBruto, creditosIcms, saldoCredorIcms,
    difal, iss, issDevido, irpj, irpjAdicional, csll, baseIrpj, baseCsll, acrescimoPresuncao,
    saldoCredorPisCofins, dasSimples: 0, cppAnexoIv: 0, cppPatronal, totalTributos,
    cargaEfetivaPercent: roundMoney(safeDivide(totalTributos * 100, faturamento)),
    simplesDetails: null,
    regionalApplied: {
      ufOrigem: regional.ufOrigem, ufDestino: regional.ufDestino,
      municipio: regional.municipality?.nome || regional.municipioInformado || null,
      municipioNaoCadastrado: regional.municipioNaoCadastrado,
      icmsPercent: regional.icmsPercent, issPercent: regional.issPercent,
      isInterestadual: regional.isInterestadual, beneficio: regional.beneficio?.nome || null,
      beneficioRecusado: regional.beneficioRecusado
    },
    observacoesLegais, memoriaCalculo
  };
}


// Metadados da espécie (resolvidos no servidor contra a base LC 116 x NBS).
// Só descrevem o cálculo; o percentual aplicado vem de reducaoIbs/CbsPercent.
function observacaoServico(meta) {
  if (!meta) return null;
  const base = `Espécie: item ${meta.item} (${meta.descricaoItem}) x NBS ${meta.nbs} (${meta.descricaoNbs}); CST ${meta.cst}, cClassTrib ${meta.cClassTrib}` +
    (meta.fundamento ? `, fundamento ${meta.fundamento}` : '') +
    `; base preliminar ${meta.versaoBase || 'Anexo VIII'}, não vinculante.`;
  if (meta.reducaoAplicada) {
    return `${base} Redução aplicada: IBS ${meta.reducaoIbsPercent}% e CBS ${meta.reducaoCbsPercent}% sobre o débito (crédito de insumos não é reduzido pela espécie).`;
  }
  return `${base} ${meta.motivoReducaoNaoAplicada || 'Redução não aplicada.'}`;
}
function memoriaServico(meta) {
  if (!meta) return null;
  return {
    label: `Espécie do serviço (item ${meta.item} x NBS ${meta.nbs})`,
    formula: meta.reducaoAplicada
      ? `cClassTrib ${meta.cClassTrib} (${meta.fundamento || 'sem fundamento na base'}): débito IBS −${meta.reducaoIbsPercent}%, CBS −${meta.reducaoCbsPercent}%`
      : `cClassTrib ${meta.cClassTrib}: ${meta.motivoReducaoNaoAplicada || 'sem redução aplicada'}`,
    valor: 0
  };
}

// Metadados do produto (resolvidos no servidor contra a base NCM x LC 214).
// Redução só entra com enquadramento confirmado; sem NCM exata, premissa
// declarada de regra geral (server.mjs).
function observacaoMercadoria(meta) {
  if (!meta) return null;
  const base = `Produto: NCM ${meta.ncm} (${meta.descricaoOficial || 'sem descrição'}); selo ${meta.selo}` +
    (meta.anexo ? `, Anexo ${meta.anexo} item ${meta.item} (art. ${meta.artigo})` : '') +
    `; CST ${meta.cst}, cClassTrib ${meta.cClassTrib}` +
    (meta.fundamento ? `, fundamento ${meta.fundamento}` : '') +
    `; ${meta.versaoBase || 'base NCM x LC 214'}, sem efeito vinculante.`;
  const camadas = (meta.camadas || []).map((c) => c.tipo === 'imposto_seletivo'
    ? 'Camada de Imposto Seletivo detectada pelo prefixo e NÃO calculada nesta simulação.'
    : 'Possível regime monofásico detectado pelo prefixo e NÃO calculado nesta simulação.').join(' ');
  if (meta.reducaoAplicada) {
    return `${base} Redução aplicada: IBS ${meta.reducaoIbsPercent}% e CBS ${meta.reducaoCbsPercent}% sobre o débito (crédito de insumos não é reduzido pelo produto). ${camadas}`.trim();
  }
  return `${base} ${meta.motivoReducaoNaoAplicada || 'Redução não aplicada.'} ${camadas}`.trim();
}
function memoriaMercadoria(meta) {
  if (!meta) return null;
  return {
    label: `Produto (NCM ${meta.ncm})`,
    formula: meta.reducaoAplicada
      ? `cClassTrib ${meta.cClassTrib} (${meta.fundamento || 'sem fundamento na base'}): débito IBS −${meta.reducaoIbsPercent}%, CBS −${meta.reducaoCbsPercent}%`
      : `cClassTrib ${meta.cClassTrib}: ${meta.motivoReducaoNaoAplicada || 'sem redução aplicada'}`,
    valor: 0
  };
}

// =========================================================================
// Motor da Reforma Tributária (LC 214/2025 e EC 132/2023)
// Portado integralmente de ReformTaxEngine.kt
// =========================================================================
export function calculateTransition(input, rtcTables) {
  const ano = clamp(Math.round(toNum(input.ano, 2027)), 2026, 2033);
  const mes = mesValido(input.mes);
  const janFev27 = isJanFev2027(ano, mes, input, rtcTables);
  if (toNum(input.baseCalculo, 0) < 0) throw new Error('Base de cálculo não pode ser negativa.');
  if (toNum(input.insumosCreditaveis, 0) < 0) throw new Error('Insumos creditáveis não podem ser negativos.');
  const base = maxZero(input.baseCalculo);
  const rateBase = rtcTables.aliquotasTransicao?.[String(ano)];
  const icmsIssRemBase = janFev27 ? 100 : toNum(rateBase?.icmsIssRemanescentePercent, ano <= 2028 ? 100 : ano === 2033 ? 0 : 100 - (ano - 2028) * 10);
  const pisCofinsIncidente = janFev27 || ano <= 2026;
  const excluidos = input.tributosExcluidosDaBase || null;
  // LC 214/2025, art. 12, § 2º, V: só sai da base o tributo antigo
  // efetivamente incidente na operação. De mar/2027, PIS/COFINS extintos
  // não deduzem; ICMS/ISS deduzem na proporção remanescente.
  const tributosDeduzidos = excluidos
    ? roundMoney(
        ((maxZero(excluidos.icms) + maxZero(excluidos.iss)) * icmsIssRemBase) / 100 +
        (pisCofinsIncidente ? maxZero(excluidos.pis) + maxZero(excluidos.cofins) : 0)
      )
    : roundMoney(input.baseCalculoIsPorDentro ? maxZero(input.tributosPorDentroNaBaseAtual) : 0);
  const baseLimpa = maxZero(base - tributosDeduzidos);
  const observacoesLegais = [];
  if (!excluidos && tributosDeduzidos > 0 && ano >= 2027 && !janFev27) {
    observacoesLegais.push('Dedução da base informada como valor único e aplicada como declarada: confira se contém só ICMS/ISS efetivamente incidentes. PIS/COFINS extintos não saem da base de IBS/CBS (LC 214/2025, art. 12, § 2º, V); prefira tributosExcluidosDaBase.');
  }
  const irpjCsllMantidos = roundMoney(maxZero(input.irpjCsllMantidos));
  const cppMantida = roundMoney(maxZero(input.cppMantida));
  const dasResidual = roundMoney(maxZero(input.dasResidualSimples));

  // D24: exportação zera só o consumo; IRPJ/CSLL (e CPP/DAS) continuam.
  if (input.isExportacaoImune) {
    observacoesLegais.push('Exportação imune de CBS e IBS (LC 214/2025, art. 8º) e sem tributos residuais de consumo; IRPJ e CSLL não foram extintos pela Reforma e continuam na conta.');
    const carga = sumMoney(irpjCsllMantidos, cppMantida, dasResidual);
    return {
      ano, mes, janFev2027: janFev27, baseCalculo: roundMoney(base), baseLimpaPorFora: roundMoney(baseLimpa),
      reducaoAplicadaPercent: 0, reducaoIbsAplicadaPercent: 0, reducaoCbsAplicadaPercent: 0,
      cbsBruto: 0, ibsUfBruto: 0, ibsMunicipalBruto: 0, ibsTotalBruto: 0, impostoSeletivo: 0,
      creditoInsumos: 0, saldoCredorIbsCbs: 0, ibsCbsLiquido: 0, pisCofinsResidual: 0,
      icmsResidual: 0, difalResidual: 0, issResidual: 0, ipiResidual: 0,
      irpjCsllMantidos, cppMantida, cargaTotalTransicao: carga,
      cargaEfetivaPercent: roundMoney(safeDivide(carga * 100, base)),
      cargaEfetivaSobreBaseLimpaPercent: roundMoney(safeDivide(carga * 100, baseLimpa)),
      cargaEfetivaSobreFaturamentoBrutoPercent: roundMoney(safeDivide(carga * 100, base)),
      dispensa2026Aplicada: false, isExportacaoImune: true, observacoesLegais,
      memoriaCalculo: [
        { label: 'Exportação imune (CBS/IBS e residuais)', formula: 'Imunidade do art. 8º da LC 214/2025', valor: 0 },
        ...(irpjCsllMantidos > 0 ? [{ label: 'IRPJ + CSLL (mantidos)', formula: 'Não extintos pela Reforma', valor: irpjCsllMantidos }] : []),
        ...(cppMantida > 0 ? [{ label: 'CPP patronal (mantida)', formula: 'Não extinta pela Reforma', valor: cppMantida }] : []),
        ...(dasResidual > 0 ? [{ label: 'DAS residual', formula: 'Parcela mantida', valor: dasResidual }] : [])
      ]
    };
  }

  const rate = rtcTables.aliquotasTransicao?.[String(ano)];
  // D03 mercadorias: redução só com enquadramento confirmado explicitamente;
  // sem confirmação, alíquota cheia DECLARADA (nunca silenciosa).
  let reducaoIbs = clamp(input.reducaoIbsPercent ?? input.reducaoPercent ?? 0, 0, 100);
  let reducaoCbs = clamp(input.reducaoCbsPercent ?? input.reducaoPercent ?? 0, 0, 100);
  if (input.mercadoriaReducaoConfirmadaPercent != null) {
    reducaoIbs = reducaoCbs = clamp(input.mercadoriaReducaoConfirmadaPercent, 0, 100);
    observacoesLegais.push(`Mercadoria com redução de ${reducaoIbs}% aplicada por enquadramento confirmado por você${input.mercadoriaReducaoFundamento ? ` (${input.mercadoriaReducaoFundamento})` : ''}. Reduções valem para NCM específicos, não para o capítulo inteiro; confira o código de 8 dígitos.`);
  } else if (input.operationType === 'MERCADORIA' && ano >= 2027 && !janFev27) {
    observacoesLegais.push('Mercadoria sem enquadramento de redução confirmado: CBS/IBS calculados pela alíquota cheia, de forma declarada. Alimentos, medicamentos, dispositivos e outros itens têm redução ou alíquota zero por NCM específico — confirme o enquadramento para aplicar.');
  }
  const reducao = reducaoIbs === reducaoCbs ? reducaoIbs : null;
  const fatorReducaoIbs = (100 - reducaoIbs) / 100;
  const fatorReducaoCbs = (100 - reducaoCbs) / 100;
  const obsServico = observacaoServico(input.servicoMeta);
  if (obsServico) observacoesLegais.push(obsServico);
  const obsMercadoria = observacaoMercadoria(input.mercadoriaMeta);
  if (obsMercadoria) observacoesLegais.push(obsMercadoria);

  const cbsBasePercent = ano === 2027 && input.leiEspecificaCbsPercent != null
    ? cbsAplicavel2027({ leiEspecificaPercent: input.leiEspecificaCbsPercent }).cbsPercent
    : ano <= 2028
      ? toNum(rate?.cbsPercent, ano === 2026 ? 0.9 : 10.4)
      : toNum(input.aliquotaCbsPlenaPercent, 10.4);
  let ibsUfPlena = maxZero(input.aliquotaIbsUfPlenaPercent ?? 12.6);
  let ibsMunPlena = maxZero(input.aliquotaIbsMunPlenaPercent ?? 5.0);
  let cbsAnoPercent = cbsBasePercent;
  // D10: meta de 26,5% DESLIGADA por padrão; só com opção explícita. Os dois
  // cenários vão rotulados no resultado (trava265).
  const aplicarTrava265 = input.aplicarTrava265 === true;
  const naGuiaUnica = input.ibsCbsNaGuia || null;
  const somaPlena = roundMoney(maxZero(input.aliquotaCbsPlenaPercent ?? 10.4) + ibsUfPlena + ibsMunPlena);
  let trava265 = null;
  if (ano >= 2029 && naGuiaUnica !== 'TOTAL' && somaPlena > 26.5) {
    trava265 = {
      somaSemTravaPercent: somaPlena, metaPercent: 26.5, aplicada: aplicarTrava265,
      rotulo: 'Meta da LC 214/2025, art. 475 (não é trava constitucional automática: depende de projeto de lei aprovado pelo Congresso)'
    };
    if (aplicarTrava265) {
      const fatorTrava = 26.5 / somaPlena;
      cbsAnoPercent = cbsBasePercent * fatorTrava;
      ibsUfPlena *= fatorTrava;
      ibsMunPlena *= fatorTrava;
      observacoesLegais.push(`Cenário COM a meta de 26,5% da LC 214/2025 (art. 475), por opção explícita: soma estimada de ${somaPlena}% reduzida proporcionalmente. Sem a meta, a soma seria ${somaPlena}%. A redução depende do Congresso.`);
    } else {
      observacoesLegais.push(`Cenário SEM a meta de 26,5%: CBS+IBS estimados somam ${somaPlena}%. A LC 214/2025 (art. 475) prevê envio de projeto de lei se a estimativa passar de 26,5%; não é redução automática. Ative a opção para ver o cenário com a meta.`);
    }
  }

  const icmsIssRem = janFev27 ? 100 : toNum(rate?.icmsIssRemanescentePercent, ano <= 2028 ? 100 : ano === 2033 ? 0 : 100 - (ano - 2028) * 10);
  let ibsUfAnoPercent = 0;
  let ibsMunAnoPercent = 0;
  if (ano === 2026) {
    // D22: IBS-teste de 2026 é estadual (ADCT, art. 125): 0,1% UF, 0% município.
    ibsUfAnoPercent = toNum(rate?.ibsPercent, 0.1);
    ibsMunAnoPercent = 0;
  } else if (ano === 2027) {
    // Ato Conjunto RFB/CGIBS nº 29/2026: IBS 0,05% estadual + 0,05%
    // municipal; destino distrital declarado soma 0,1%.
    const ibs27 = ibs2027({ distrital: input.destinoDistrital2027 === true });
    ibsUfAnoPercent = ibs27.ibsEstadualPercent + ibs27.ibsDistritalPercent;
    ibsMunAnoPercent = ibs27.ibsMunicipalPercent;
  } else if (ano === 2028) {
    const testeTotal = toNum(rate?.ibsPercent, 0.1);
    ibsUfAnoPercent = testeTotal / 2;
    ibsMunAnoPercent = testeTotal / 2;
  } else if (ano <= 2032) {
    const ibsFator = (100 - icmsIssRem) / 100;
    ibsUfAnoPercent = ibsUfPlena * ibsFator;
    ibsMunAnoPercent = ibsMunPlena * ibsFator;
  } else {
    ibsUfAnoPercent = ibsUfPlena;
    ibsMunAnoPercent = ibsMunPlena;
  }

  const regimeOrigem = input.regimeOrigem || 'LUCRO_PRESUMIDO';
  // D19: dispensa da cobrança-teste de 2026 para todos os regimes que cumprem
  // as obrigações acessórias (art. 348 da LC 214/2025), PF incluída.
  const isDispensa2026 = ano === 2026;
  if (isDispensa2026) {
    observacoesLegais.push('2026 (ano-teste): cobrança de CBS/IBS dispensada para quem cumpre as obrigações acessórias (LC 214/2025, art. 348); PIS/COFINS, ICMS e ISS seguem integrais.');
  }
  // D23: nanoempreendedor não é contribuinte (salvo opção).
  const nano = input.nanoempreendedor === true;
  if (nano) observacoesLegais.push('Nanoempreendedor (LC 214/2025, art. 26, IV): não é contribuinte de CBS/IBS; ISS/ICMS residuais e IRPF/INSS seguem as regras próprias.');
  if (janFev27) observacoesLegais.push(AVISO_JAN_FEV_2027);
  if (ano === 2027) observacoesLegais.push(NOTA_LIMITE_DOCUMENTO_FISCAL_ATOS_12_15_27);
  if (ano === 2027 && !janFev27) {
    observacoesLegais.push(mes
      ? `CBS de 2027: referência de 10,5% (Resolução do Senado nº 61/2026; Ato Conjunto RFB/CGIBS nº 29/2026) menos 0,1 p.p. = ${input.leiEspecificaCbsPercent != null ? `${cbsAnoPercent}% pela lei específica declarada de ${input.leiEspecificaCbsPercent}% (art. 466 do Decreto nº 12.955/2026)` : '10,4% padrão, sem lei específica declarada'}, mais IBS de 0,05% estadual + 0,05% municipal${input.destinoDistrital2027 === true ? ' (destino distrital declarado: soma de 0,1%)' : ''}. O Ato nº 29/2026 não altera calendário, Simples, base, crédito nem enquadramento.`
      : 'Mês não informado: resultado de 2027 supõe competência a partir de março (CBS padrão de 10,4% = referência de 10,5% menos 0,1 p.p., sem lei específica declarada; IBS de 0,05% estadual + 0,05% municipal; Ato Conjunto RFB/CGIBS nº 29/2026). Para janeiro/fevereiro, informe o mês.');
  }
  if (ano >= 2028) observacoesLegais.push(`Alíquotas de ${ano} são ESTIMATIVAS de referência (CBS ${roundMoney(cbsAnoPercent)}% + IBS ${roundMoney(ibsUfAnoPercent + ibsMunAnoPercent)}%), sem resolução fixadora até 22/12/2026; a Resolução do Senado nº 61/2026 vale só para 2027. Trate como cenário, não como valor exato.`);
  if (input.aliquotaSeletivoPercent == null && ano >= 2027) {
    observacoesLegais.push('Imposto Seletivo não calculado: depende do produto (MP 1.399/2026 em tramitação) e não foi informado. Se o bem for tributado pelo Seletivo, some-o à parte.');
  }

  const semCbsIbsNovos = isDispensa2026 || nano || janFev27;
  if (naGuiaUnica || semCbsIbsNovos) cbsAnoPercent = semCbsIbsNovos ? 0 : cbsAnoPercent;
  if (naGuiaUnica) cbsAnoPercent = 0;
  if (naGuiaUnica === 'TOTAL' || semCbsIbsNovos) { ibsUfAnoPercent = 0; ibsMunAnoPercent = 0; }

  const aliqCreditoAplicada = (semCbsIbsNovos || naGuiaUnica)
    ? 0
    : maxZero(input.aliquotaCreditoInsumosPercent ?? cbsAnoPercent + ibsUfAnoPercent + ibsMunAnoPercent);

  let cbsBruto = 0, ibsUfBruto = 0, ibsMunBruto = 0, ibsTotalBruto = 0;
  let creditoInsumosBruto = 0, creditoInsumos = 0, saldoCredorIbsCbs = 0, ibsCbsLiquido = 0;
  if (!semCbsIbsNovos) {
    cbsBruto = roundMoney((baseLimpa * cbsAnoPercent * fatorReducaoCbs) / 100);
    ibsUfBruto = roundMoney((baseLimpa * ibsUfAnoPercent * fatorReducaoIbs) / 100);
    ibsMunBruto = roundMoney((baseLimpa * ibsMunAnoPercent * fatorReducaoIbs) / 100);
    ibsTotalBruto = roundMoney(ibsUfBruto + ibsMunBruto);
    creditoInsumosBruto = roundMoney((maxZero(input.insumosCreditaveis) * aliqCreditoAplicada) / 100);
    const debito = roundMoney(cbsBruto + ibsTotalBruto);
    creditoInsumos = Math.min(debito, creditoInsumosBruto);
    saldoCredorIbsCbs = roundMoney(Math.max(0, creditoInsumosBruto - debito));
    ibsCbsLiquido = roundMoney(debito - creditoInsumos);
    if (saldoCredorIbsCbs > 0) observacoesLegais.push(`Crédito de insumos (${formatBrl(creditoInsumosBruto)}) maior que o débito (${formatBrl(debito)}): aplicado até o débito e saldo credor de ${formatBrl(saldoCredorIbsCbs)} declarado para compensação/ressarcimento, sem zerar silenciosamente.`);
    if (maxZero(input.insumosCreditaveis) > base && base > 0) observacoesLegais.push('Insumos creditáveis maiores que o valor da operação: confira o dado; o crédito foi limitado ao débito na memória.');
  }

  const impostoSeletivo = janFev27 ? 0 : roundMoney((baseLimpa * maxZero(input.aliquotaSeletivoPercent)) / 100);
  const pisCofinsExtinto = !janFev27 && (rate?.pisCofinsExtinto ?? ano >= 2027);
  const pisCofinsResidual = pisCofinsExtinto ? 0 : roundMoney(maxZero(input.pisCofinsAtualIntegral));
  const icmsResidual = roundMoney((maxZero(input.icmsAtualIntegral) * icmsIssRem) / 100);
  const difalResidual = roundMoney((maxZero(input.difalAtualIntegral) * icmsIssRem) / 100);
  const issResidual = roundMoney((maxZero(input.issAtualIntegral) * icmsIssRem) / 100);
  // D18: IPI residual em 2026 e jan-fev/2027; zerado de mar/2027 (exceção ZFM não modelada).
  const ipiResidual = (ano === 2026 || janFev27) ? roundMoney(maxZero(input.ipiAtualIntegral)) : 0;
  if (ano >= 2027 && !janFev27 && maxZero(input.ipiAtualIntegral) > 0) {
    observacoesLegais.push('IPI zerado a partir de março/2027 (ADCT, art. 126), salvo a exceção ligada à Zona Franca de Manaus, não modelada aqui.');
  }

  const cargaTotalTransicao = sumMoney(ibsCbsLiquido, impostoSeletivo, pisCofinsResidual, icmsResidual, difalResidual, issResidual, ipiResidual, dasResidual, irpjCsllMantidos, cppMantida);

  const memoriaCalculo = [];
  if (tributosDeduzidos > 0) {
    memoriaCalculo.push({ label: 'Base de IBS/CBS (sem ICMS/ISS incidentes)', tipo: 'base', formula: `${formatBrl(base)} − ${formatBrl(tributosDeduzidos)} = ${formatBrl(baseLimpa)} (LC 214/2025, art. 12, § 2º, V)`, valor: roundMoney(baseLimpa) });
  }
  const memServico = memoriaServico(input.servicoMeta);
  if (memServico) memoriaCalculo.push(memServico);
  const memMercadoria = memoriaMercadoria(input.mercadoriaMeta);
  if (memMercadoria) memoriaCalculo.push(memMercadoria);
  if (janFev27) {
    memoriaCalculo.push({ label: `CBS/IBS novos (${ano}/${String(mes).padStart(2, '0')})`, formula: 'Ainda não cobrados: regime de 31/12/2026 mantido (ADIs 8.053/8.071)', valor: 0 });
  } else if (isDispensa2026) {
    memoriaCalculo.push({ label: `CBS/IBS (${ano})`, formula: 'Cobrança-teste dispensada (art. 348 da LC 214/2025)', valor: 0 });
  } else if (nano) {
    memoriaCalculo.push({ label: `CBS/IBS (${ano})`, formula: 'Nanoempreendedor não contribuinte (art. 26, IV)', valor: 0 });
  } else if (naGuiaUnica === 'TOTAL') {
    memoriaCalculo.push({ label: `CBS e IBS (${ano})`, formula: 'Já incluídos na guia única (LC 214/2025, art. 41, § 2º)', valor: 0 });
  } else {
    memoriaCalculo.push(
      naGuiaUnica
        ? { label: `CBS (${ano})`, formula: 'Já incluída na guia do Simples', valor: 0 }
        : { label: `CBS bruto (${roundMoney(cbsAnoPercent).toFixed(2).replace('.', ',')}%)`, formula: `${formatBrl(baseLimpa)} × ${roundMoney(cbsAnoPercent * fatorReducaoCbs).toFixed(2).replace('.', ',')}%${reducaoCbs > 0 ? ` (redução de ${reducaoCbs}%)` : ''}`, valor: cbsBruto },
      { label: `IBS estadual bruto (${roundMoney(ibsUfAnoPercent).toFixed(2).replace('.', ',')}%)`, formula: `${formatBrl(baseLimpa)} × ${roundMoney(ibsUfAnoPercent * fatorReducaoIbs).toFixed(2).replace('.', ',')}%${reducaoIbs > 0 ? ` (redução de ${reducaoIbs}%)` : ''}`, valor: ibsUfBruto },
      { label: `IBS municipal bruto (${roundMoney(ibsMunAnoPercent).toFixed(2).replace('.', ',')}%)`, formula: `${formatBrl(baseLimpa)} × ${roundMoney(ibsMunAnoPercent * fatorReducaoIbs).toFixed(2).replace('.', ',')}%${reducaoIbs > 0 ? ` (redução de ${reducaoIbs}%)` : ''}`, valor: ibsMunBruto }
    );
    if (creditoInsumosBruto > 0) {
      memoriaCalculo.push({ label: `Crédito de insumos (${roundMoney(aliqCreditoAplicada).toFixed(2).replace('.', ',')}%)`, formula: `− min(${formatBrl(maxZero(input.insumosCreditaveis))} × ${roundMoney(aliqCreditoAplicada).toFixed(2).replace('.', ',')}% = ${formatBrl(creditoInsumosBruto)}, débito ${formatBrl(roundMoney(cbsBruto + ibsTotalBruto))})${saldoCredorIbsCbs > 0 ? `; saldo credor ${formatBrl(saldoCredorIbsCbs)}` : ''}`, valor: -creditoInsumos });
    }
  }
  if (impostoSeletivo > 0) memoriaCalculo.push({ label: 'Imposto Seletivo', formula: `${formatBrl(baseLimpa)} × ${maxZero(input.aliquotaSeletivoPercent)}%`, valor: impostoSeletivo });
  if (pisCofinsResidual > 0) memoriaCalculo.push({ label: 'PIS/COFINS residual', formula: janFev27 || ano === 2026 ? 'Regime atual mantido integralmente' : 'Remanescente na transição', valor: pisCofinsResidual });
  if (icmsResidual > 0) memoriaCalculo.push({ label: `ICMS residual (${icmsIssRem}%)`, formula: `${formatBrl(maxZero(input.icmsAtualIntegral))} × ${icmsIssRem}%`, valor: icmsResidual });
  if (difalResidual > 0) memoriaCalculo.push({ label: `DIFAL residual (${icmsIssRem}%)`, formula: `${formatBrl(maxZero(input.difalAtualIntegral))} × ${icmsIssRem}%`, valor: difalResidual });
  if (issResidual > 0) memoriaCalculo.push({ label: `ISS residual (${icmsIssRem}%)`, formula: `${formatBrl(maxZero(input.issAtualIntegral))} × ${icmsIssRem}%`, valor: issResidual });
  if (ipiResidual > 0) memoriaCalculo.push({ label: 'IPI residual', formula: 'Mantido em 2026 e jan-fev/2027 (ADCT, art. 126)', valor: ipiResidual });
  if (dasResidual > 0) memoriaCalculo.push({ label: naGuiaUnica ? 'Guia única do Simples (DAS)' : 'DAS residual (Simples/MEI)', formula: naGuiaUnica ? 'Calculada pela tabela do Simples do ano' : 'Parcela mantida no período', valor: dasResidual });
  if (irpjCsllMantidos > 0) memoriaCalculo.push({ label: 'IRPJ + CSLL (mantidos na Reforma)', formula: 'Não extintos pela EC 132/2023', valor: irpjCsllMantidos });
  if (cppMantida > 0) memoriaCalculo.push({ label: 'CPP patronal (mantida)', formula: 'Não extinta pela Reforma', valor: cppMantida });

  const cargaSobreBaseLimpa = roundMoney(safeDivide(cargaTotalTransicao * 100, baseLimpa));
  const cargaSobreBruto = roundMoney(safeDivide(cargaTotalTransicao * 100, base));
  return {
    ano, mes, janFev2027: janFev27,
    baseCalculo: roundMoney(base), baseLimpaPorFora: roundMoney(baseLimpa),
    tributosPorDentroDeduzidos: tributosDeduzidos,
    reducaoAplicadaPercent: reducao === null ? null : roundMoney(reducao),
    reducaoIbsAplicadaPercent: roundMoney(reducaoIbs), reducaoCbsAplicadaPercent: roundMoney(reducaoCbs),
    cbsAnoPercent: roundMoney(cbsAnoPercent), ibsAnoPercent: roundMoney(ibsUfAnoPercent + ibsMunAnoPercent), ibsUfAnoPercent: roundMoney(ibsUfAnoPercent), ibsMunAnoPercent: roundMoney(ibsMunAnoPercent),
    cbsBruto, ibsUfBruto, ibsMunicipalBruto: ibsMunBruto, ibsTotalBruto, impostoSeletivo,
    creditoInsumos, creditoInsumosBruto, saldoCredorIbsCbs, ibsCbsLiquido,
    pisCofinsResidual, icmsResidual, difalResidual, issResidual, ipiResidual,
    irpjCsllMantidos, cppMantida, cargaTotalTransicao,
    cargaEfetivaPercent: cargaSobreBruto, cargaEfetivaSobreBaseLimpaPercent: cargaSobreBaseLimpa,
    cargaEfetivaSobreFaturamentoBrutoPercent: cargaSobreBruto,
    aliquotaCreditoAplicadaPercent: roundMoney(aliqCreditoAplicada),
    dispensa2026Aplicada: isDispensa2026, nanoempreendedor: nano, trava265,
    estimativa: ano >= 2028, isExportacaoImune: false, observacoesLegais, memoriaCalculo
  };
}

/**
 * Simples Nacional na Reforma, com ou sem opção pelo regime regular de CBS e IBS.
 * Padrão: guia única (LC 214/2025, art. 41, § 2º). A opção pelo regime regular (§ 3º) é o "híbrido".
 * Acima do sublimite, ICMS, ISS e IBS saem da guia e a CBS fica
 * (Resolução CGSN 140/2018, arts. 9º e 12, com a redação da Resolução CGSN 190/2026).
 */
export function calculateSimplesTransition(input, rtcTables) {
  const ano = clamp(Math.round(toNum(input.ano, 2027)), 2026, 2033);
  const mes = mesValido(input.mes);
  const janFev27 = isJanFev2027(ano, mes, input, rtcTables);
  const optouRegimeRegular = Boolean(input.optouRegimeRegular) && ano >= 2027;
  const acimaSublimite = Boolean(input.acimaSublimite);
  const das = maxZero(input.dasMensal);
  const rep = input.reparticao || {};
  const icmsForaDas = maxZero(input.icmsForaDas);
  const issForaDas = maxZero(input.issForaDas);

  const sharePisCofins = (rep.pis || 0) + (rep.cofins || 0);
  const shareIcmsIss = (rep.icms || 0) + (rep.iss || 0);
  // Acima do sublimite a guia já vem sem ICMS/ISS: a fatia de PIS/COFINS é medida sobre o que sobrou.
  const shareCbs = acimaSublimite ? safeDivide(sharePisCofins, 1 - shareIcmsIss) : sharePisCofins;
  const shareIbs = acimaSublimite ? 0 : shareIcmsIss;
  const icmsIssRem =
    toNum(
      rtcTables.aliquotasTransicao?.[String(ano)]?.icmsIssRemanescentePercent,
      ano <= 2028 ? 100 : ano === 2033 ? 0 : 100 - (ano - 2028) * 10
    ) / 100;
  const fatorIbsCbsNoDas = shareCbs + shareIbs * (1 - icmsIssRem);

  const ibsCbsNaGuia = optouRegimeRegular ? null : acimaSublimite ? 'SO_CBS' : 'TOTAL';
  const haCobrancaPorFora = ano >= 2027 && !janFev27 && ibsCbsNaGuia !== 'TOTAL';
  const resultado = calculateTransition(
    {
      ano, mes,
      baseCalculo: input.baseCalculo,
      tributosExcluidosDaBase: haCobrancaPorFora
        ? {
            icms: roundMoney(das * (rep.icms || 0)) + icmsForaDas,
            iss: roundMoney(das * (rep.iss || 0)) + issForaDas
          }
        : null,
      insumosCreditaveis: input.insumosCreditaveis,
      aliquotaCreditoInsumosPercent: input.aliquotaCreditoInsumosPercent,
      reducaoIbsPercent: input.reducaoIbsPercent || 0,
      reducaoCbsPercent: input.reducaoCbsPercent || 0,
      servicoMeta: haCobrancaPorFora ? input.servicoMeta : null,
      mercadoriaMeta: haCobrancaPorFora ? input.mercadoriaMeta : null,
      aplicarTrava265: input.aplicarTrava265 === true,
      regimeOrigem: 'SIMPLES_NACIONAL',
      ibsCbsNaGuia: ano >= 2027 && !janFev27 ? ibsCbsNaGuia : 'TOTAL',
      icmsAtualIntegral: icmsForaDas,
      issAtualIntegral: issForaDas,
      dasResidualSimples: optouRegimeRegular ? roundMoney(das * Math.max(0, 1 - fatorIbsCbsNoDas)) : das,
      cppMantida: input.cppMantida
    },
    rtcTables
  );

  if (janFev27) resultado.observacoesLegais.push(AVISO_JAN_FEV_2027 + ' No Simples, a guia de jan-fev/2027 segue a composição anterior (sem CBS/IBS novos fora da guia).');
  if (ano === 2027) resultado.observacoesLegais.push(NOTA_LIMITE_DOCUMENTO_FISCAL_ATOS_12_15_27);
  if (ano >= 2027 && !janFev27 && !optouRegimeRegular) {
    resultado.observacoesLegais.push(
      acimaSublimite
        ? 'Receita acima do sublimite: a CBS continua na guia única, e o IBS é pago fora dela, junto com ICMS e ISS (Resolução CGSN 140/2018, arts. 9º e 12). O IBS aparece sem desconto de crédito de compras, porque esse direito ainda está em dúvida para quem não optou pelo regime regular.'
        : 'Resultado de quem continua na guia única do Simples, que é a regra (LC 214/2025, art. 41, § 2º). Pagar CBS e IBS fora da guia (Simples híbrido) é opção da empresa (art. 41, § 3º).'
    );
  }
  return { ...resultado, optouRegimeRegular, fatorIbsCbsNoDas };
}

export function simulate2027(rawInput, rtcTables) {
  const faturamento = maxZero(rawInput.faturamentoMensal);
  if (faturamento <= 0) {
    return {
      valido: false,
      mensagemErro: 'Informe um faturamento mensal maior que R$ 0,00 para calcular a simulação 2027.'
    };
  }
  const anoSimulacao = clamp(Math.round(toNum(rawInput.anoSimulacao, 2027)), 2027, 2033);
  const rateAno = rtcTables.aliquotasTransicao?.[String(anoSimulacao)] || rtcTables.aliquotasTransicao?.['2027'];
  const cbsDecimal = toNum(rateAno?.cbsDecimal, 0.104);
  const ibsDecimal = toNum(rateAno?.ibsDecimal, 0.001);

  const anexoSimples = rawInput.anexoSimples || 'ANEXO_III';
  const faixaSimples = clamp(Math.round(toNum(rawInput.faixaSimples, 1)), 1, 6);
  const dasPercentPre = clamp(rawInput.aliquotaEfetivaDasPercent ?? 11.2, 0, 40);
  const rep = reparticaoComTetoIss(anexoSimples, repartitionFor(anexoSimples, faixaSimples), dasPercentPre).rep;

  const dasPercent = clamp(rawInput.aliquotaEfetivaDasPercent ?? 11.2, 0, 40);
  const b2bPercent = clamp(rawInput.percentualVendasB2B ?? 0, 0, 100); // sem informacao, nada de B2B presumido
  const insumosPercent = clamp(rawInput.insumosComCreditoPercent ?? 0, 0, 100); // credito so o informado
  const creditoInsumosPercent = rawInput.aliquotaCreditoInsumosPercent == null ? undefined : clamp(rawInput.aliquotaCreditoInsumosPercent, 0, 35); // sem informacao, o motor usa CBS+IBS do ano (mesma regra do resultado principal)
  const descontoB2BPercent = clamp(rawInput.descontoComercialSemCreditoPercent ?? 0, 0, 25);
  const reducaoIbs = clamp(rawInput.reducaoIbsPercent ?? rawInput.reducaoPercent ?? 0, 0, 100);
  const reducaoCbs = clamp(rawInput.reducaoCbsPercent ?? rawInput.reducaoPercent ?? 0, 0, 100);

  const dasMensalA = roundMoney(
    rawInput.dasMensal == null ? (faturamento * dasPercent) / 100 : maxZero(rawInput.dasMensal)
  );
  const dadosSimples = {
    ano: anoSimulacao, mes: mesValido(rawInput.mes), aplicarTrava265: rawInput.aplicarTrava265 === true,
    baseCalculo: faturamento,
    dasMensal: dasMensalA,
    reparticao: rep,
    acimaSublimite: Boolean(rawInput.acimaSublimite),
    icmsForaDas: rawInput.icmsForaDas,
    issForaDas: rawInput.issForaDas,
    cppMantida: rawInput.cppAnexoIv,
    insumosCreditaveis: roundMoney(faturamento * (insumosPercent / 100)),
    aliquotaCreditoInsumosPercent: creditoInsumosPercent,
    reducaoIbsPercent: reducaoIbs,
    reducaoCbsPercent: reducaoCbs,
    servicoMeta: rawInput.servicoMeta || null,
    mercadoriaMeta: rawInput.mercadoriaMeta || null
  };

  // Cenário A — Simples na guia única (mesma conta do resultado principal)
  const guiaUnica = calculateSimplesTransition(dadosSimples, rtcTables);
  const cargaTotalA = guiaUnica.cargaTotalTransicao;
  const creditoRepassavelA = roundMoney(dasMensalA * guiaUnica.fatorIbsCbsNoDas * (b2bPercent / 100));
  // Desconto comercial informado pelo usuário: é custo de venda, não tributo. Fica fora da carga.
  const perdaComercialB2B = roundMoney(faturamento * (b2bPercent / 100) * (descontoB2BPercent / 100));

  // Cenário B — Simples Híbrido (CBS/IBS pelo regime regular)
  const hibrido = calculateSimplesTransition({ ...dadosSimples, optouRegimeRegular: true }, rtcTables);
  const cargaTotalB = hibrido.cargaTotalTransicao;
  const creditoRepassavelB = roundMoney((hibrido.cbsBruto + hibrido.ibsTotalBruto) * (b2bPercent / 100));

  const diferencaMensal = roundMoney(cargaTotalB - cargaTotalA);
  const diferencaAnual = roundMoney(diferencaMensal * 12);

  let melhorOpcao = 'EMPATE';
  let veredito = 'Equilíbrio técnico entre Simples Por Dentro e Híbrido';
  let detalhesVeredito = 'A diferença mensal projetada é inferior a R$ 1,00. Avalie o peso do repasse de crédito B2B na negociação comercial.';
  if (diferencaMensal <= -1) {
    melhorOpcao = 'B_HIBRIDO';
    veredito = `Simples Híbrido (Cenário B) reduz os tributos em ${formatBrl(Math.abs(diferencaMensal))}/mês`;
    detalhesVeredito = `Com ${Math.round(b2bPercent)}% de vendas B2B e ${Math.round(insumosPercent)}% de insumos creditáveis, gera economia de ${formatBrl(Math.abs(diferencaAnual))}/ano e repassa ${formatBrl(creditoRepassavelB)}/mês em créditos aos clientes PJ.`;
  } else if (diferencaMensal >= 1) {
    melhorOpcao = 'A_POR_DENTRO';
    veredito = `Simples Por Dentro (Cenário A) economiza ${formatBrl(Math.abs(diferencaMensal))}/mês em tributos`;
    detalhesVeredito = `Para o perfil informado (DAS ${dasPercent}% e ${Math.round(insumosPercent)}% de insumos), permanecer no Simples Por Dentro mantém carga menor em ${formatBrl(Math.abs(diferencaAnual))}/ano.`;
  }
  if (dadosSimples.acimaSublimite && b2bPercent > 0) {
    detalhesVeredito += ' Acima do sublimite, o crédito do cliente no Cenário A conta só a CBS da guia: o crédito do IBS pago por fora ainda depende de definição.';
  }
  if (perdaComercialB2B > 0) {
    const diferencaComPerda = roundMoney(diferencaMensal - perdaComercialB2B);
    detalhesVeredito += ` O desconto comercial informado, de ${formatBrl(perdaComercialB2B)}/mês, não é tributo e ficou fora da conta. Se ele se confirmar, ${
      Math.abs(diferencaComPerda) < 1
        ? 'os dois cenários ficam equivalentes'
        : diferencaComPerda < 0
          ? `o Híbrido custa ${formatBrl(Math.abs(diferencaComPerda))}/mês a menos`
          : `a guia única ainda custa ${formatBrl(diferencaComPerda)}/mês a menos`
    }.`;
  }

  return {
    valido: true,
    anoSimulacao,
    cenarioA: {
      nome: dadosSimples.acimaSublimite ? 'Cenário A — Simples sem opção pelo híbrido (IBS, ICMS e ISS fora da guia)' : 'Cenário A — Simples Por Dentro (guia única)',
      codigo: 'A_POR_DENTRO',
      dasMensal: dasMensalA,
      cbsDebito: guiaUnica.cbsBruto,
      ibsDebito: guiaUnica.ibsTotalBruto,
      creditoInsumos: 0,
      ibsCbsLiquido: guiaUnica.ibsCbsLiquido,
      perdaComercialB2B,
      cargaTributariaTotal: cargaTotalA,
      aliquotaEfetivaPercent: guiaUnica.cargaEfetivaPercent,
      creditoRepassavelClienteB2B: creditoRepassavelA
    },
    cenarioB: {
      nome: `Cenário B — Simples Híbrido (${hibrido.cbsAnoPercent}% CBS + ${hibrido.ibsAnoPercent}% IBS${anoSimulacao >= 2028 ? ', estimativa' : ''}${hibrido.trava265?.aplicada ? ', com a meta de 26,5%' : ''})`,
      codigo: 'B_HIBRIDO',
      dasMensal: roundMoney(dasMensalA * Math.max(0, 1 - hibrido.fatorIbsCbsNoDas)),
      cbsDebito: hibrido.cbsBruto,
      ibsDebito: hibrido.ibsTotalBruto,
      creditoInsumos: hibrido.creditoInsumos,
      ibsCbsLiquido: hibrido.ibsCbsLiquido,
      perdaComercialB2B: 0,
      cargaTributariaTotal: cargaTotalB,
      aliquotaEfetivaPercent: hibrido.cargaEfetivaPercent,
      creditoRepassavelClienteB2B: creditoRepassavelB
    },
    diferencaMensalBmenosA: diferencaMensal,
    diferencaAnualBmenosA: diferencaAnual,
    melhorOpcao,
    veredito,
    detalhesVeredito,
    reducaoIbsAplicadaPercent: roundMoney(reducaoIbs),
    reducaoCbsAplicadaPercent: roundMoney(reducaoCbs),
    observacoesLegais: [observacaoServico(rawInput.servicoMeta), observacaoMercadoria(rawInput.mercadoriaMeta),
      'Prazo do híbrido: a opção pelo regime regular para 2027 tinha prazo até 30/10/2026; confira o prazo do ano simulado antes de recomendar.',
      ...(hibrido.observacoesLegais || []).filter((o) => /meta de 26,5|ESTIMATIVAS|janeiro e fevereiro/i.test(o))].filter(Boolean),
    memoriaCalculo: [
      ...(memoriaServico(rawInput.servicoMeta) ? [memoriaServico(rawInput.servicoMeta)] : []),
      ...(memoriaMercadoria(rawInput.mercadoriaMeta) ? [memoriaMercadoria(rawInput.mercadoriaMeta)] : []),
      ...guiaUnica.memoriaCalculo.map((m) => ({ ...m, label: `Cenário A — ${m.label}` })),
      ...hibrido.memoriaCalculo.map((m) => ({ ...m, label: `Cenário B — ${m.label}` })),
      ...(perdaComercialB2B > 0
        ? [{ label: 'Fora da conta — desconto comercial informado', formula: `${formatBrl(faturamento)} × ${b2bPercent}% × ${descontoB2BPercent}% (não é tributo)`, valor: perdaComercialB2B }]
        : [])
    ]
  };
}

export function calculateRealEstateReform(input, rtcTables) {
  const operationType = input.operationType || 'VENDA';
  const taxpayerProfile = input.taxpayerProfile || 'PJ_CONTRIBUINTE';
  const propertyType = input.propertyType || null;
  const retOption = input.retOption || 'NENHUM';
  const ano = clamp(Math.round(toNum(input.ano, 2033)), 2026, 2033);
  const mes = mesValido(input.mes);
  const janFev27 = isJanFev2027(ano, mes, input, rtcTables);
  if (toNum(input.valorOperacao, 0) < 0) throw new Error('Valor da operação não pode ser negativo.');
  const valorOperacao = roundMoney(maxZero(input.valorOperacao));
  const rate = rtcTables.aliquotasTransicao?.[String(ano)];
  const aliquotaSemTrava = roundMoney(maxZero(input.aliquotaPadraoOverridePercent ?? rate?.totalPercent ?? 28));
  // D10: meta de 26,5% desligada por padrão, cenário rotulado.
  const aplicarTrava265 = input.aplicarTrava265 === true && input.aliquotaPadraoOverridePercent == null;
  const aliquotaPadraoAno = aplicarTrava265 && aliquotaSemTrava > 26.5 ? 26.5 : aliquotaSemTrava;
  const observacoesLegais = [];
  if (aliquotaSemTrava > 26.5) observacoesLegais.push(aplicarTrava265
    ? `Cenário COM a meta de 26,5% da LC 214/2025 (art. 475), por opção explícita; sem a meta a soma estimada seria ${aliquotaSemTrava}%. A redução depende do Congresso.`
    : `Cenário SEM a meta de 26,5%: soma estimada de ${aliquotaSemTrava}% (estimativa, sem resolução fixadora). A meta do art. 475 da LC 214/2025 não é redução automática.`);
  if (ano >= 2028) observacoesLegais.push(`Alíquota de ${ano} é estimativa de referência; a Resolução do Senado nº 61/2026 vale só para 2027.`);
  if (janFev27) observacoesLegais.push(AVISO_JAN_FEV_2027);
  if (ano === 2027) observacoesLegais.push(NOTA_LIMITE_DOCUMENTO_FISCAL_ATOS_12_15_27);
  if (ano === 2026) observacoesLegais.push('2026 é ano-teste: cobrança de CBS/IBS dispensada (art. 348); imóveis seguem o regime atual neste resultado.');
  observacoesLegais.push('Redutores sociais fixos nos valores originais da LC 214/2025 (R$ 100 mil / R$ 30 mil / R$ 600), sujeitos à atualização pelo IPCA (Ato Conjunto RFB/CGIBS nº 13/2026); nenhuma correção foi aplicada nem confirmada nesta conta.');
  observacoesLegais.push('Esta calculadora não aplica o parcelamento do solo do art. 462 nem a locação/cessão/arrendamento do art. 463 da LC 214/2025: as alíquotas agregadas desses regimes só constam da tabela do Ato Conjunto RFB/CGIBS nº 29/2026. Aqui, venda e locação seguem o regime geral imobiliário ou o RET declarado.');
  if (operationType === 'LOCACAO') {
    observacoesLegais.push('Locação calculada sobre o valor informado: locação/cessão/arrendamento não oneroso ou abaixo do mercado tem base por percentual mensal do valor de referência do CIB (Ato Conjunto RFB/CGIBS nº 25/2026: residencial 0,35%–0,80%; não residencial 0,45%–1,00%; rural 0,30%–0,65%), que esta calculadora não aplica.');
    observacoesLegais.push('Locação de até 90 dias pode seguir a regra de hotelaria; contrato antigo (até a publicação da LC 214/2025) pode ter opção de 3,65% sobre a receita bruta (art. 487). Nenhuma das duas foi aplicada sem declaração.');
  }
  const itbiMunicipal = operationType === 'VENDA' ? roundMoney((valorOperacao * maxZero(input.aliquotaItbiPercent ?? 0)) / 100) : 0;
  if (operationType === 'VENDA' && input.aliquotaItbiPercent == null) observacoesLegais.push('ITBI em R$ 0,00 por alíquota municipal não informada (não presumida); o ITBI é do comprador e fica fora da base de IBS/CBS.');
  const semCbsIbs = ano === 2026 || janFev27;

  const baseRetorno = {
    operationType, taxpayerProfile, ano, mes, janFev2027: janFev27, valorOperacao,
    aliquotaPadraoAnoPercent: aliquotaPadraoAno, aliquotaSemTravaPercent: aliquotaSemTrava,
    trava265: aliquotaSemTrava > 26.5 ? { somaSemTravaPercent: aliquotaSemTrava, metaPercent: 26.5, aplicada: aplicarTrava265, rotulo: 'Meta da LC 214/2025, art. 475' } : null,
    itbiMunicipal, observacoesLegais
  };

  if (taxpayerProfile === 'PF_NAO_CONTRIBUINTE') {
    observacoesLegais.push('Pessoa física declarada não contribuinte: critérios de receita/quantidade de imóveis não foram testados pelo sistema; confirme o enquadramento (LC 214/2025, arts. 21 e 251 ss.).');
    return { ...baseRetorno, isContribuinteIbsCbs: false, redutorAjusteAplicado: 0, redutorSocialAplicado: 0,
      baseLiquida: 0, percentualReducaoAliquota: 0, aliquotaEfetivaIbsCbsPercent: 0,
      ibsCbsBruto: 0, creditosAplicados: 0, saldoCredorIbsCbs: 0, ibsCbsLiquido: 0,
      totalSemItbi: 0, totalTributosOperacao: itbiMunicipal,
      cargaEfetivaTotalPercent: roundMoney(safeDivide(itbiMunicipal * 100, valorOperacao)), retAplicado: false,
      memoriaCalculo: [{ label: 'IBS/CBS', formula: 'PF não contribuinte declarada', valor: 0 },
        ...(itbiMunicipal > 0 ? [{ label: 'ITBI municipal (comprador)', formula: `${formatBrl(valorOperacao)} × ${maxZero(input.aliquotaItbiPercent)}%`, valor: itbiMunicipal }] : [])] };
  }

  if (operationType === 'VENDA' && retOption !== 'NENHUM' && !semCbsIbs) {
    const agregadaRet2027 = ano === 2027
      ? aliquotaAgregada2027(retOption === 'RET_4_GERAL' ? 'incorporacaoRet461I' : 'incorporacaoRet461II') : null;
    const ibsCbsPct = agregadaRet2027 ? agregadaRet2027.totalPercent : retOption === 'RET_4_GERAL' ? 2.08 : 0.53;
    const irpjCsllPct = retOption === 'RET_4_GERAL' ? 1.92 : 0.47;
    const ibsCbsValor = roundMoney((valorOperacao * ibsCbsPct) / 100);
    const irpjCsllValor = roundMoney((valorOperacao * irpjCsllPct) / 100);
    observacoesLegais.push(agregadaRet2027
      ? `RET em 2027 (Ato Conjunto RFB/CGIBS nº 29/2026, art. 5º): agregada de ${agregadaRet2027.totalPercent}% = CBS ${agregadaRet2027.cbsPercent}% + IBS estadual ${agregadaRet2027.ibsEstadualPercent}% + IBS municipal ${agregadaRet2027.ibsMunicipalPercent}%, conforme a opção declarada; créditos e redutores não se aplicam neste regime. Confira o enquadramento e o patrimônio de afetação.`
      : 'RET: percentuais de IBS/CBS e IRPJ/CSLL conforme a opção declarada; créditos e redutores não se aplicam neste regime. Confira o enquadramento e o patrimônio de afetação.');
    return { ...baseRetorno, isContribuinteIbsCbs: true, redutorAjusteAplicado: 0, redutorSocialAplicado: 0,
      baseLiquida: valorOperacao, percentualReducaoAliquota: 0, aliquotaEfetivaIbsCbsPercent: ibsCbsPct,
      ibsCbsBruto: ibsCbsValor, creditosAplicados: 0, saldoCredorIbsCbs: 0, ibsCbsLiquido: ibsCbsValor,
      retAplicado: true, retIrpjCsllValor: irpjCsllValor, retAliquotaAgregada2027: agregadaRet2027,
      alertaRetPrazo: ano >= 2029 ? 'Atenção (LC 214/2025, art. 485): a opção pelo RET e o patrimônio de afetação exigem formalização até 31/12/2028.' : null,
      totalSemItbi: sumMoney(ibsCbsValor, irpjCsllValor),
      totalTributosOperacao: sumMoney(ibsCbsValor, irpjCsllValor, itbiMunicipal),
      cargaEfetivaTotalPercent: roundMoney(safeDivide(sumMoney(ibsCbsValor, irpjCsllValor, itbiMunicipal) * 100, valorOperacao)),
      memoriaCalculo: [
        { label: `RET IBS/CBS (${ibsCbsPct}%)`, formula: `${formatBrl(valorOperacao)} × ${ibsCbsPct}%`, valor: ibsCbsValor },
        { label: `RET IRPJ/CSLL (${irpjCsllPct}%)`, formula: `${formatBrl(valorOperacao)} × ${irpjCsllPct}%`, valor: irpjCsllValor },
        ...(itbiMunicipal > 0 ? [{ label: 'ITBI municipal (comprador)', formula: `${formatBrl(valorOperacao)} × ${maxZero(input.aliquotaItbiPercent)}%`, valor: itbiMunicipal }] : [])
      ] };
  }

  const redutorAjuste = operationType === 'VENDA' ? roundMoney(maxZero(input.redutorAjuste)) : 0;
  if (operationType === 'VENDA' && input.redutorAjuste == null) observacoesLegais.push('Redutor de ajuste em R$ 0,00 por não informado (custo/valor de aquisição dedutível); informe-o se existir.');
  if (operationType === 'VENDA') observacoesLegais.push('Redutor de ajuste só entra pelo valor informado: a estimativa de valor de mercado do imóvel sem valor de referência em 31/12/2026 para o redutor inicial (Ato Conjunto RFB/CGIBS nº 11/2026), a alocação de créditos por empreendimento/CIB-Obra e a vedação de crédito das contrapartidas do redutor (Ato nº 20/2026) e o recálculo do redutor estimado na conclusão da obra e anual pelo IPCA (Ato nº 21/2026) não são calculados aqui.');
  observacoesLegais.push('Limite declarado: fora do RET, IRPJ e CSLL sobre a operação imobiliária NÃO estão incluídos neste total (só IBS/CBS e, se informado, ITBI). No RET, os percentuais de IRPJ/CSLL aparecem separados.');
  // D11: redutor de R$ 600 é só da locação RESIDENCIAL (art. 260). Comercial,
  // usado/comercial ou tipo não declarado: sem redutor, declarado.
  const locacaoResidencial = operationType === 'LOCACAO' && (input.isResidentialRental === true || ['RESIDENCIAL_NOVO', 'RESIDENCIAL', 'LOTE_RESIDENCIAL'].includes(propertyType));
  const redutorSocial = operationType === 'VENDA'
    ? propertyType === 'RESIDENCIAL_NOVO' ? 100000 : propertyType === 'LOTE_RESIDENCIAL' ? 30000 : 0
    : locacaoResidencial ? 600 : 0;
  if (operationType === 'LOCACAO' && !locacaoResidencial) observacoesLegais.push('Locação sem redutor social de R$ 600: ele é só da locação residencial (LC 214/2025, art. 260); comercial ou tipo não declarado não recebe.');
  const baseLiquida = roundMoney(Math.max(0, valorOperacao - redutorAjuste - redutorSocial));
  const reducaoAliquotaPct = operationType === 'VENDA' ? 50 : 70;
  const fator = operationType === 'VENDA' ? 0.5 : 0.3;
  const aliqEfetiva = semCbsIbs ? 0 : aliquotaPadraoAno * fator;
  const ibsCbsBruto = roundMoney((baseLiquida * aliqEfetiva) / 100);
  const creditosInformados = roundMoney(maxZero(input.creditosInsumos));
  const creditos = Math.min(ibsCbsBruto, creditosInformados);
  const saldoCredorIbsCbs = roundMoney(Math.max(0, creditosInformados - ibsCbsBruto));
  const ibsCbsLiquido = roundMoney(ibsCbsBruto - creditos);
  if (saldoCredorIbsCbs > 0) observacoesLegais.push(`Créditos (${formatBrl(creditosInformados)}) acima do débito: saldo credor de ${formatBrl(saldoCredorIbsCbs)} declarado.`);
  const totalSemItbi = ibsCbsLiquido;
  const total = sumMoney(ibsCbsLiquido, itbiMunicipal);
  const memoriaCalculo = [
    { label: 'Valor da operação', tipo: 'base', formula: 'Valor informado', valor: valorOperacao },
    ...(redutorAjuste > 0 ? [{ label: 'Redutor de ajuste', formula: 'Custo/valor de aquisição dedutível informado', valor: -redutorAjuste }] : []),
    ...(redutorSocial > 0 ? [{ label: `Redutor social (LC 214/2025, art. ${operationType === 'LOCACAO' ? '260' : '259'})`, formula: operationType === 'LOCACAO' ? 'Locação residencial, por mês e por imóvel' : propertyType === 'RESIDENCIAL_NOVO' ? 'Imóvel residencial novo' : 'Lote residencial', valor: -redutorSocial }] : []),
    { label: 'Base líquida', tipo: 'base', formula: `${formatBrl(valorOperacao)} − ${formatBrl(redutorAjuste)} − ${formatBrl(redutorSocial)} = ${formatBrl(baseLiquida)}`, valor: baseLiquida },
    { label: `IBS/CBS bruto (${roundMoney(aliqEfetiva).toFixed(2).replace('.', ',')}%)`, formula: semCbsIbs ? 'Sem cobrança nova neste período' : `${formatBrl(baseLiquida)} × ${aliquotaPadraoAno}% × ${fator} (redução de ${reducaoAliquotaPct}%)`, valor: ibsCbsBruto },
    ...(creditosInformados > 0 ? [{ label: 'Créditos de insumos aplicados', formula: `− min(${formatBrl(creditosInformados)}, débito ${formatBrl(ibsCbsBruto)})${saldoCredorIbsCbs > 0 ? `; saldo ${formatBrl(saldoCredorIbsCbs)}` : ''}`, valor: -creditos }] : []),
    ...(itbiMunicipal > 0 ? [{ label: 'ITBI municipal (comprador, fora da base)', formula: `${formatBrl(valorOperacao)} × ${maxZero(input.aliquotaItbiPercent)}%`, valor: itbiMunicipal }] : [])
  ];
  return { ...baseRetorno, isContribuinteIbsCbs: true, redutorAjusteAplicado: redutorAjuste,
    redutorSocialAplicado: redutorSocial, baseLiquida, percentualReducaoAliquota: reducaoAliquotaPct,
    aliquotaEfetivaIbsCbsPercent: roundMoney(aliqEfetiva), ibsCbsBruto, creditosAplicados: creditos,
    saldoCredorIbsCbs, ibsCbsLiquido, retAplicado: false, totalSemItbi, totalTributosOperacao: total,
    cargaEfetivaTotalPercent: roundMoney(safeDivide(total * 100, valorOperacao)), memoriaCalculo };
}

// =========================================================================
// Motor de Perfil Fiscal (RBT12, RBA, FS12, Fator R e Alertas)
// Portado de CompanyProfileEngine.kt
// =========================================================================
export function calculateCompanyProfile(company, records = [], competenciaAlvo = null) {
  const now = new Date();
  const alvo =
    competenciaAlvo && /^\d{4}-\d{2}/.test(competenciaAlvo)
      ? competenciaAlvo.slice(0, 7)
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [alvoY, alvoM] = alvo.split('-').map(Number);
  const alvoIdx = alvoY * 12 + (alvoM - 1);

  const byIdx = new Map();
  for (const r of records) {
    if (!r.competencia || !/^\d{4}-\d{2}/.test(r.competencia)) continue;
    const [y, m] = r.competencia.slice(0, 7).split('-').map(Number);
    const idx = y * 12 + (m - 1);
    const recTotal =
      maxZero(r.comercioNormal) +
      maxZero(r.comercioSt) +
      maxZero(r.comercioMonofasico) +
      maxZero(r.industriaNormal) +
      maxZero(r.servicoAnexoIII) +
      maxZero(r.servicoAnexoIV) +
      maxZero(r.servicoAnexoV) +
      maxZero(r.servicoIssRetido) +
      maxZero(r.exportacaoImune);
    const prev = byIdx.get(idx) || { rec: 0, folha: 0 };
    byIdx.set(idx, { rec: prev.rec + recTotal, folha: prev.folha + maxZero(r.folhaSalarios) });
  }

  let rbt12 = 0;
  let fs12 = 0;
  let rba = 0;
  for (const [idx, val] of byIdx.entries()) {
    if (idx >= alvoIdx - 12 && idx <= alvoIdx - 1) {
      rbt12 += val.rec;
      fs12 += val.folha;
    }
    const y = Math.floor(idx / 12);
    if (y === alvoY && idx <= alvoIdx) {
      rba += val.rec;
    }
  }

  rbt12 = roundMoney(rbt12);
  fs12 = roundMoney(fs12);
  rba = roundMoney(rba);
  const fatorR = safeDivide(fs12, rbt12);
  const fatorRPercent = roundMoney(fatorR * 100);

  const alertas = [];
  const regime = company.regime || 'SIMPLES_NACIONAL';
  const isMeiCaminhoneiro = Boolean(company.isMeiCaminhoneiro);

  if (regime === 'MEI') {
    const limite = meiLimiteAnual(alvoY, { caminhoneiro: isMeiCaminhoneiro });
    const limite20 = roundMoney(limite * 1.2);
    if (rba > limite20) {
      alertas.push({
        tipo: 'MEI_EXCESSO_20_PORCENTO',
        nivel: 'CRITICO',
        titulo: `Desenquadramento Retroativo do ${isMeiCaminhoneiro ? 'MEI Caminhoneiro' : 'MEI'} (+20%)`,
        mensagem: `RBA de ${alvoY} de ${formatBrl(rba)} ultrapassou ${formatBrl(limite20)} (> 20% do teto de ${formatBrl(limite)} de ${alvoY}). ${AVISO_CONDICAO_MEI}`,
        valorAtual: rba,
        limite: limite20
      });
    } else if (rba > limite) {
      alertas.push({
        tipo: 'MEI_LIMITE_ANUAL',
        nivel: 'ALERTA',
        titulo: `Limite Anual do ${isMeiCaminhoneiro ? 'MEI Caminhoneiro' : 'MEI'} Ultrapassado`,
        mensagem: `RBA de ${alvoY} de ${formatBrl(rba)} superou o teto de ${formatBrl(limite)} de ${alvoY}. Prepare migração para Simples Nacional. ${AVISO_CONDICAO_MEI}`,
        valorAtual: rba,
        limite
      });
    }
  } else if (regime === 'SIMPLES_NACIONAL') {
    if (rbt12 > 3600000) {
      alertas.push({
        tipo: 'SIMPLES_SUBLIMITE_ESTADUAL',
        nivel: 'ALERTA',
        titulo: 'Excesso de Sublimite Estadual (ICMS/ISS)',
        mensagem: `RBT12 de ${formatBrl(rbt12)} superou R$ 3.600.000,00. ICMS e ISS devem ser apurados fora do DAS.`,
        valorAtual: rbt12,
        limite: 3600000
      });
    }
    // D21: teto é por ano-calendário (receita acumulada no ano), não RBT12.
    // Acima de 20%: exclusão no mês seguinte; até 20%: no ano seguinte
    // (LC 123/2006, art. 3º, II, §§ 9º e 9º-A).
    if (rba > 5760000) {
      alertas.push({
        tipo: 'SIMPLES_EXCESSO_20_PORCENTO', nivel: 'CRITICO',
        titulo: 'Excesso > 20% do teto do Simples no ano-calendário',
        mensagem: `Receita acumulada em ${alvoY} de ${formatBrl(rba)} superou R$ 5.760.000,00 (teto + 20%): exclusão a partir do mês seguinte ao excesso.`,
        valorAtual: rba, limite: 5760000
      });
    } else if (rba > 4800000) {
      alertas.push({
        tipo: 'SIMPLES_TETO_FEDERAL', nivel: 'CRITICO',
        titulo: 'Teto do Simples ultrapassado no ano-calendário',
        mensagem: `Receita acumulada em ${alvoY} de ${formatBrl(rba)} superou R$ 4.800.000,00 em até 20%: exclusão a partir do ano-calendário seguinte.`,
        valorAtual: rba, limite: 4800000
      });
    }
  }

  return {
    competenciaAlvo: alvo,
    rbt12,
    rba,
    fs12,
    fatorR,
    fatorRPercent,
    alertas
  };
}

// =========================================================================
// Motor de Reequilíbrio de Contratos (Lei 14.133/2021 & Acórdão TCU 2622/2013)
// Portado integralmente de ContractRebalanceEngine.kt
// =========================================================================
export function calculateBdi(c = {}) {
  const t = toNum(c.t, 0);
  const tPorFora = toNum(c.tPorFora, 0);
  if (t < 0) throw new Error('A soma dos tributos (T) no BDI não pode ser negativa.');
  if (t >= 1) throw new Error('A soma dos tributos (T) deve ser estritamente menor que 1 (100%).');
  if (tPorFora < 0) throw new Error('Os tributos por fora (CBS/IBS) no BDI não podem ser negativos.');

  const num1 = 1 + maxZero(c.ac) + maxZero(c.s) + maxZero(c.r) + maxZero(c.g);
  const num2 = 1 + maxZero(c.df);
  const num3 = 1 + maxZero(c.l);
  const fatorSemPorFora = (num1 * num2 * num3) / (1 - t);
  return fatorSemPorFora * (1 + tPorFora) - 1;
}

// D09: tributo por fora em contrato público de 2027 (a partir de março):
// CBS padrão 10,4% (referência 10,5% − 0,1 p.p.; Ato Conjunto RFB/CGIBS
// nº 29/2026, que confirma a Resolução do Senado nº 61/2026) com redutor
// uniforme de 39,7% do art. 6º do Ato sobre CBS, IBS estadual e IBS
// municipal (administração direta, autarquias e fundações, inclusive
// importações; exceções do art. 442, § 1º; cumulativo), com arredondamento
// ao milésimo de p.p. (art. 7º): CBS 10,4% × 0,603 = 6,2712% → 6,271% e
// IBS 0,05% × 0,603 = 0,03015% → 0,030% por parcela; total 6,331%, sobre
// a base SEM o ISS (LC 214/2025,
// art. 12, § 2º, V). Exceções do art. 472, parágrafo único (Simples/MEI,
// compra presencial com dispensa): sem redutor. Premissa declarada:
// contratantePublico=true significa administração direta, autarquia ou
// fundação, salvo contratanteTipo declarado em contrário.
export function tributoPorForaContratoPublico({ ano = 2027, mes = null, contratantePublico = false, fornecedorSimplesMei = false, compraPresencialDispensa = false, issPercent = 0,
  contratanteTipo = null, importacao = false, excecaoArt442Par1 = false, leiEspecificaCbsPercent = null, outraReducaoPercent = 0 } = {}) {
  const a = Math.round(toNum(ano, 2027));
  if (!contratantePublico) return null;
  if (isJanFev2027(a, mes)) return { tPorFora: 0, cbsPercent: 0, ibsPercent: 0, ibsEstadualPercent: 0, ibsMunicipalPercent: 0, totalPercent: 0, redutorPercent: 0, aviso: AVISO_JAN_FEV_2027, fonte: FONTE_ATO_CONJUNTO_29_2026 };
  if (a !== 2027) return { tPorFora: null, aviso: `Redutor de compras públicas fixado só para 2027 (Resolução do Senado nº 61/2026; Ato Conjunto RFB/CGIBS nº 29/2026); para ${a} o percentual por fora informado é estimativa declarada.` };
  const excecao472 = fornecedorSimplesMei || compraPresencialDispensa;
  const red = redutorComprasPublicas2027({ leiEspecificaPercent: leiEspecificaCbsPercent, contratanteTipo,
    importacao, excecaoArt442Par1: excecaoArt442Par1 || excecao472, outraReducaoPercent });
  const cbsPercent = red.cbsFinalPercent;
  const ibsPercent = red.ibsFinalPercent;
  const iss = clamp(issPercent, 0, 100);
  const tPorFora = ((cbsPercent + ibsPercent) / 100) * (1 - iss / 100);
  const semRedutor = red.redutorPercent === 0;
  return { tPorFora, cbsPercent, cbsBasePercent: red.cbsBasePercent, ibsPercent,
    ibsEstadualPercent: red.ibsEstadualFinalPercent, ibsMunicipalPercent: red.ibsMunicipalFinalPercent,
    totalPercent: red.totalFinalPercent,
    redutorPercent: red.redutorPercent, outraReducaoPercent: red.outraReducaoPercent, issPercent: iss,
    premissa: red.premissa, fonte: FONTE_ATO_CONJUNTO_29_2026,
    aviso: excecao472
      ? `Contrato público de 2027 sem o redutor de 39,7% por exceção declarada (fornecedor do Simples/MEI ou compra presencial com dispensa, art. 472, parágrafo único, da LC 214/2025); CBS de ${cbsPercent}% + IBS de ${ibsPercent}% (${red.ibsEstadualFinalPercent}% estadual + ${red.ibsMunicipalFinalPercent}% municipal), fora da base do ISS. Fonte das alíquotas: Ato Conjunto RFB/CGIBS nº 29/2026.`
      : semRedutor
        ? `Contrato público de 2027 sem o redutor de 39,7%: ${red.premissa} CBS de ${cbsPercent}% + IBS de ${ibsPercent}% (${red.ibsEstadualFinalPercent}% estadual + ${red.ibsMunicipalFinalPercent}% municipal), fora da base do ISS. Fonte das alíquotas: Ato Conjunto RFB/CGIBS nº 29/2026. Reequilíbrio exige prova da carga efetiva, incluindo créditos (arts. 373 a 377).`
        : `Contrato público de 2027: CBS de ${red.cbsBasePercent}% com redutor de 39,7% (Ato Conjunto RFB/CGIBS nº 29/2026, art. 6º; Resolução do Senado nº 61/2026) = ${cbsPercent}%, mais IBS com o mesmo redutor de ${ibsPercent}% (${red.ibsEstadualFinalPercent}% estadual + ${red.ibsMunicipalFinalPercent}% municipal), total de ${red.totalFinalPercent}%, sobre a base sem o ISS de ${iss}% (LC 214/2025, art. 12, § 2º, V). ${red.premissa} Reequilíbrio exige prova da carga efetiva, incluindo créditos (arts. 373 a 377).` };
}

export function rebalanceContract(input = {}) {
  const observacoesLegais = [];
  const bdiReeqInput = { ...(input.bdiReequilibrado || {}) };
  const pub = tributoPorForaContratoPublico({
    ano: input.ano ?? 2027, mes: input.mes, contratantePublico: input.contratantePublico === true,
    fornecedorSimplesMei: input.fornecedorSimplesMei === true,
    compraPresencialDispensa: input.compraPresencialDispensa === true,
    issPercent: input.issPercent ?? 0,
    contratanteTipo: input.contratanteTipo ?? null, importacao: input.importacao === true,
    excecaoArt442Par1: input.excecaoArt442Par1 === true,
    leiEspecificaCbsPercent: input.leiEspecificaCbsPercent ?? null,
    outraReducaoPercent: input.outraReducaoPercent ?? 0
  });
  if (pub) {
    observacoesLegais.push(pub.aviso);
    if (Math.round(toNum(input.ano ?? 2027, 2027)) === 2027) observacoesLegais.push(NOTA_LIMITE_DOCUMENTO_FISCAL_ATOS_12_15_27);
    if (pub.tPorFora != null) bdiReeqInput.tPorFora = pub.tPorFora;
  } else if (toNum(bdiReeqInput.tPorFora, 0) > 0) {
    observacoesLegais.push('Tributo por fora informado por você, sem enquadramento de contrato público declarado; confira se há redutor de compras públicas aplicável (2027: 39,7% sobre CBS, IBS estadual e IBS municipal). Reequilíbrio exige prova da carga efetiva, incluindo créditos (LC 214/2025, arts. 373 a 377).');
  }
  const bdiOrigDec = calculateBdi(input.bdiOriginal || {});
  const bdiReeqDec = calculateBdi(bdiReeqInput);

  const bdiOrigPct = roundMoney(bdiOrigDec * 100);
  const bdiReeqPct = roundMoney(bdiReeqDec * 100);
  const variacaoBdiPp = roundMoney(bdiReeqPct - bdiOrigPct);

  const fatorOrig = 1 + bdiOrigDec;
  const fatorReeq = 1 + bdiReeqDec;
  const variacaoIndicePercent = toNum(input.variacaoIndicePercent, 0);
  const fatorIndice = 1 + variacaoIndicePercent / 100;

  // QA R3-D10: dinheiro em centavos inteiros do custo ao total (sem float32).
  const itens = (input.itens || []).map((item, idx) => {
    if (toNum(item.quantidade, 0) < 0 || toNum(item.custoUnitarioBase, 0) < 0) throw new Error('Quantidade e custo do item não podem ser negativos.');
    const qtd = maxZero(item.quantidade);
    const custoBase = maxZero(item.custoUnitarioBase);
    const custoCents = toCents(custoBase);
    const pOrigC = Math.round(custoCents * fatorOrig);
    const pReeqC = Math.round(custoCents * fatorReeq);
    const pIndiceC = Math.round(pReeqC * fatorIndice);
    const pOrig = fromCents(pOrigC);
    const pReeq = fromCents(pReeqC);
    const pIndice = fromCents(pIndiceC);
    const tOrig = fromCents(Math.round(pOrigC * qtd));
    const tReeq = fromCents(Math.round(pReeqC * qtd));
    const tIndice = fromCents(Math.round(pIndiceC * qtd));
    return {
      id: item.id || String(idx + 1),
      descricao: item.descricao || `Item ${idx + 1}`,
      unidade: item.unidade || 'UN',
      quantidade: qtd,
      custoUnitarioBase: roundMoney(custoBase),
      precoUnitarioOriginal: pOrig,
      precoUnitarioReequilibrado: pReeq,
      precoUnitarioComIndice: pIndice,
      totalOriginal: tOrig,
      totalReequilibrado: tReeq,
      totalComIndice: tIndice,
      diferencaItemTributaria: fromCents(toCents(tReeq) - toCents(tOrig))
    };
  });

  const valorGlobalOriginal = fromCents(itens.reduce((acc, i) => acc + toCents(i.totalOriginal), 0));
  const valorGlobalReequilibrado = fromCents(itens.reduce((acc, i) => acc + toCents(i.totalReequilibrado), 0));
  const valorGlobalComIndice = fromCents(itens.reduce((acc, i) => acc + toCents(i.totalComIndice), 0));
  const impactoGlobalTributario = fromCents(toCents(valorGlobalReequilibrado) - toCents(valorGlobalOriginal));
  const impactoGlobalPercentual = roundMoney(safeDivide(impactoGlobalTributario * 100, valorGlobalOriginal));

  const bdiOrig = input.bdiOriginal || {};
  const bdiReeq = bdiReeqInput;
  const memoriaCalculo = [
    {
      label: 'BDI Original (Acórdão TCU 2622/2013)',
      formula: `((1 + ${(toNum(bdiOrig.ac) * 100).toFixed(2)}% + ${(toNum(bdiOrig.s) * 100).toFixed(2)}% + ${(toNum(bdiOrig.r) * 100).toFixed(2)}% + ${(toNum(bdiOrig.g) * 100).toFixed(2)}%) × (1 + ${(toNum(bdiOrig.df) * 100).toFixed(2)}%) × (1 + ${(toNum(bdiOrig.l) * 100).toFixed(2)}%)) ÷ (1 − ${(toNum(bdiOrig.t) * 100).toFixed(2)}%) − 1`,
      valor: bdiOrigPct,
      isPercent: true
    },
    {
      label: 'BDI Reequilibrado (com tributos por fora)',
      formula: `((... ÷ (1 − ${(toNum(bdiReeq.t) * 100).toFixed(2)}%)) × (1 + ${(toNum(bdiReeq.tPorFora) * 100).toFixed(2)}%) − 1)`,
      valor: bdiReeqPct,
      isPercent: true
    },
    {
      label: 'Valor global original',
      formula: `Custo base × (1 + ${bdiOrigPct.toFixed(2)}%)`,
      valor: valorGlobalOriginal
    },
    {
      label: 'Valor global reequilibrado',
      formula: `Custo base × (1 + ${bdiReeqPct.toFixed(2)}%)`,
      valor: valorGlobalReequilibrado
    },
    {
      label: `Valor global com ${input.indiceReajuste || 'IPCA'} (${roundMoney(variacaoIndicePercent).toFixed(2)}%)`,
      formula: `${formatBrl(valorGlobalReequilibrado)} × (1 + ${roundMoney(variacaoIndicePercent).toFixed(2)}%)`,
      valor: valorGlobalComIndice
    }
  ];

  return {
    bdiOriginalPercent: bdiOrigPct,
    bdiReequilibradoPercent: bdiReeqPct,
    variacaoBdiPontosPercentuais: variacaoBdiPp,
    fatorMultiplicadorTributario: safeDivide(fatorReeq, fatorOrig),
    valorGlobalOriginal,
    valorGlobalReequilibrado,
    impactoGlobalTributario,
    impactoGlobalPercentual,
    indiceReajuste: input.indiceReajuste || 'IPCA',
    variacaoIndicePercent: roundMoney(variacaoIndicePercent),
    valorGlobalComIndice,
    diferencaTotalComIndice: fromCents(toCents(valorGlobalComIndice) - toCents(valorGlobalOriginal)),
    tributoPorForaPublico: pub, observacoesLegais,
    itens,
    memoriaCalculo
  };
}

// =========================================================================
// Envelope de Backup: formato ferramentas-reforma-tributaria-backup-v1.
export const BACKUP_FORMAT = 'ferramentas-reforma-tributaria-backup-v1';
// =========================================================================
export function computeBackupChecksum(companyProfile) {
  return crypto.createHash('sha256').update(JSON.stringify(companyProfile)).digest('hex');
}

export function buildBackupEnvelope(companyProfile) {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: '1.0.0',
    exportedAtIso: new Date().toISOString(),
    checksumSha256: computeBackupChecksum(companyProfile),
    companyProfile
  };
}
