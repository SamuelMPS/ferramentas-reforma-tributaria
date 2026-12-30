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
// - Redutor uniforme de 39,7% (art. 6º) sobre CBS, IBS estadual e IBS
//   municipal (distrital = soma das duas parcelas reduzidas): compras da
//   administração direta, autarquias e fundações, inclusive importações,
//   exceções do art. 442, § 1º, cumulativo com outra redução declarada.
// - Arredondamento ao milésimo de ponto percentual (art. 7º) dos valores
//   calculados, inclusive intermediários. No caso geral de compra pública:
//   CBS 10,4% × 0,603 = 6,2712% → 6,271%; IBS estadual e municipal
//   0,05% × 0,603 = 0,03015% → 0,030% cada; total 6,331%.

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

// Limites declarados (Atos Conjuntos RFB/CGIBS nº 14, 19 e 23/2026): esta
// ferramenta não compõe base de importação de bens, não apura margem
// presumida de serviço financeiro importado nem base de seguros. Só devolve
// alíquota (agregada do Ato nº 29/2026) e redutor; a base é a informada.
export const NOTA_LIMITE_BASE_IMPORTACAO_ATO19 =
  'Base de CBS/IBS na importação de bens materiais não é composta aqui: também integram a base, quando incidentes até a liberação, as taxas de avaliação da conformidade e de serviços metrológicos (Lei nº 9.933/1999, arts. 3º-A e 11), a TFPC do Exército (Lei nº 10.834/2003), a TCIF e a TS (Lei nº 13.451/2017) e as taxas de fiscalização, classificação e inspeção de produtos vegetais e outros de interesse agropecuário (Decreto-Lei nº 1.899/1981, art. 1º), com rateio sem individualização por item e informação em DUIMP/DIR (Ato Conjunto RFB/CGIBS nº 19/2026). Informe a base já composta.';
export const NOTA_LIMITE_MARGEM_FINANCEIRA_IMPORTADA_ATO14 =
  'Margem presumida na importação de serviços financeiros por margem não é apurada aqui (Ato Conjunto RFB/CGIBS nº 14/2026, efeitos desde 01/01/2027): sobre a receita do fornecedor no exterior, crédito/títulos 15%, arrendamento mercantil financeiro 65%, securitização/faturização 40%, seguros privados 42%, previdência/seguro de vida com sobrevivência 21% e capitalização 37%. A alíquota agregada incide sobre a base própria do regime, informada por quem usa.';
export const NOTA_LIMITE_SEGUROS_ATO23 =
  'Base de seguros de ramos elementares e de pessoas sem cobertura por sobrevivência não é apurada aqui: as receitas financeiras de ativos garantidores de provisões técnicas entram na base na proporção dos períodos como garantidor sobre o total de períodos de detenção, desde 01/01/2027, informadas em evento específico da DeRE (Ato Conjunto RFB/CGIBS nº 23/2026). Informe a base já apurada.';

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
  const financeiro = regime === 'servicosFinanceiros' || regime === 'servicosFinanceirosComIss';
  return { regime, ...item, somaComponentesPercent: soma, fonte: FONTE_ATO_CONJUNTO_29_2026,
    premissa: 'Alíquota agregada do art. 5º aplicada sobre a base própria do regime, declarada por quem usa; enquadramento não é presumido.'
      + (financeiro ? ` ${NOTA_LIMITE_MARGEM_FINANCEIRA_IMPORTADA_ATO14} ${NOTA_LIMITE_SEGUROS_ATO23}` : '') };
}

// Ajuste proporcional do regime diferenciado/específico ANTES de outra
// redução. Percentuais entram declarados; nenhum enquadramento é presumido.
export function ajustarAliquotaDiferenciada2027({ aliquotaBasePercent, reducaoDiferenciadaPercent = 0, outraReducaoPercent = 0 } = {}) {
  const base = num(aliquotaBasePercent, NaN);
  if (!Number.isFinite(base) || base < 0) throw new Error('Informe a alíquota-base (%) do ajuste proporcional de 2027.');
  const dif = Math.min(100, Math.max(0, num(reducaoDiferenciadaPercent)));
  const outra = Math.min(100, Math.max(0, num(outraReducaoPercent)));
  // Art. 7º: o intermediário já entra arredondado ao milésimo na etapa seguinte.
  const aposAjuste = arredondarMilesimoPp(base * (1 - dif / 100));
  const final = arredondarMilesimoPp(aposAjuste * (1 - outra / 100));
  return { aliquotaBasePercent: base, reducaoDiferenciadaPercent: dif, outraReducaoPercent: outra,
    aliquotaAposAjusteProporcionalPercent: aposAjuste,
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

// Art. 6º: redutor uniforme de 39,7% sobre CBS, IBS estadual e IBS
// municipal nas compras da administração direta, autarquias e fundações,
// inclusive importações, exceções do art. 442, § 1º, cumulativo com outra
// redução declarada (aplicada às três parcelas). Art. 7º: cada valor
// calculado, inclusive o intermediário antes de outra redução, é
// arredondado ao milésimo de ponto percentual. Tipo de contratante e
// exceção entram declarados; sem declaração de tipo, o chamador declara
// a premissa. Caso geral à mão: CBS 10,4% × 0,603 = 6,2712% → 6,271%;
// IBS 0,05% × 0,603 = 0,03015% → 0,030% por parcela; total 6,331%.
export function redutorComprasPublicas2027({ cbsPercent = null, leiEspecificaPercent = null, contratanteTipo = null,
  importacao = false, excecaoArt442Par1 = false, outraReducaoPercent = 0,
  ibsEstadualPercent = null, ibsMunicipalPercent = null } = {}) {
  const a = ALIQUOTAS_2027_ATO29;
  const cbsBase = cbsPercent === null || cbsPercent === undefined
    ? cbsAplicavel2027({ leiEspecificaPercent }).cbsPercent : num(cbsPercent);
  const ibsEstBase = ibsEstadualPercent === null || ibsEstadualPercent === undefined
    ? a.ibsEstadualPercent : num(ibsEstadualPercent);
  const ibsMunBase = ibsMunicipalPercent === null || ibsMunicipalPercent === undefined
    ? a.ibsMunicipalPercent : num(ibsMunicipalPercent);
  const elegivel = contratanteTipo === null || CONTRATANTES_REDUTOR.includes(contratanteTipo);
  const aplica = elegivel && excecaoArt442Par1 !== true;
  const outra = Math.min(100, Math.max(0, num(outraReducaoPercent)));
  const fatorRedutor = aplica ? 1 - a.redutorComprasPublicasPercent / 100 : 1;
  const aposRedutor = (base) => arredondarMilesimoPp(base * fatorRedutor);
  const aposOutra = (valor) => arredondarMilesimoPp(valor * (1 - outra / 100));
  const cbsFinal = aposOutra(aposRedutor(cbsBase));
  const ibsEstFinal = aposOutra(aposRedutor(ibsEstBase));
  const ibsMunFinal = aposOutra(aposRedutor(ibsMunBase));
  const ibsFinal = arredondarMilesimoPp(ibsEstFinal + ibsMunFinal);
  return { cbsBasePercent: cbsBase, redutorPercent: aplica ? a.redutorComprasPublicasPercent : 0,
    outraReducaoPercent: outra, cbsFinalPercent: cbsFinal,
    ibsEstadualBasePercent: ibsEstBase, ibsMunicipalBasePercent: ibsMunBase,
    ibsEstadualFinalPercent: ibsEstFinal, ibsMunicipalFinalPercent: ibsMunFinal,
    ibsDistritalFinalPercent: ibsFinal, ibsFinalPercent: ibsFinal,
    totalFinalPercent: arredondarMilesimoPp(cbsFinal + ibsFinal),
    importacao: importacao === true,
    excecaoArt442Par1: excecaoArt442Par1 === true, contratanteTipo,
    premissa: (aplica
      ? `Redutor uniforme de 39,7% do art. 6º sobre CBS, IBS estadual e IBS municipal${importacao ? ', inclusive por ser importação declarada' : ''}${outra > 0 ? `, cumulativo com outra redução declarada de ${outra}% nas três parcelas` : ''}; arredondamento ao milésimo de p.p. (art. 7º).`
      : excecaoArt442Par1 === true
        ? 'Exceção do art. 442, § 1º, declarada: sem o redutor de 39,7% do art. 6º sobre CBS e IBS.'
        : 'Contratante declarado fora da administração direta, autarquias e fundações: sem o redutor de 39,7% do art. 6º sobre CBS e IBS.')
      + (importacao ? ` ${NOTA_LIMITE_BASE_IMPORTACAO_ATO19}` : ''),
    fonte: FONTE_ATO_CONJUNTO_29_2026 };
}
