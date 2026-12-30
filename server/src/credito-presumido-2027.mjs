// Crédito presumido de CBS/IBS em 2027 — módulo declarado.
//
// Percentuais parametrizados (2027):
// - Portaria Conjunta MF/CGIBS nº 16/2026: TAC/MEI — CBS 4,48%, IBS 0,054%.
// - Portaria Conjunta MF/CGIBS nº 17/2026: produtor rural grupo 1
//   (2,32% / 0,022%), grupo 2 (2,59% / 0,025%), grupo 3 (4,36% / 0,040%),
//   grupo 4 (4,08% / 0,038%), integrado (1,58% / 0,015%) e geral
//   (3,12% / 0,029%).
//
// Fórmula, por tributo: CP = (VO × C) / (1 + C), com VO = valor da
// operação e C = percentual em decimal. O crédito é do adquirente.
//
// Premissa explícita: o enquadramento entra DECLARADO por quem usa.
// Sem declaração (ou declaração desconhecida), nada é presumido e nada
// é calculado: calculado:false, estado 'nao_declarado', créditos null.
// Fora de 2027 também não calcula: os percentuais acima são de 2027.

export const ENQUADRAMENTOS_CREDITO_PRESUMIDO_2027 = {
  tac_mei: {
    rotulo: 'TAC/MEI',
    cbsPercent: 4.48,
    ibsPercent: 0.054,
    fonte: 'Portaria Conjunta MF/CGIBS nº 16/2026'
  },
  rural_grupo_1: {
    rotulo: 'Produtor rural — grupo 1',
    cbsPercent: 2.32,
    ibsPercent: 0.022,
    fonte: 'Portaria Conjunta MF/CGIBS nº 17/2026'
  },
  rural_grupo_2: {
    rotulo: 'Produtor rural — grupo 2',
    cbsPercent: 2.59,
    ibsPercent: 0.025,
    fonte: 'Portaria Conjunta MF/CGIBS nº 17/2026'
  },
  rural_grupo_3: {
    rotulo: 'Produtor rural — grupo 3',
    cbsPercent: 4.36,
    ibsPercent: 0.04,
    fonte: 'Portaria Conjunta MF/CGIBS nº 17/2026'
  },
  rural_grupo_4: {
    rotulo: 'Produtor rural — grupo 4',
    cbsPercent: 4.08,
    ibsPercent: 0.038,
    fonte: 'Portaria Conjunta MF/CGIBS nº 17/2026'
  },
  rural_integrado: {
    rotulo: 'Produtor rural — integrado',
    cbsPercent: 1.58,
    ibsPercent: 0.015,
    fonte: 'Portaria Conjunta MF/CGIBS nº 17/2026'
  },
  rural_geral: {
    rotulo: 'Produtor rural — geral',
    cbsPercent: 3.12,
    ibsPercent: 0.029,
    fonte: 'Portaria Conjunta MF/CGIBS nº 17/2026'
  }
};

const FORMULA = 'CP = (VO × C) / (1 + C)';
const METODO = 'Crédito presumido do adquirente, por tributo, com o enquadramento declarado por quem usa';

function money(n) {
  return Math.round(n * 100) / 100;
}

function naoCalculado({ estado, ano, valorOperacao, enquadramentoDeclarado, observacoes }) {
  return {
    calculado: false,
    estado,
    ano: ano ?? null,
    valorOperacao: valorOperacao ?? null,
    enquadramentoDeclarado: enquadramentoDeclarado ?? null,
    rotuloEnquadramento: null,
    metodo: METODO,
    cbsPercent: null,
    ibsPercent: null,
    percentuais: { cbsPercent: null, ibsPercent: null },
    creditoCbs: null,
    creditoIbs: null,
    creditoTotal: null,
    formula: FORMULA,
    fonte: null,
    memoriaCalculo: [],
    observacoes
  };
}

export function calcularCreditoPresumido2027({ valorOperacao, enquadramentoDeclarado, ano } = {}) {
  const enquadramento = typeof enquadramentoDeclarado === 'string'
    ? enquadramentoDeclarado.trim()
    : '';
  const item = ENQUADRAMENTOS_CREDITO_PRESUMIDO_2027[enquadramento];
  const anoNumero = ano === null || ano === undefined || ano === '' ? null : Number(ano);
  const valorNumero = valorOperacao === null || valorOperacao === undefined || valorOperacao === ''
    ? null
    : Number(String(valorOperacao).replace(',', '.'));

  if (!item) {
    return naoCalculado({
      estado: 'nao_declarado',
      ano: anoNumero,
      valorOperacao: Number.isFinite(valorNumero) ? money(valorNumero) : null,
      enquadramentoDeclarado: enquadramento || null,
      observacoes: [
        'Enquadramento não declarado (ou não reconhecido): nenhum crédito presumido foi calculado e nenhum enquadramento foi presumido.',
        'Declare o enquadramento do fornecedor (TAC/MEI ou produtor rural) para calcular o crédito do adquirente em 2027.'
      ]
    });
  }

  if (anoNumero !== 2027) {
    return naoCalculado({
      estado: 'ano_fora_de_2027',
      ano: anoNumero,
      valorOperacao: Number.isFinite(valorNumero) ? money(valorNumero) : null,
      enquadramentoDeclarado: enquadramento,
      observacoes: [
        `Ano ${anoNumero === null ? 'não declarado' : anoNumero}: os percentuais parametrizados são de 2027, então nenhum crédito presumido foi calculado.`
      ]
    });
  }

  if (!Number.isFinite(valorNumero) || valorNumero <= 0) {
    throw new Error('Informe o valor da operação (maior que zero) para calcular o crédito presumido de 2027.');
  }

  const vo = money(valorNumero);
  const cCbs = item.cbsPercent / 100;
  const cIbs = item.ibsPercent / 100;
  const creditoCbs = money((vo * cCbs) / (1 + cCbs));
  const creditoIbs = money((vo * cIbs) / (1 + cIbs));
  const creditoTotal = money(creditoCbs + creditoIbs);
  const fmt = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtPct = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

  return {
    calculado: true,
    estado: 'calculado',
    ano: 2027,
    valorOperacao: vo,
    enquadramentoDeclarado: enquadramento,
    rotuloEnquadramento: item.rotulo,
    metodo: METODO,
    cbsPercent: item.cbsPercent,
    ibsPercent: item.ibsPercent,
    percentuais: { cbsPercent: item.cbsPercent, ibsPercent: item.ibsPercent },
    creditoCbs,
    creditoIbs,
    creditoTotal,
    formula: FORMULA,
    fonte: item.fonte,
    memoriaCalculo: [
      {
        label: 'Crédito presumido de CBS (adquirente)',
        formula: `(${fmt(vo)} × ${fmtPct(item.cbsPercent)}%) / (1 + ${fmtPct(item.cbsPercent)}%)`,
        valor: creditoCbs
      },
      {
        label: 'Crédito presumido de IBS (adquirente)',
        formula: `(${fmt(vo)} × ${fmtPct(item.ibsPercent)}%) / (1 + ${fmtPct(item.ibsPercent)}%)`,
        valor: creditoIbs
      },
      {
        label: 'Crédito presumido total',
        formula: `${fmt(creditoCbs)} + ${fmt(creditoIbs)}`,
        valor: creditoTotal
      }
    ],
    observacoes: [
      `Enquadramento declarado por quem usa: ${item.rotulo}. Percentuais de 2027 — CBS ${fmtPct(item.cbsPercent)}% e IBS ${fmtPct(item.ibsPercent)}% (${item.fonte}).`,
      'O crédito presumido calculado é do adquirente, pela fórmula CP = (VO × C) / (1 + C) aplicada a cada tributo.',
      'Sem declaração de enquadramento, esta calculadora não presume enquadramento nem calcula crédito.'
    ]
  };
}
