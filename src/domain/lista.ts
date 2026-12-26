import { calcularSubtotal, precoValido } from './dinheiro.ts';
import { quantidadeValida, type Unidade } from './quantidade.ts';

export const ITENS_MAX = 300;
export const NOME_MIN = 1;
export const NOME_MAX = 60;

export type Item = {
  id: string;
  nome: string;
  unidade: Unidade;
  quantidadeMil: number;
  /** Preço de 1 un ou de 1 kg; null = ainda não informado. */
  precoCentavos: number | null;
  noCarrinho: boolean;
};

export type Lista = { versao: 1; itens: Item[] };

export type NovoItem = { id: string; nome: string; unidade?: Unidade; quantidadeMil?: number };

export type Mudancas = Partial<Pick<Item, 'nome' | 'unidade' | 'quantidadeMil' | 'precoCentavos'>>;

export type Resumo = {
  totalCentavos: number;
  /** Itens no carrinho sem preço, fora do total. */
  semPreco: number;
  /** Itens que ainda não foram para o carrinho. */
  faltando: number;
};

export function listaVazia(): Lista {
  return { versao: 1, itens: [] };
}

/** Limite do texto bruto, em unidades UTF-16: bem acima de um nome real, para nem processar o resto. */
const BRUTO_MAX = 1000;

/** Controle e formatação invisíveis, menos o ZWJ que une um emoji composto (só ele olha para trás). */
const INVISIVEIS =
  /(?!\u200D(?<=\p{Extended_Pictographic}[\p{Emoji_Modifier}\uFE0F]*\u200D)(?=\p{Extended_Pictographic}))[\p{Cc}\p{Cf}]/gu;

/** Nome em uma linha, sem invisíveis nem espaços sobrando, ou null se ficar fora dos limites. */
export function normalizarNome(nome: string): string | null {
  if (nome.length > BRUTO_MAX) return null;
  // Quebras e tabulações viram espaço antes, senão sairiam junto com os controles e colariam palavras.
  const limpo = nome.replace(/[\t\n\v\f\r\u0085]/g, ' ').replace(INVISIVEIS, '').replace(/\s+/g, ' ').trim();
  const tamanho = [...limpo].length;
  return tamanho >= NOME_MIN && tamanho <= NOME_MAX ? limpo : null;
}

/*
 * Todas as operações devolvem uma lista nova. Quando não há o que fazer (entrada inválida,
 * id inexistente, lista cheia), devolvem a própria lista recebida.
 */

export function adicionarItem(lista: Lista, novo: NovoItem): Lista {
  const { id, unidade = 'un', quantidadeMil = 1000 } = novo;
  const nome = normalizarNome(novo.nome);
  if (
    nome === null ||
    !quantidadeValida(quantidadeMil, unidade) ||
    id === '' ||
    lista.itens.some((item) => item.id === id) ||
    lista.itens.length >= ITENS_MAX
  ) {
    return lista;
  }
  const item: Item = { id, nome, unidade, quantidadeMil, precoCentavos: null, noCarrinho: false };
  return { ...lista, itens: [...lista.itens, item] };
}

/**
 * Aplica todas as mudanças ou nenhuma. Ao trocar de unidade sem informar os novos valores,
 * o preço é apagado (era por outra unidade) e uma fração de kg vira 1 un.
 */
export function editarItem(lista: Lista, id: string, mudancas: Mudancas): Lista {
  const atual = lista.itens.find((item) => item.id === id);
  if (!atual) return lista;

  const unidade = mudancas.unidade ?? atual.unidade;
  const trocouUnidade = unidade !== atual.unidade;
  const nome = normalizarNome(mudancas.nome ?? atual.nome);
  const quantidadeMil =
    mudancas.quantidadeMil ??
    (trocouUnidade && !quantidadeValida(atual.quantidadeMil, unidade) ? 1000 : atual.quantidadeMil);
  const precoCentavos =
    mudancas.precoCentavos !== undefined ? mudancas.precoCentavos : trocouUnidade ? null : atual.precoCentavos;

  if (
    nome === null ||
    !quantidadeValida(quantidadeMil, unidade) ||
    (precoCentavos !== null && !precoValido(precoCentavos))
  ) {
    return lista;
  }
  return substituir(lista, { ...atual, nome, unidade, quantidadeMil, precoCentavos });
}

export function removerItem(lista: Lista, id: string): Lista {
  const itens = lista.itens.filter((item) => item.id !== id);
  return itens.length === lista.itens.length ? lista : { ...lista, itens };
}

/** Um item removido e a posição que ele tinha na lista naquele momento. */
export type Remocao = { item: Item; posicao: number };

/**
 * Desfaz remoções, dadas na ordem em que foram feitas, devolvendo cada item à posição que tinha.
 * Se não couberem todos, voltam os removidos há mais tempo; `restantes` é o que ainda falta, com as
 * posições ajustadas para uma próxima tentativa.
 */
export function restaurarItens(lista: Lista, remocoes: Remocao[]): { lista: Lista; restantes: Remocao[] } {
  // Primeiro monta a lista com todos de volta, para as posições valerem, e depois tira os que não cabem.
  let itens = [...lista.itens];
  for (const { item, posicao } of [...remocoes].reverse()) {
    if (!itens.some((outro) => outro.id === item.id)) itens.splice(posicao, 0, item);
  }
  const jaPresentes = new Set(lista.itens.map((item) => item.id));
  const ausentes = remocoes.filter(({ item }) => !jaPresentes.has(item.id));
  const sobra = ausentes.slice(Math.max(0, ITENS_MAX - lista.itens.length));

  const restantes = sobra.map(({ item }) => {
    const posicao = itens.findIndex((outro) => outro.id === item.id);
    itens = itens.filter((outro) => outro.id !== item.id);
    return { item, posicao };
  });
  const mudou = itens.length !== lista.itens.length;
  return { lista: mudou ? { ...lista, itens } : lista, restantes };
}

export function porNoCarrinho(lista: Lista, id: string): Lista {
  return marcar(lista, id, true);
}

export function tirarDoCarrinho(lista: Lista, id: string): Lista {
  return marcar(lista, id, false);
}

export function resumirLista(lista: Lista): Resumo {
  const resumo: Resumo = { totalCentavos: 0, semPreco: 0, faltando: 0 };
  for (const item of lista.itens) {
    if (!item.noCarrinho) resumo.faltando++;
    else if (item.precoCentavos === null) resumo.semPreco++;
    else resumo.totalCentavos += calcularSubtotal(item.precoCentavos, item.quantidadeMil);
  }
  return resumo;
}

/** 'manter' guarda nomes, unidades e quantidades; 'zerar' começa uma lista vazia. */
export function novaCompra(lista: Lista, modo: 'manter' | 'zerar'): Lista {
  if (modo === 'zerar') return listaVazia();
  return { ...lista, itens: lista.itens.map((item) => ({ ...item, precoCentavos: null, noCarrinho: false })) };
}

function marcar(lista: Lista, id: string, noCarrinho: boolean): Lista {
  const atual = lista.itens.find((item) => item.id === id);
  if (!atual || atual.noCarrinho === noCarrinho) return lista;
  return substituir(lista, { ...atual, noCarrinho });
}

function substituir(lista: Lista, novo: Item): Lista {
  return { ...lista, itens: lista.itens.map((item) => (item.id === novo.id ? novo : item)) };
}
