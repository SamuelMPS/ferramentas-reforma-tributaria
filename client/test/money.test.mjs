import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMoney, parseMoneyToCents, parsePercent, centsToDecimalString, moneyToDecimalString
} from '../src/lib/money.mjs';

// Regressão QA: "1500.50" virava 150050 reais e "20.000" virava 20.
test('parser monetário: pt-BR e decimal de máquina, em centavos inteiros', () => {
  assert.equal(parseMoney('1500.50'), 1500.5);
  assert.equal(parseMoneyToCents('1500.50'), 150050); // centavos, não reais
  assert.equal(parseMoney('20.000'), 20000);
  assert.equal(parseMoney('20.000,00'), 20000);
  assert.equal(parseMoney('1.234.567,89'), 1234567.89);
  assert.equal(parseMoney('1,234,567.89'), 1234567.89);
  assert.equal(parseMoney('1500,50'), 1500.5);
  assert.equal(parseMoney('0.500'), 0.5);
  assert.equal(parseMoney('1.234'), 1234);
  assert.equal(parseMoney('R$ 1.500,50'), 1500.5);
  assert.equal(parseMoney('-1.234,56'), -1234.56);
  assert.equal(parseMoney(1500.5), 1500.5);
  assert.equal(parseMoney(0), 0);
  assert.equal(parseMoney('8.65'), 8.65); // sem resíduo float32
});

test('parser monetário: inválido é null, nunca zero silencioso', () => {
  for (const v of ['', 'abc', '1.2.3', '12,34,56', null, undefined, NaN, '1.234,56.7']) {
    assert.equal(parseMoney(v), null, JSON.stringify(v));
  }
});

test('percentual aceita vírgula e ponto decimais', () => {
  assert.equal(parsePercent('10,50'), 10.5);
  assert.equal(parsePercent('10.50'), 10.5);
  assert.equal(parsePercent('0.8'), 0.8);
  assert.equal(parsePercent(''), null);
});

test('centavos viram string decimal de 2 casas para gravação', () => {
  assert.equal(centsToDecimalString(150050), '1500.50');
  assert.equal(centsToDecimalString(-5), '-0.05');
  assert.equal(moneyToDecimalString('20.000'), '20000.00');
  assert.equal(moneyToDecimalString('lixo'), null);
});
