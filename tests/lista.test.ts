import { describe, expect, it } from 'vitest';
import {
  ITENS_MAX,
  NOME_MAX,
  adicionarItem,
  comIdsNovos,
  editarItem,
  juntarListas,
  listaVazia,
  normalizarNome,
  novaCompra,
  porNoCarrinho,
  removerItem,
  restaurarItens,
  resumirLista,
  tirarDoCarrinho,
  type Lista,
} from '../src/domain/lista.ts';

/** Congela a lista para qualquer mutação virar erro. */
function congelar(lista: Lista): Lista {
  lista.itens.forEach((item) => Object.freeze(item));
  Object.freeze(lista.itens);
  return Object.freeze(lista);
}

const base = () =>
  congelar(
    adicionarItem(adicionarItem(listaVazia(), { id: 'a', nome: 'arroz' }), {
      id: 'b',
      nome: 'carne',
      unidade: 'kg',
      quantidadeMil: 1250,
    }),
  );

describe('adicionarItem', () => {
  it('usa 1 un, sem preço e fora do carrinho, sem alterar a lista original', () => {
    const vazia = congelar(listaVazia());
    const lista = adicionarItem(vazia, { id: 'a', nome: '  arroz  ' });
    expect(lista).toEqual({
      versao: 1,
      itens: [
        { id: 'a', nome: 'arroz', unidade: 'un', quantidadeMil: 1000, precoCentavos: null, noCarrinho: false },
      ],
    });
    expect(vazia.itens).toHaveLength(0);
  });

  it.each([
    { id: 'c', nome: '   ' },
    { id: 'c', nome: 'x'.repeat(NOME_MAX + 1) },
    { id: 'c', nome: 'leite', quantidadeMil: 0 },
    { id: 'c', nome: 'leite', quantidadeMil: 1500 },
    { id: 'a', nome: 'id repetido' },
    { id: '', nome: 'sem id' },
  ])('devolve a lista inalterada para %o', (novo) => {
    const lista = base();
    expect(adicionarItem(lista, novo)).toBe(lista);
  });

  it(`para em ${ITENS_MAX} itens`, () => {
    let lista = listaVazia();
    for (let i = 0; i < ITENS_MAX; i++) lista = adicionarItem(lista, { id: `${i}`, nome: 'item' });
    expect(lista.itens).toHaveLength(ITENS_MAX);
    expect(adicionarItem(lista, { id: 'extra', nome: 'item' })).toBe(lista);
  });
});

describe('normalizarNome', () => {
  it('apara e limita de 1 a 60 caracteres', () => {
    expect(normalizarNome(` ${'x'.repeat(60)} `)).toBe('x'.repeat(60));
    expect(normalizarNome('🍎'.repeat(60))).toBe('🍎'.repeat(60));
    expect(normalizarNome('x'.repeat(61))).toBeNull();
    expect(normalizarNome('')).toBeNull();
  });
});

describe('normalizarNome: invisíveis e espaços', () => {
  it.each([
    ['arroz\n\tintegral', 'arroz integral'],
    ['  leite    em   pó  ', 'leite em pó'],
    ['ca\u200Bfé\u0000', 'café'],
    ['\u202Eoãp\u202C', 'oãp'],
    ['\uFEFFsal\u00AD', 'sal'],
    ['a\u200Db', 'ab'],
    ['👩‍🍳 touca', '👩‍🍳 touca'],
    ['👨🏽‍🌾 e 🏳️‍🌈', '👨🏽‍🌾 e 🏳️‍🌈'],
    ['🍎\u200D', '🍎'],
  ])('%j vira %j', (entrada, esperado) => {
    expect(normalizarNome(entrada)).toBe(esperado);
  });

  it.each(['\u200B', '\u200D\u200D', '\n\t ', '\u0007'])('%j fica vazio e é inválido', (entrada) => {
    expect(normalizarNome(entrada)).toBeNull();
  });

  it('conta o tamanho depois de limpar', () => {
    expect(normalizarNome(`${'x'.repeat(60)}\u200B`)).toBe('x'.repeat(60));
  });
});

describe('normalizarNome: precisa de algo que se veja', () => {
  it.each(['\u3164', '\u2800', '\uFFA0', '\u034F', '\uFE0F', '\u{E0100}', '\u3164 \u2800\uFE0F', '\u0301'])(
    '%j é inválido',
    (entrada) => {
      expect(normalizarNome(entrada)).toBeNull();
    },
  );

  it.each(['\uD800', 'arroz\uDC00', '\uDFFF\uD800'])('surrogate solto em %j é recusado', (entrada) => {
    expect(normalizarNome(entrada)).toBeNull();
  });

  it.each(['❤️', '1️⃣', '👨‍👩‍👧', '👍🏽', '🇧🇷', 'é', 'नमक', '.'])('%j continua valendo', (entrada) => {
    expect(normalizarNome(entrada)).toBe(entrada);
  });
});

describe('normalizarNome: texto enorme', () => {
  it.each(['\uFE0F', '\u{1F3FD}'])('recusa %j repetido sem travar', (caractere) => {
    const inicio = performance.now();
    expect(normalizarNome(caractere.repeat(21_000))).toBeNull();
    expect(performance.now() - inicio).toBeLessThan(200);
  });

  it('recusa texto bruto acima de 1000 unidades, mesmo que limpo coubesse', () => {
    expect(normalizarNome(`a${'\u200B'.repeat(999)}`)).toBe('a');
    expect(normalizarNome(`a${'\u200B'.repeat(1000)}`)).toBeNull();
  });
});

describe('restaurarItens', () => {
  const cheia = (quantos: number) => {
    let lista = listaVazia();
    for (let i = 0; i < quantos; i++) lista = adicionarItem(lista, { id: `${i}`, nome: `item ${i}` });
    return congelar(lista);
  };
  /** Remove um a um, anotando a posição como a tela faz. */
  const remover = (lista: Lista, ...ids: string[]) => {
    const remocoes = ids.map((id) => {
      const posicao = lista.itens.findIndex((item) => item.id === id);
      const item = lista.itens[posicao]!;
      lista = removerItem(lista, id);
      return { item, posicao };
    });
    return { lista: congelar(lista), remocoes };
  };
  const ids = (lista: Lista) => lista.itens.map((item) => item.id);

  it('devolve tudo às posições originais, com preço e marcação', () => {
    const original = congelar(porNoCarrinho(editarItem(cheia(5), '1', { precoCentavos: 500 }), '1'));
    const { lista, remocoes } = remover(original, '1', '0', '3');
    expect(restaurarItens(lista, remocoes)).toEqual({ lista: original, restantes: [] });
  });

  it('não duplica id', () => {
    const lista = cheia(2);
    expect(restaurarItens(lista, [{ item: lista.itens[0]!, posicao: 0 }])).toEqual({ lista, restantes: [] });
  });

  it('com a lista cheia, voltam primeiro as remoções mais antigas, e o resto depois', () => {
    const original = cheia(ITENS_MAX);
    const removida = remover(original, '5', '1', '2');
    const comNovos = adicionarItem(adicionarItem(removida.lista, { id: 'x', nome: 'x' }), { id: 'y', nome: 'y' });

    const parte = restaurarItens(comNovos, removida.remocoes);
    expect(parte.lista.itens).toHaveLength(ITENS_MAX);
    expect(ids(parte.lista)).toContain('5');
    expect(parte.restantes.map((r) => r.item.id)).toEqual(['1', '2']);

    const comEspaco = removerItem(removerItem(parte.lista, 'x'), 'y');
    const resto = restaurarItens(comEspaco, parte.restantes);
    expect(resto.restantes).toEqual([]);
    expect(ids(resto.lista)).toEqual(ids(original));
  });
});

describe('editarItem', () => {
  it('un para kg sem novos valores mantém a quantidade e apaga o preço', () => {
    const comPreco = editarItem(base(), 'a', { quantidadeMil: 3000, precoCentavos: 500 });
    expect(editarItem(comPreco, 'a', { unidade: 'kg' }).itens[0]).toMatchObject({
      unidade: 'kg',
      quantidadeMil: 3000,
      precoCentavos: null,
    });
  });

  it('muda só o item pedido', () => {
    const lista = base();
    const nova = editarItem(lista, 'a', { nome: ' arroz integral ', quantidadeMil: 2000, precoCentavos: 899 });
    expect(nova.itens[0]).toMatchObject({ nome: 'arroz integral', quantidadeMil: 2000, precoCentavos: 899 });
    expect(nova.itens[1]).toBe(lista.itens[1]);
  });

  it('permite apagar o preço', () => {
    const comPreco = editarItem(base(), 'a', { precoCentavos: 500 });
    expect(editarItem(comPreco, 'a', { precoCentavos: null }).itens[0]?.precoCentavos).toBeNull();
  });

  it.each([
    { nome: ' ' },
    { quantidadeMil: 0 },
    { quantidadeMil: 1500 },
    { quantidadeMil: 10_000_000 },
    { precoCentavos: -1 },
    { precoCentavos: 10_000_000 },
    { precoCentavos: 1.5 },
    { nome: 'válido', precoCentavos: -1 },
  ])('não aplica nada quando algo é inválido: %o', (mudancas) => {
    const lista = base();
    expect(editarItem(lista, 'a', mudancas)).toBe(lista);
  });

  it('ignora id inexistente', () => {
    const lista = base();
    expect(editarItem(lista, 'z', { nome: 'x' })).toBe(lista);
  });

  it('kg para un com fração volta a 1 un', () => {
    expect(editarItem(base(), 'b', { unidade: 'un' }).itens[1]).toMatchObject({ unidade: 'un', quantidadeMil: 1000 });
  });

  it('kg para un com quantidade inteira mantém a quantidade', () => {
    const inteiro = editarItem(base(), 'b', { quantidadeMil: 3000 });
    expect(editarItem(inteiro, 'b', { unidade: 'un' }).itens[1]?.quantidadeMil).toBe(3000);
  });

  it('recusa quantidade fracionada informada junto com un', () => {
    const lista = base();
    expect(editarItem(lista, 'b', { unidade: 'un', quantidadeMil: 1250 })).toBe(lista);
  });

  it('trocar a unidade apaga o preço, que era por outra unidade', () => {
    const comPreco = editarItem(base(), 'b', { precoCentavos: 3990 });
    expect(editarItem(comPreco, 'b', { unidade: 'un' }).itens[1]?.precoCentavos).toBeNull();
    expect(editarItem(comPreco, 'b', { unidade: 'un', precoCentavos: 700 }).itens[1]?.precoCentavos).toBe(700);
    expect(editarItem(comPreco, 'b', { unidade: 'kg' }).itens[1]?.precoCentavos).toBe(3990);
  });
});

describe('remover e carrinho', () => {
  it('remove o item sem alterar o original', () => {
    const lista = base();
    expect(removerItem(lista, 'a').itens.map((i) => i.id)).toEqual(['b']);
    expect(lista.itens).toHaveLength(2);
  });

  it('põe e tira do carrinho', () => {
    const com = congelar(porNoCarrinho(base(), 'a'));
    expect(com.itens[0]?.noCarrinho).toBe(true);
    expect(tirarDoCarrinho(com, 'a').itens[0]?.noCarrinho).toBe(false);
  });

  it('ignora id inexistente', () => {
    const lista = base();
    expect(removerItem(lista, 'z')).toBe(lista);
    expect(porNoCarrinho(lista, 'z')).toBe(lista);
    expect(tirarDoCarrinho(lista, 'z')).toBe(lista);
  });
});

describe('resumirLista', () => {
  it('lista vazia', () => {
    expect(resumirLista(listaVazia())).toEqual({ totalCentavos: 0, semPreco: 0, faltando: 0 });
  });

  it('R$ 0,10 + R$ 0,20 = R$ 0,30 exatos', () => {
    let lista = base();
    lista = porNoCarrinho(editarItem(lista, 'a', { precoCentavos: 10 }), 'a');
    lista = porNoCarrinho(editarItem(lista, 'b', { precoCentavos: 20, quantidadeMil: 1000 }), 'b');
    expect(resumirLista(lista).totalCentavos).toBe(30);
  });

  it('soma subtotais já arredondados', () => {
    let lista = base();
    for (const id of ['a', 'b']) {
      lista = editarItem(lista, id, { unidade: 'kg', quantidadeMil: 500, precoCentavos: 1 });
      lista = porNoCarrinho(lista, id);
    }
    expect(resumirLista(lista).totalCentavos).toBe(2);
  });

  it('item no carrinho sem preço fica fora do total e é contado no aviso', () => {
    let lista = porNoCarrinho(base(), 'a');
    expect(resumirLista(lista)).toEqual({ totalCentavos: 0, semPreco: 1, faltando: 1 });
    lista = editarItem(lista, 'b', { precoCentavos: 3990 });
    expect(resumirLista(lista)).toEqual({ totalCentavos: 0, semPreco: 1, faltando: 1 });
    lista = porNoCarrinho(lista, 'b');
    expect(resumirLista(lista)).toEqual({ totalCentavos: 4988, semPreco: 1, faltando: 0 });
  });
});

describe('preço zero', () => {
  it('item no carrinho com preço zero não conta como sem preço', () => {
    const lista = porNoCarrinho(editarItem(base(), 'a', { precoCentavos: 0 }), 'a');
    expect(resumirLista(lista)).toEqual({ totalCentavos: 0, semPreco: 0, faltando: 1 });
  });
});

describe('novaCompra', () => {
  const usada = () => congelar(porNoCarrinho(editarItem(base(), 'b', { precoCentavos: 3990 }), 'b'));

  it('mantém nomes, unidades e quantidades, limpando preço e marcação', () => {
    expect(novaCompra(usada(), 'manter')).toEqual(base());
  });

  it('começa do zero', () => {
    expect(novaCompra(usada(), 'zerar')).toEqual(listaVazia());
  });
});

describe('receber uma lista', () => {
  const de = (...nomes: string[]): Lista => ({
    versao: 1,
    itens: nomes.map((nome, i) => ({
      id: `${i}`,
      nome,
      unidade: 'un',
      quantidadeMil: 1000,
      precoCentavos: null,
      noCarrinho: false,
    })),
  });
  const gerador = () => {
    let n = 0;
    return () => `novo-${n++}`;
  };

  it('juntar mantém os atuais e traz dos que faltam só nome, unidade e quantidade', () => {
    const atual = de('Feijão', 'sal');
    const recebida = de('FEIJAO', 'Sál', 'café');
    recebida.itens[2] = { ...recebida.itens[2]!, unidade: 'kg', quantidadeMil: 250, precoCentavos: 500, noCarrinho: true };

    const junta = juntarListas(atual, recebida, gerador())!;
    expect(junta.itens.slice(0, 2)).toEqual(atual.itens);
    expect(junta.itens[2]).toEqual({ ...recebida.itens[2], id: 'novo-0', precoCentavos: null, noCarrinho: false });
    expect(junta.itens).toHaveLength(3);
  });

  it('juntar sem nada novo devolve a própria lista', () => {
    const atual = de('sal');
    expect(juntarListas(atual, de('Sal'), gerador())).toBe(atual);
  });

  it('juntar aceita exatamente 300 e recusa 301', () => {
    const atual = de(...Array.from({ length: ITENS_MAX - 1 }, (_, i) => `item ${i}`));
    expect(juntarListas(atual, de('um'), gerador())!.itens).toHaveLength(ITENS_MAX);
    expect(juntarListas(atual, de('um', 'dois'), gerador())).toBeNull();
  });

  it('substituir troca todos os ids recebidos', () => {
    expect(comIdsNovos(de('a', 'b'), gerador()).itens.map((i) => i.id)).toEqual(['novo-0', 'novo-1']);
  });
});
