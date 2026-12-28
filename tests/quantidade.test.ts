import { describe, expect, it } from 'vitest';
import {
  QUANTIDADE_MAX_MIL,
  formatarQuantidade,
  lerQuantidade,
  quantidadeParaCampo,
  quantidadeValida,
} from '../src/domain/quantidade.ts';

describe('lerQuantidade', () => {
  it.each([
    ['2', 'un', 2000],
    [' 12 ', 'un', 12000],
    ['9999', 'un', 9_999_000],
    ['2', 'kg', 2000],
    ['1,250', 'kg', 1250],
    ['1.250', 'kg', 1250],
    ['0,5', 'kg', 500],
    ['0,001', 'kg', 1],
    ['1,005', 'kg', 1005],
    ['9999,000', 'kg', 9_999_000],
    ['12,', 'kg', 12_000],
    [',50', 'kg', 500],
    ['.5', 'kg', 500],
  ] as const)('lê %j em %s como %i', (texto, unidade, mil) => {
    expect(lerQuantidade(texto, unidade)).toBe(mil);
  });

  it.each(['', ' ', 'abc', '0', '-1', '+1', '1,5', '1.000', '2,0', '12,', ',50', '10000', 'R$ 2', '2 un'])(
    'recusa %j em un',
    (texto) => expect(lerQuantidade(texto, 'un')).toBeNull(),
  );

  it.each(['', '0', '0,000', '-0,5', '1,2345', '1.234,5', '1,2,3', ',', '.', ',0000', '9999,001', '10000', '1e3'])(
    'recusa %j em kg',
    (texto) => expect(lerQuantidade(texto, 'kg')).toBeNull(),
  );
});

describe('quantidadeValida', () => {
  it('exige milésimos inteiros, positivos, dentro do limite e inteiro em un', () => {
    expect(quantidadeValida(1250, 'kg')).toBe(true);
    expect(quantidadeValida(1250, 'un')).toBe(false);
    for (const n of [0, -1000, 0.5, NaN, Infinity, QUANTIDADE_MAX_MIL + 1]) {
      expect(quantidadeValida(n, 'kg')).toBe(false);
    }
  });
});

describe('quantidadeParaCampo', () => {
  it.each([
    [2000, 'un', '2'],
    [9_999_000, 'un', '9999'],
    [1250, 'kg', '1,25'],
    [1, 'kg', '0,001'],
    [1_234_005, 'kg', '1234,005'],
  ] as const)('%i em %s vira %j, e o leitor aceita de volta', (mil, unidade, texto) => {
    expect(quantidadeParaCampo(mil)).toBe(texto);
    expect(lerQuantidade(quantidadeParaCampo(mil), unidade)).toBe(mil);
  });
});

describe('formatarQuantidade', () => {
  it.each([
    [2000, 'un', '2 un'],
    [9_999_000, 'un', '9999 un'],
    [1250, 'kg', '1,25 kg'],
    [1000, 'kg', '1 kg'],
    [1005, 'kg', '1,005 kg'],
    [500, 'kg', '0,5 kg'],
    [1, 'kg', '0,001 kg'],
  ] as const)('%i em %s vira %s', (mil, unidade, texto) => {
    expect(formatarQuantidade(mil, unidade)).toBe(texto);
  });
});
