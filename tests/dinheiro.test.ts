import { describe, expect, it } from 'vitest';
import {
  PRECO_MAX_CENTAVOS,
  precoParaCampo,
  calcularSubtotal,
  formatarPreco,
  lerPreco,
  precoValido,
} from '../src/domain/dinheiro.ts';

describe('lerPreco', () => {
  it.each([
    ['12,99', 1299],
    ['12.99', 1299],
    ['12', 1200],
    ['12,9', 1290],
    ['0,10', 10],
    ['0,29', 29],
    ['1,13', 113],
    ['0', 0],
    ['  7,50  ', 750],
    ['R$ 12,99', 1299],
    ['R$12,99', 1299],
    [' R$\u00a012,99 ', 1299],
    ['99999,99', 9_999_999],
    ['12,', 1200],
    ['12.', 1200],
    [',50', 50],
    ['.5', 50],
    ['R$ ,50', 50],
  ])('lê %j como %i centavos', (texto, centavos) => {
    expect(lerPreco(texto)).toBe(centavos);
  });

  it.each([
    '', '   ', 'R$', 'abc', '-1', '-0,01', '+1', '1.234,56', '1,234.56', '1,2,3', '1..2',
    '12,999', '1.234', ',', '.', 'R$ ,', ',,5', ',555', '1 2', '1e3', '0x10', 'Infinity', 'NaN', 'R$ R$ 1',
    '100000', '100000,00', '999999999999999999999',
  ])('recusa %j', (texto) => {
    expect(lerPreco(texto)).toBeNull();
  });
});

describe('precoValido', () => {
  it('aceita de zero ao máximo, só inteiros', () => {
    expect(precoValido(0)).toBe(true);
    expect(precoValido(PRECO_MAX_CENTAVOS)).toBe(true);
    for (const n of [-1, 0.5, PRECO_MAX_CENTAVOS + 1, NaN, Infinity]) expect(precoValido(n)).toBe(false);
  });
});

describe('formatarPreco', () => {
  it.each([
    [0, 'R$ 0,00'],
    [5, 'R$ 0,05'],
    [1299, 'R$ 12,99'],
    [123456, 'R$ 1.234,56'],
    [9_999_999, 'R$ 99.999,99'],
    [123456789012, 'R$ 1.234.567.890,12'],
  ])('%i vira %s', (centavos, texto) => {
    expect(formatarPreco(centavos)).toBe(texto);
  });
});

describe('precoParaCampo', () => {
  it.each([
    [0, '0,00'],
    [5, '0,05'],
    [1299, '12,99'],
    [123456, '1234,56'],
    [9_999_999, '99999,99'],
  ])('%i vira %j, e o leitor aceita de volta', (centavos, texto) => {
    expect(precoParaCampo(centavos)).toBe(texto);
    expect(lerPreco(precoParaCampo(centavos))).toBe(centavos);
  });
});

describe('calcularSubtotal', () => {
  it('3 un × R$ 4,99 = R$ 14,97', () => {
    expect(calcularSubtotal(499, 3000)).toBe(1497);
  });

  it('1,250 kg × R$ 39,90 = R$ 49,88', () => {
    expect(calcularSubtotal(3990, 1250)).toBe(4988);
  });

  it('arredonda meio para cima e abaixo de meio para baixo', () => {
    expect(calcularSubtotal(1, 500)).toBe(1);
    expect(calcularSubtotal(1, 499)).toBe(0);
  });

  it('continua exato nos limites', () => {
    expect(calcularSubtotal(9_999_999, 9_999_000)).toBe(9_999_999 * 9999);
  });
});
