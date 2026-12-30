// Alíquotas de 2027 parametrizadas — Ato Conjunto RFB/CGIBS nº 29,
// de 29/12/2026. Fonte primária (PDF oficial do CGIBS):
// https://cgibs.gov.br/upload/arquivos/202612/29230730-ato-conjunto-rfb-cgibs-29-29-12-dou.pdf
//
// Premissas explícitas (nada presumido além do texto verificado):
// - Efeitos para fatos geradores de 01/01/2027 a 31/12/2027; vigência na
//   publicação no DOU e no CGIBS.
// - O Ato NÃO altera calendário de cobrança, Simples Nacional, base de
//   cálculo, crédito nem enquadramento. Notícia não vira regra: o
//   calendário jan–fev/2027 já existente neste repositório não muda aqui.
// - CBS de referência de 10,5%; a aplicável é a da lei específica referida
//   no art. 466 do Decreto nº 12.955/2026 menos 0,1 p.p.; sem lei
//   específica declarada, 10,4%.
// - Ajuste proporcional dos regimes diferenciados (e, nos específicos,
//   observadas as bases próprias) entra ANTES de outra redução.
// - Combustíveis (arts. 259 a 268 da LC 214/2025): sem a redução do caput;
//   IBS sobre o valor da operação monofásica; o IBS recolhido pode ser
//   deduzido da CBS.
// - Redutor de 39,7% (art. 6º): compras da administração direta, autarquias
//   e fundações, inclusive importações, exceções do art. 442, § 1º, e
//   cumulativo com outra redução declarada.
// - Arredondamento ao milésimo de ponto percentual (art. 7º) nas alíquotas
//   fixadas/ajustadas pelo Ato. Limite declarado: o produto já existente
//   do redutor (10,4% × 0,603 = 6,2712%) é mantido em quatro casas, como
//   nos casos-ouro anteriores; o resumo verificado do art. 7º não diz que
//   ele arredonda esse produto.

export const FONTE_ATO_CONJUNTO_29_2026 = {
  ato: 'Ato Conjunto RFB/CGIBS nº 29, de 29/12/2026',
  url: 'https://cgibs.gov.br/upload/arquivos/202612/29230730-ato-conjunto-rfb-cgibs-29-29-12-dou.pdf',
  efeitosFatosGeradores: '2027-01-01 a 2027-12-31',
  vigencia: 'publicação no DOU e no CGIBS',
  limite: 'Não altera calendário, Simples Nacional, base de cálculo, crédito nem enquadramento.'
};

export const ALIQUOTAS_2027_ATO29 = {
  cbsReferenciaPercent: 10.5,
  cbsReducaoLeiEspecificaPp: 0.1,
  cbsPadraoSemLeiEspecificaPercent: 10.4,
  ibsEstadualPercent: 0.05,
  ibsMunicipalPercent: 0.05,
  ibsDistritalPercent: 0.1,
  redutorComprasPublicasPercent: 39.7,
  // Art. 5º — alíquotas agregadas (CBS / IBS estadual / IBS municipal).
  agregadas: {
    servicosFinanceiros: { rotulo: 'Serviços financeiros', cbsPercent: 10.746, ibsEstadualPercent: 0.052, ibsMunicipalPercent: 0.052, totalPercent: 10.85 },
    servicosFinanceirosComIss: { rotulo: 'Serviços financeiros com ISS', cbsPercent: 8.766, ibsEstadualPercent: 0.042, ibsMunicipalPercent: 0.042, totalPercent: 8.85 },
    fgts: { rotulo: 'FGTS', cbsPercent: 0.99, ibsEstadualPercent: 0.005, ibsMunicipalPercent: 0.005, totalPercent: 1 },
    incorporacaoRet461I: { rotulo: 'Incorporação imobiliária — RET, art. 461, I', cbsPercent: 2.06, ibsEstadualPercent: 0.01, ibsMunicipalPercent: 0.01, totalPercent: 2.08 },
    incorporacaoRet461II: { rotulo: 'Incorporação imobiliária — RET, art. 461, II', cbsPercent: 0.524, ibsEstadualPercent: 0.003, ibsMunicipalPercent: 0.003, totalPercent: 0.53 },
    parcelamentoSolo462: { rotulo: 'Parcelamento do solo — art. 462', cbsPercent: 3.616, ibsEstadualPercent: 0.017, ibsMunicipalPercent: 0.017, totalPercent: 3.65 },
    locacaoCessaoArrendamento463: { rotulo: 'Locação, cessão e arrendamento — art. 463', cbsPercent: 3.616, ibsEstadualPercent: 0.017, ibsMunicipalPercent: 0.017, totalPercent: 3.65 }
  },
  fonte: FONTE_ATO_CONJUNTO_29_2026
};

function num(v, fallback = 0) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}
function cents(n) { return Math.round(num(n) * 100); }
function money(n) { return Math.round(cents(n)) / 100; }

// Art. 7º: milésimo de ponto percentual.
export function arredondarMilesimoPp(percent) {
  return Math.round(num(percent) * 1000) / 1000;
}

// CBS aplicável em 2027. Sem lei específica declarada: 10,4% (referência
// de 10,5% menos 0,1 p.p.). Com lei específica declarada (art. 466 do
// Decreto nº 12.955/2026): alíquota declarada menos 0,1 p.p.
export function cbsAplicavel2027({ leiEspecificaPercent = null } = {}) {
  if (leiEspecificaPercent === null || leiEspecificaPercent === undefined || leiEspecificaPercent === '') {
    return { cbsPercent: ALIQUOTAS_2027_ATO29.cbsPadraoSemLeiEspecificaPercent,
      premissa: 'Sem lei específica declarada: CBS de 10,4% (referência de 10,5% menos 0,1 p.p.).',
      fonte: FONTE_ATO_CONJUNTO_29_2026 };
  }
  const lei = num(leiEspecificaPercent, NaN);
  if (!Number.isFinite(lei) || lei < ALIQUOTAS_2027_ATO29.cbsReducaoLeiEspecificaPp) {
    throw new Error('Alíquota da lei específica declarada deve ser de pelo menos 0,1% para a redução de 0,1 p.p. do Ato Conjunto nº 29/2026.');
  }
  return { cbsPercent: arredondarMilesimoPp(lei - ALIQUOTAS_2027_ATO29.cbsReducaoLeiEspecificaPp),
    premissa: `Lei específica declarada de ${lei}% menos 0,1 p.p. (art. 466 do Decreto nº 12.955/2026).`,
    fonte: FONTE_ATO_CONJUNTO_29_2026 };
}

// IBS de 2027: 0,05% estadual + 0,05% municipal; no Distrito Federal, a
// soma (0,1%). Vale também para diferenciados/específicos; em combustíveis,
// sobre o valor da operação monofásica.
export function ibs2027({ distrital = false } = {}) {
  const a = ALIQUOTAS_2027_ATO29;
  return distrital
    ? { ibsEstadualPercent: 0, ibsMunicipalPercent: 0, ibsDistritalPercent: a.ibsDistritalPercent, ibsTotalPercent: a.ibsDistritalPercent,
        premissa: 'Destino distrital declarado: IBS de 0,1% (soma de 0,05% + 0,05%).', fonte: FONTE_ATO_CONJUNTO_29_2026 }
    : { ibsEstadualPercent: a.ibsEstadualPercent, ibsMunicipalPercent: a.ibsMunicipalPercent, ibsDistritalPercent: 0,
        ibsTotalPercent: arredondarMilesimoPp(a.ibsEstadualPercent + a.ibsMunicipalPercent),
        premissa: 'IBS de 0,05% estadual + 0,05% municipal.', fonte: FONTE_ATO_CONJUNTO_29_2026 };
}

export function aliquotaAgregada2027(regime) {
  const item = ALIQUOTAS_2027_ATO29.agregadas[regime];
  if (!item) {
    throw new Error(`Regime agregado de 2027 não parametrizado: ${regime}. Regimes do art. 5º: ${Object.keys(ALIQUOTAS_2027_ATO29.agregadas).join(', ')}.`);
  }
  const soma = arredondarMilesimoPp(item.cbsPercent + item.ibsEstadualPercent + item.ibsMunicipalPercent);
  return { regime, ...item, somaComponentesPercent: soma, fonte: FONTE_ATO_CONJUNTO_29_2026,
    premissa: 'Alíquota agregada do art. 5º aplicada sobre a base própria do regime, declarada por quem usa; enquadramento não é presumido.' };
}

// Ajuste proporcional do regime diferenciado/específico ANTES de outra
// redução. Percentuais entram declarados; nenhum enquadramento é presumido.
export function ajustarAliquotaDiferenciada2027({ aliquotaBasePercent, reducaoDiferenciadaPercent = 0, outraReducaoPercent = 0 } = {}) {
  const base = num(aliquotaBasePercent, NaN);
  if (!Number.isFinite(base) || base < 0) throw new Error('Informe a alíquota-base (%) do ajuste proporcional de 2027.');
  const dif = Math.min(100, Math.max(0, num(reducaoDiferenciadaPercent)));
  const outra = Math.min(100, Math.max(0, num(outraReducaoPercent)));
  const aposAjuste = base * (1 - dif / 100);
  const final = arredondarMilesimoPp(aposAjuste * (1 - outra / 100));
  return { aliquotaBasePercent: base, reducaoDiferenciadaPercent: dif, outraReducaoPercent: outra,
    aliquotaAposAjusteProporcionalPercent: arredondarMilesimoPp(aposAjuste),
    aliquotaFinalPercent: final,
    ordem: 'ajuste proporcional do regime diferenciado/específico antes de outra redução',
    fonte: FONTE_ATO_CONJUNTO_29_2026 };
}

// Combustíveis (arts. 259 a 268): sem a redução do caput; IBS sobre o valor
// da operação monofásica; IBS recolhido (declarado) deduz da CBS apurada
// nesta conta. Limite: excesso de dedução sobre a CBS não é modelado.
export function combustiveis2027({ valorOperacaoMonofasica, cbsPercent = null, leiEspecificaPercent = null, ibsPercent = null, distrital = false, ibsRecolhido = 0 } = {}) {
  const base = num(valorOperacaoMonofasica, NaN);
  if (!Number.isFinite(base) || base < 0) throw new Error('Informe o valor da operação monofásica de combustíveis (base do IBS).');
  const cbsAliq = cbsPercent === null || cbsPercent === undefined
    ? cbsAplicavel2027({ leiEspecificaPercent }).cbsPercent : num(cbsPercent);
  const ibsAliq = ibsPercent === null || ibsPercent === undefined
    ? ibs2027({ distrital }).ibsTotalPercent : num(ibsPercent);
  const cbsBruta = money(base * cbsAliq / 100);
  const ibs = money(base * ibsAliq / 100);
  const deducao = money(Math.min(Math.max(0, num(ibsRecolhido)), cbsBruta));
  const cbsLiquida = money(cbsBruta - deducao);
  return { baseMonofasica: money(base), cbsPercent: cbsAliq, ibsPercent: ibsAliq,
    cbsBruta, ibs, ibsRecolhidoDeclarado: money(Math.max(0, num(ibsRecolhido))),
    deducaoIbsNaCbs: deducao, cbsLiquida, total: money(cbsLiquida + ibs),
    premissa: 'Combustíveis sem a redução do caput; IBS sobre o valor da operação monofásica; IBS recolhido declarado deduz da CBS (excesso não modelado).',
    fonte: FONTE_ATO_CONJUNTO_29_2026 };
}

const CONTRATANTES_REDUTOR = ['administracao_direta', 'autarquia', 'fundacao'];

// Art. 6º: redutor de 39,7% nas compras da administração direta, autarquias
// e fundações, inclusive importações, exceções do art. 442, § 1º, cumulativo
// com outra redução declarada. Tipo de contratante e exceção entram
// declarados; sem declaração de tipo, o chamador declara a premissa.
export function redutorComprasPublicas2027({ cbsPercent = null, leiEspecificaPercent = null, contratanteTipo = null,
  importacao = false, excecaoArt442Par1 = false, outraReducaoPercent = 0 } = {}) {
  const cbsBase = cbsPercent === null || cbsPercent === undefined
    ? cbsAplicavel2027({ leiEspecificaPercent }).cbsPercent : num(cbsPercent);
  const elegivel = contratanteTipo === null || CONTRATANTES_REDUTOR.includes(contratanteTipo);
  const aplica = elegivel && excecaoArt442Par1 !== true;
  const outra = Math.min(100, Math.max(0, num(outraReducaoPercent)));
  const aposRedutor = aplica ? cbsBase * (1 - ALIQUOTAS_2027_ATO29.redutorComprasPublicasPercent / 100) : cbsBase;
  // Quatro casas, como o caso-ouro anterior (6,2712%); ver limite no topo.
  const cbsFinal = Math.round(aposRedutor * (1 - outra / 100) * 10000) / 10000;
  return { cbsBasePercent: cbsBase, redutorPercent: aplica ? ALIQUOTAS_2027_ATO29.redutorComprasPublicasPercent : 0,
    outraReducaoPercent: outra, cbsFinalPercent: cbsFinal, importacao: importacao === true,
    excecaoArt442Par1: excecaoArt442Par1 === true, contratanteTipo,
    premissa: aplica
      ? `Redutor de 39,7% do art. 6º${importacao ? ', inclusive por ser importação declarada' : ''}${outra > 0 ? `, cumulativo com outra redução declarada de ${outra}%` : ''}.`
      : excecaoArt442Par1 === true
        ? 'Exceção do art. 442, § 1º, declarada: sem o redutor de 39,7% do art. 6º.'
        : 'Contratante declarado fora da administração direta, autarquias e fundações: sem o redutor de 39,7% do art. 6º.',
    fonte: FONTE_ATO_CONJUNTO_29_2026 };
}
