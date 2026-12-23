export function parseDecimalToScaled(
  input: string | number | null | undefined,
  escala?: number,
  opcoes?: { pontoMilhar?: boolean }
): number | null;
export function parseMoneyToCents(input: string | number | null | undefined): number | null;
export function parseMoney(input: string | number | null | undefined): number | null;
export function parsePercent(input: string | number | null | undefined): number | null;
export function parseDecimalValue(input: string | number | null | undefined): number | null;
export function centsToDecimalString(cents: number): string;
export function moneyToDecimalString(input: string | number | null | undefined): string | null;
export function sanitizeMoneyInput(value: string): string;
