import { describe, expect, it } from 'vitest';
import { CODIGO_MAX, TEXTO_MAX, codificarLista, lerCodigo, temCodigo } from '../src/data/compartilhar.ts';
import { ITENS_MAX, type Item, type Lista } from '../src/domain/lista.ts';

const item = (mudancas: Partial<Item> = {}): Item => ({
  id: 'abc',
  nome: 'arroz',
  unidade: 'un',
  quantidadeMil: 1000,
  precoCentavos: null,
  noCarrinho: false,
  ...mudancas,
});
const lista = (...itens: Item[]): Lista => ({ versao: 1, itens });

const base64url = (bytes: Uint8Array | string) => Buffer.from(bytes).toString('base64url');
const codigoDe = (json: string) => `LM1.${base64url(json)}`;
const semIds = (l: Lista) => l.itens.map(({ id: _, ...resto }) => resto);

function lida(texto: string): Lista {
  const resultado = lerCodigo(texto);
  if ('erro' in resultado) throw new Error(resultado.erro);
  return resultado.lista;
}

describe('ida e volta', () => {
  const original = lista(
    item({ id: 'a', nome: 'Pão de açúcar 🥖 👨‍👩‍👧', precoCentavos: 0 }),
    item({ id: 'b', nome: 'maçã "gala" <b>', unidade: 'kg', quantidadeMil: 1250, precoCentavos: 999, noCarrinho: true }),
    item({ id: 'c', nome: 'sal' }),
  );
  const codigo = codificarLista(original)!;

  it('copia nome, unidade, quantidade, preço e carrinho, sem levar os ids', () => {
    expect(codigo).toMatch(/^LM1\.[A-Za-z0-9_-]+$/);
    expect(semIds(lida(codigo))).toEqual(semIds(original));
    expect(lida(codigo).itens.map((i) => i.id)).not.toContain('a');
    expect(new Set(lida(codigo).itens.map((i) => i.id)).size).toBe(3);
  });

  it.each([
    ['com espaços e quebras', `\n\t  ${codigo}  \r\n`],
    ['como link', `exemplo.test/#l=${codigo}`],
    ['no meio de uma mensagem', `[10:32] Ana: olha a lista\nexemplo.test/app/#l=${codigo}\nvaleu!`],
    ['código no meio de texto', `Segue o código: ${codigo} (copie tudo)`],
  ])('lê %s', (_, texto) => {
    expect(semIds(lida(texto))).toEqual(semIds(original));
  });

  it('300 itens com 60 caracteres acentuados e os maiores valores cabem', () => {
    const cheia = lista(
      ...Array.from({ length: ITENS_MAX }, (_, i) =>
        item({ id: `${i}`, nome: 'ã'.repeat(60), quantidadeMil: 9_999_000, precoCentavos: 9_999_999, noCarrinho: true }),
      ),
    );
    const grande = codificarLista(cheia)!;
    expect(grande.length).toBeLessThanOrEqual(CODIGO_MAX);
    expect(lida(`exemplo.test/#l=${grande}`).itens).toHaveLength(ITENS_MAX);
  });

  it('não gera código maior do que aceita ler', () => {
    const enorme = lista(...Array.from({ length: ITENS_MAX }, (_, i) => item({ id: `${i}`, nome: '🥖'.repeat(60) })));
    expect(codificarLista(enorme)).toBeNull();
  });
});

describe('temCodigo: o que sai da barra de endereço', () => {
  it.each([
    '#l=LM1.abc',
    '#l=qualquer coisa',
    '#l%3DLM1.abc',
    '#L=LM1.abc',
    '#LM1.abc',
    '#x&LM12.abc',
    `#L=LM1.${'A'.repeat(TEXTO_MAX)}`,
  ])('pega %#', (fragmento) => {
    expect(temCodigo(fragmento)).toBe(true);
  });

  it.each(['', '#', '#titulo', '#LM.abc', '#lm1abc', `#${'x'.repeat(TEXTO_MAX)}LM1.abc`])('ignora %#', (fragmento) => {
    expect(temCodigo(fragmento)).toBe(false);
  });
});

describe('entradas hostis', () => {
  const tupla = ['arroz', 0, 1000, null, 0];

  it.each([
    ['gigante', 'x'.repeat(TEXTO_MAX + 1), 'grande'],
    ['10 MB', `LM1.${'A'.repeat(10_000_000)}`, 'grande'],
    ['código acima de 64 KB', `LM1.${'A'.repeat(CODIGO_MAX)}`, 'grande'],
    ['vazio', '   ', 'nao-e-lista'],
    ['texto qualquer', 'comprar leite', 'nao-e-lista'],
    ['fragmento com lixo', '#l=<img src=x onerror=alert(1)>', 'nao-e-lista'],
    ['fragmento vazio', 'exemplo.test/#l=', 'incompleto'],
    ['cortado no começo', 'exemplo.test/#l=LM', 'incompleto'],
    ['sem conteúdo', 'LM1.', 'incompleto'],
    ['base64 inválido', 'LM1.A', 'incompleto'],
    ['base64 com símbolo no meio', 'LM1.W1si%%%', 'incompleto'],
    ['UTF-8 inválido', `LM1.${base64url(new Uint8Array([0x5b, 0xff, 0xfe, 0x5d]))}`, 'incompleto'],
    ['não é JSON', codigoDe('olá'), 'incompleto'],
    ['JSON cortado', codigoDe(JSON.stringify([tupla])).slice(0, -6), 'incompleto'],
    ['versão desconhecida', `LM2.${base64url('[]')}`, 'versao'],
    ['número', codigoDe('42'), 'nao-e-lista'],
    ['null', codigoDe('null'), 'nao-e-lista'],
    ['lista sem itens', codigoDe('[]'), 'nao-e-lista'],
    ['objeto com __proto__', codigoDe('{"__proto__":{"versao":1,"itens":[]}}'), 'nao-e-lista'],
    ['item que é objeto com ids repetidos', codigoDe('[{"id":"a","nome":"x"},{"id":"a","nome":"x"}]'), 'nao-e-lista'],
    ['JSON profundo', codigoDe('['.repeat(20_000) + ']'.repeat(20_000)), 'nao-e-lista'],
    ['itens demais', codigoDe(JSON.stringify(Array(ITENS_MAX + 1).fill(tupla))), 'nao-e-lista'],
    ['nome invisível', codigoDe('[["\\u3164",0,1000,null,0]]'), 'nao-e-lista'],
    ['surrogate solto', codigoDe('[["a\\ud800",0,1000,null,0]]'), 'nao-e-lista'],
    ['nome vazio', codigoDe('[["  ",0,1000,null,0]]'), 'nao-e-lista'],
    ['nome longo', codigoDe(JSON.stringify([['x'.repeat(61), 0, 1000, null, 0]])), 'nao-e-lista'],
    ['unidade estranha', codigoDe('[["a","__proto__",1000,null,0]]'), 'nao-e-lista'],
    ['un fracionada', codigoDe('[["a",0,1500,null,0]]'), 'nao-e-lista'],
    ['quantidade em texto', codigoDe('[["a",0,"1000",null,0]]'), 'nao-e-lista'],
    ['preço negativo', codigoDe('[["a",0,1000,-1,0]]'), 'nao-e-lista'],
    ['carrinho estranho', codigoDe('[["a",0,1000,null,"sim"]]'), 'nao-e-lista'],
    ['tupla curta', codigoDe('[["a"]]'), 'nao-e-lista'],
  ])('%s', (_, texto, erro) => {
    expect(lerCodigo(texto)).toEqual({ erro });
  });

  it('descarta campos extras sem poluir protótipos', () => {
    const [unico] = lida(codigoDe('[["a",0,1000,null,0,{"__proto__":{"poluido":1}},"id"]]')).itens;
    expect(Object.keys(unico!).sort()).toEqual(['id', 'noCarrinho', 'nome', 'precoCentavos', 'quantidadeMil', 'unidade']);
    expect(({} as Record<string, unknown>).poluido).toBeUndefined();
  });
});
