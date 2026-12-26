import { describe, expect, it } from 'vitest';
import {
  CHAVE,
  CHAVE_INVALIDA,
  abrirArmazem,
  lerAba,
  lerCompra,
  marcarNovaCompra,
  salvarAba,
  validarLista,
  type Armazenamento,
} from '../src/data/armazenamento.ts';
import { ITENS_MAX, adicionarItem, listaVazia, type Item, type Lista } from '../src/domain/lista.ts';

function memoria(inicial: Record<string, string> = {}) {
  const dados = new Map(Object.entries(inicial));
  const controle = { cheio: false, ilegivel: false };
  const armazenamento: Armazenamento = {
    getItem(chave) {
      if (controle.ilegivel) throw new Error('SecurityError');
      return dados.get(chave) ?? null;
    },
    setItem(chave, valor) {
      if (controle.cheio) throw new Error('QuotaExceededError');
      dados.set(chave, valor);
    },
  };
  return { armazenamento, dados, controle };
}

const item: Item = {
  id: 'a',
  nome: 'arroz',
  unidade: 'un',
  quantidadeMil: 2000,
  precoCentavos: 499,
  noCarrinho: true,
};
const lista: Lista = { versao: 1, itens: [item] };
const texto = JSON.stringify(lista);
const adicionar = (id: string) => (l: Lista) => adicionarItem(l, { id, nome: id });
const ids = (l: Lista) => l.itens.map((i) => i.id);

describe('validarLista', () => {
  it('aceita uma lista válida', () => {
    expect(validarLista(JSON.parse(texto))).toEqual(lista);
    expect(validarLista(listaVazia())).toEqual(listaVazia());
    expect(validarLista({ versao: 1, itens: [{ ...item, precoCentavos: null }] })).not.toBeNull();
  });

  it('devolve só os campos conhecidos', () => {
    const extra = { versao: 1, x: 1, itens: [{ ...item, y: 2 }] };
    expect(validarLista(extra)).toStrictEqual(lista);
    const comProto = JSON.parse(`{"versao":1,"itens":[],"__proto__":{"z":1}}`) as unknown;
    expect(validarLista(comProto)).toStrictEqual(listaVazia());
  });

  it('normaliza o nome', () => {
    expect(validarLista({ versao: 1, itens: [{ ...item, nome: ' ar\u200Broz ' }] })?.itens[0]?.nome).toBe('arroz');
  });

  it.each([
    null,
    undefined,
    1,
    'x',
    [],
    {},
    { versao: 2, itens: [] },
    { versao: '1', itens: [] },
    { versao: 1 },
    { versao: 1, itens: {} },
    { versao: 1, itens: [null] },
    { versao: 1, itens: [[]] },
    { versao: 1, itens: [item, item] },
    { versao: 1, itens: Array.from({ length: ITENS_MAX + 1 }, (_, i) => ({ ...item, id: `${i}` })) },
  ])('recusa %#', (dado) => {
    expect(validarLista(dado)).toBeNull();
  });

  it.each([
    { id: '' },
    { id: 1 },
    { id: 'x'.repeat(65) },
    { nome: '' },
    { nome: 'x'.repeat(61) },
    { nome: 5 },
    { unidade: 'l' },
    { quantidadeMil: 0 },
    { quantidadeMil: 1500 },
    { quantidadeMil: '1000' },
    { precoCentavos: -1 },
    { precoCentavos: 1.5 },
    { precoCentavos: '499' },
    { precoCentavos: undefined },
    { noCarrinho: 1 },
  ])('recusa item com %o', (campo) => {
    expect(validarLista({ versao: 1, itens: [{ ...item, ...campo }] })).toBeNull();
  });
});

describe('abrirArmazem', () => {
  it('começa vazio sem gravar nada', () => {
    const m = memoria();
    expect(abrirArmazem(m.armazenamento).estado()).toEqual({ lista: listaVazia(), problema: null, salvo: true });
    expect(m.dados.size).toBe(0);
  });

  it('lê o que foi salvo e salva a cada mudança', () => {
    const m = memoria({ [CHAVE]: texto });
    const armazem = abrirArmazem(m.armazenamento);
    expect(armazem.estado().lista).toEqual(lista);
    armazem.mudar(adicionar('b'));
    expect(ids(abrirArmazem(m.armazenamento).estado().lista)).toEqual(['a', 'b']);
  });

  it.each(['{', 'null', '{"versao":9,"itens":[]}'])('dado inválido %j: copia, avisa e segue', (ruim) => {
    const m = memoria({ [CHAVE]: ruim });
    const armazem = abrirArmazem(m.armazenamento);
    expect(armazem.estado()).toEqual({ lista: listaVazia(), problema: 'invalida', salvo: true });
    expect(m.dados.get(CHAVE_INVALIDA)).toBe(ruim);
    armazem.mudar(adicionar('b'));
    expect(ids(validarLista(JSON.parse(m.dados.get(CHAVE)!))!)).toEqual(['b']);
  });

  it('se não dá para copiar o dado inválido, não grava por cima dele', () => {
    const m = memoria({ [CHAVE]: '{' });
    m.controle.cheio = true;
    const armazem = abrirArmazem(m.armazenamento);
    m.controle.cheio = false;
    const estado = armazem.mudar(adicionar('b'));
    expect(estado.salvo).toBe(false);
    expect(ids(estado.lista)).toEqual(['b']);
    expect(m.dados.get(CHAVE)).toBe('{');
  });

  it('armazenamento ausente: segue em memória', () => {
    const armazem = abrirArmazem(null);
    expect(armazem.estado().salvo).toBe(false);
    armazem.mudar(adicionar('a'));
    expect(ids(armazem.mudar(adicionar('b')).lista)).toEqual(['a', 'b']);
  });

  it('leitura bloqueada: segue em memória sem quebrar', () => {
    const m = memoria();
    m.controle.ilegivel = true;
    const armazem = abrirArmazem(m.armazenamento);
    expect(armazem.estado().salvo).toBe(false);
    expect(ids(armazem.mudar(adicionar('a')).lista)).toEqual(['a']);
  });

  it('cheio: mantém as mudanças em memória e o aviso some quando volta a salvar', () => {
    const m = memoria({ [CHAVE]: texto });
    const armazem = abrirArmazem(m.armazenamento);
    m.controle.cheio = true;
    armazem.mudar(adicionar('b'));
    const cheio = armazem.mudar(adicionar('c'));
    expect(cheio.salvo).toBe(false);
    expect(ids(cheio.lista)).toEqual(['a', 'b', 'c']);
    m.controle.cheio = false;
    expect(armazem.mudar(adicionar('d')).salvo).toBe(true);
    expect(ids(validarLista(JSON.parse(m.dados.get(CHAVE)!))!)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('duas abas: uma não apaga o que a outra gravou', () => {
    const m = memoria();
    const um = abrirArmazem(m.armazenamento);
    const dois = abrirArmazem(m.armazenamento);
    um.mudar(adicionar('a'));
    expect(ids(dois.receber(CHAVE, m.dados.get(CHAVE)!).lista)).toEqual(['a']);
    dois.mudar(adicionar('b'));
    // Mesmo sem o evento ter chegado, a mudança parte do que está salvo.
    um.mudar(adicionar('c'));
    expect(ids(validarLista(JSON.parse(m.dados.get(CHAVE)!))!)).toEqual(['a', 'b', 'c']);
  });

  it('ignora evento de outra chave, apagado ou inválido', () => {
    const armazem = abrirArmazem(memoria({ [CHAVE]: texto }).armazenamento);
    for (const [chave, valor] of [['outra', '{}'], [CHAVE, null], [CHAVE, '{'], [null, null]] as const) {
      expect(armazem.receber(chave, valor).lista).toEqual(lista);
    }
  });
});

describe('abrirArmazem com o app aberto', () => {
  it.each(['{', '{"versao":9,"itens":[]}'])('conteúdo ilegível %j: copia e avisa antes de gravar por cima', (ruim) => {
    const m = memoria({ [CHAVE]: texto });
    const armazem = abrirArmazem(m.armazenamento);
    m.dados.set(CHAVE, ruim);
    const estado = armazem.mudar(adicionar('b'));
    expect(m.dados.get(CHAVE_INVALIDA)).toBe(ruim);
    expect(estado.problema).toBe('invalida');
    expect(ids(estado.lista)).toEqual(['a', 'b']);
    expect(estado.salvo).toBe(true);
  });

  it('se não dá para copiar, mantém o conteúdo ilegível e avisa', () => {
    const m = memoria({ [CHAVE]: texto });
    const armazem = abrirArmazem(m.armazenamento);
    m.dados.set(CHAVE, '{');
    const original = m.armazenamento.setItem;
    m.armazenamento.setItem = (chave, valor) => {
      if (chave === CHAVE_INVALIDA) throw new Error('QuotaExceededError');
      original(chave, valor);
    };
    const estado = armazem.mudar(adicionar('b'));
    expect(estado.problema).toBe('invalida-sem-copia');
    expect(estado.salvo).toBe(false);
    expect(m.dados.get(CHAVE)).toBe('{');
  });

  it('não adota a lista de outra aba enquanto há mudanças sem salvar', () => {
    const m = memoria({ [CHAVE]: texto });
    const armazem = abrirArmazem(m.armazenamento);
    m.controle.cheio = true;
    armazem.mudar(adicionar('b'));
    expect(ids(armazem.receber(CHAVE, texto).lista)).toEqual(['a', 'b']);
  });
});

describe('número da compra', () => {
  it('avança a cada nova compra e não quebra sem armazenamento', () => {
    const m = memoria();
    expect(lerCompra(m.armazenamento)).toBe(0);
    marcarNovaCompra(m.armazenamento);
    marcarNovaCompra(m.armazenamento);
    expect(lerCompra(m.armazenamento)).toBe(2);
    m.controle.cheio = m.controle.ilegivel = true;
    expect(() => marcarNovaCompra(m.armazenamento)).not.toThrow();
    expect(lerCompra(null)).toBe(0);
  });
});

describe('última aba', () => {
  it('lembra a aba e usa "casa" quando não há nada válido', () => {
    const m = memoria();
    expect(lerAba(m.armazenamento)).toBe('casa');
    salvarAba(m.armazenamento, 'mercado');
    expect(lerAba(m.armazenamento)).toBe('mercado');
    expect(lerAba(memoria({ 'lista-mercado:aba': 'x' }).armazenamento)).toBe('casa');
  });

  it('não quebra sem armazenamento', () => {
    const m = memoria();
    m.controle.cheio = m.controle.ilegivel = true;
    expect(lerAba(m.armazenamento)).toBe('casa');
    expect(() => salvarAba(m.armazenamento, 'mercado')).not.toThrow();
    expect(lerAba(null)).toBe('casa');
  });
});
