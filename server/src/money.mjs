// Parser monetário único da ferramenta (client e server têm cópia idêntica:
// web/client/src/lib/money.mjs e web/server/src/money.mjs — os dois pacotes
// são publicados separados, por isso a cópia; os testes dos dois lados
// travam o mesmo comportamento).
//
// Regras (pt-BR primeiro, decimal de máquina também aceito):
//   "20.000"        -> 20000.00   (ponto de milhar: grupo final de 3 dígitos)
//   "1.234.567,89"  -> 1234567.89 (pt-BR completo)
//   "1500.50"       -> 1500.50    (ponto decimal: grupo final != 3 dígitos)
//   "1500,50"       -> 1500.50    (vírgula decimal)
//   "1,234,567.89"  -> 1234567.89 (formato en, último separador é o decimal)
//   "0.500"         -> 0.50       (parte inteira zero: ponto é decimal)
//   "20" / 20 / "R$ 20,00" -> 20.00
// Dinheiro é sempre convertido para CENTAVOS INTEIROS; nunca float32/float
// solto. Entrada inválida retorna null (quem chama decide o erro), nunca 0
// silencioso nem valor multiplicado por 100.

function normalizarTexto(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    // Número de máquina (JSON): decimal com ponto, sem milhar.
    return { texto: String(input), deNumero: true };
  }
  if (typeof input !== 'string') return null;
  const texto = input
    .trim()
    .replace(/^R\$\s*/i, '')
    .replace(/[\s  ]/g, '');
  if (!texto) return null;
  return { texto, deNumero: false };
}

// Converte para inteiro escalado (ex.: escala 2 = centavos), arredondando
// metade para cima quando há casas além da escala. null se inválido.
export function parseDecimalToScaled(input, escala = 2, { pontoMilhar = true } = {}) {
  const norm = normalizarTexto(input);
  if (!norm) return null;
  let { texto } = norm;
  let sinal = 1;
  if (texto.startsWith('-') || texto.startsWith('+')) {
    sinal = texto.startsWith('-') ? -1 : 1;
    texto = texto.slice(1);
  }
  if (!texto || !/^[0-9.,]+$/.test(texto)) return null;

  const temPonto = texto.includes('.');
  const temVirgula = texto.includes(',');
  let inteiro = '';
  let fracao = '';

  if (norm.deNumero) {
    // String(number): só ponto decimal (ou notação exponencial, recusada).
    if (temVirgula || /e/i.test(texto)) return null;
    const [i, f = ''] = texto.split('.');
    inteiro = i; fracao = f;
  } else if (temPonto && temVirgula) {
    // Último separador é o decimal; o outro é milhar.
    const decIdx = Math.max(texto.lastIndexOf('.'), texto.lastIndexOf(','));
    const sepDecimal = texto[decIdx];
    const sepMilhar = sepDecimal === '.' ? ',' : '.';
    const parteInteira = texto.slice(0, decIdx);
    fracao = texto.slice(decIdx + 1);
    if (!fracao || parteInteira.includes(sepDecimal)) return null;
    const grupos = parteInteira.split(sepMilhar);
    if (grupos.some((g) => !g) || grupos.slice(1).some((g) => g.length !== 3)) return null;
    inteiro = grupos.join('');
  } else if (temVirgula) {
    // Vírgula é decimal em pt-BR ("20,000" = 20,000 -> 20.00).
    const partes = texto.split(',');
    if (partes.length !== 2 || !partes[0] || !partes[1]) return null;
    [inteiro, fracao] = partes;
  } else if (temPonto) {
    const grupos = texto.split('.');
    if (grupos.some((g) => g === '')) return null;
    const ehMilhar = pontoMilhar && grupos.length >= 2
      && grupos[0] !== '0'
      && grupos[0].length <= 3
      && grupos.slice(1).every((g) => g.length === 3);
    if (ehMilhar) {
      inteiro = grupos.join('');
      fracao = '';
    } else {
      if (grupos.length !== 2) return null;
      [inteiro, fracao] = grupos;
    }
  } else {
    inteiro = texto;
  }

  if (!/^\d+$/.test(inteiro) || (fracao && !/^\d+$/.test(fracao))) return null;
  const fator = 10 ** escala;
  let escalado = BigInt(inteiro) * BigInt(fator);
  if (fracao) {
    const casas = fracao.slice(0, escala).padEnd(escala, '0');
    escalado += BigInt(casas || '0');
    // Arredonda metade para cima com a primeira casa descartada.
    if (fracao.length > escala && fracao[escala] >= '5') escalado += 1n;
  }
  const resultado = sinal * Number(escalado);
  return Number.isSafeInteger(resultado) ? resultado : null;
}

export function parseMoneyToCents(input) {
  return parseDecimalToScaled(input, 2, { pontoMilhar: true });
}

// Reais como número (centavos/100) ou null. Para enviar ao motor fiscal,
// que trabalha em reais; a gravação usa centavos/strings de 2 casas.
export function parseMoney(input) {
  const cents = parseMoneyToCents(input);
  return cents === null ? null : cents / 100;
}

// Percentual: ponto e vírgula são decimais ("10.50" e "10,50" = 10.5).
// Sem heurística de milhar: percentual não tem milhar.
export function parsePercent(input) {
  const scaled = parseDecimalToScaled(input, 4, { pontoMilhar: false });
  return scaled === null ? null : scaled / 10000;
}

// Quantidade/decimal genérico (ex.: quantidade de item de contrato).
export function parseDecimalValue(input) {
  const scaled = parseDecimalToScaled(input, 6, { pontoMilhar: false });
  return scaled === null ? null : scaled / 1000000;
}

export function centsToDecimalString(cents) {
  const sinal = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  return `${sinal}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

// Valor monetário pronto para gravar em coluna TEXT "0.00", ou null.
export function moneyToDecimalString(input) {
  const cents = parseMoneyToCents(input);
  return cents === null ? null : centsToDecimalString(cents);
}

// Filtro de digitação: mantém só o que o parser entende.
export function sanitizeMoneyInput(value) {
  return String(value ?? '').replace(/[^0-9.,-]/g, '');
}
