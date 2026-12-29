import { describe, expect, it } from 'vitest';
import { mesclar } from '../src/data/sincronizar.ts';
import type { Item, Lista } from '../src/domain/lista.ts';

const item = (id: string, nome = id): Item => ({ id, nome, unidade: 'un', quantidadeMil: 1000, precoCentavos: null, noCarrinho: false });
const lista = (...itens: Item[]): Lista => ({ versao: 1, itens });
const nomes = (l: Lista) => l.itens.map((i) => i.nome);

describe('mesclar (merge de três vias)', () => {
  it('adições dos dois lados entram', () => {
    const base = lista(item('a'));
    expect(nomes(mesclar(base, lista(item('a'), item('b')), lista(item('a'), item('c'))))).toEqual(['a', 'c', 'b']);
  });
  it('edição local vence, edição só do servidor entra', () => {
    const base = lista(item('a'), item('b'));
    const local = lista(item('a', 'a2'), item('b'));
    const servidor = lista(item('a'), item('b', 'b2'));
    expect(nomes(mesclar(base, local, servidor))).toEqual(['a2', 'b2']);
  });
  it('remoção local e remoção do servidor valem', () => {
    const base = lista(item('a'), item('b'), item('c'));
    expect(nomes(mesclar(base, lista(item('b'), item('c')), lista(item('a'), item('b'))))).toEqual(['b']);
  });
});
