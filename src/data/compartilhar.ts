/*
 * Lista <-> código de envio. Formato "LM1.<base64url>": o número é a versão e o conteúdo é o JSON em
 * UTF-8 de uma tupla por item: [nome, unidade (0 = un, 1 = kg), quantidadeMil, precoCentavos, noCarrinho (0/1)].
 * Os ids não viajam: quem recebe gera os seus.
 */
import type { Lista } from '../domain/lista.ts';
import { validarLista } from './armazenamento.ts';

export const CODIGO_MAX = 64 * 1024;
/** Folga para o endereço e a mensagem que venham colados junto do código. */
export const TEXTO_MAX = CODIGO_MAX + 4096;

export type ErroCodigo = 'grande' | 'incompleto' | 'versao' | 'nao-e-lista';

export type Leitura = { lista: Lista } | { erro: ErroCodigo };

/** Devolve null se a lista não couber no limite que o outro aparelho aceita. */
export function codificarLista(lista: Lista): string | null {
  const tuplas = lista.itens.map((item) => [
    item.nome,
    item.unidade === 'kg' ? 1 : 0,
    item.quantidadeMil,
    item.precoCentavos,
    item.noCarrinho ? 1 : 0,
  ]);
  const bytes = new TextEncoder().encode(JSON.stringify(tuplas));
  const binario = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  const codigo = `LM1.${btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  return codigo.length <= CODIGO_MAX ? codigo : null;
}

/** Diz se o fragmento do endereço traz (ou deveria trazer) uma lista, e por isso deve sair da barra. */
export function temCodigo(fragmento: string): boolean {
  // O corte vem antes da busca; um código grande demais começa dentro dele e é recusado na leitura.
  return fragmento.startsWith('#l=') || /LM\d{1,4}\./.test(fragmento.slice(0, TEXTO_MAX));
}

/** Lê um código ou link, sozinho ou no meio de um texto colado. Nunca lança. */
export function lerCodigo(texto: string): Leitura {
  // Antes de qualquer busca ou decodificação: daqui em diante o trabalho é limitado.
  if (texto.length > TEXTO_MAX) return { erro: 'grande' };

  const achado = /LM(\d{1,4})\.([A-Za-z0-9_-]*)/.exec(texto);
  if (!achado) {
    // Um link cortado antes de terminar o começo do código.
    return { erro: /#l=(L(M\d*)?)?\s*$/.test(texto) ? 'incompleto' : 'nao-e-lista' };
  }
  const [codigo, versao, conteudo = ''] = achado;
  if (versao !== '1') return { erro: 'versao' };
  if (codigo.length > CODIGO_MAX) return { erro: 'grande' };

  let dados: unknown;
  try {
    const binario = atob(conteudo.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binario, (letra) => letra.charCodeAt(0));
    dados = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { erro: 'incompleto' };
  }

  const lista = Array.isArray(dados) ? validarLista({ versao: 1, itens: dados.map(paraItem) }) : null;
  return lista && lista.itens.length > 0 ? { lista } : { erro: 'nao-e-lista' };
}

/** Só as cinco posições conhecidas; o que estiver errado é recusado depois por validarLista. */
function paraItem(tupla: unknown, posicao: number): unknown {
  if (!Array.isArray(tupla)) return null;
  const [nome, unidade, quantidadeMil, precoCentavos, noCarrinho] = tupla as unknown[];
  return {
    id: `recebido-${posicao}`,
    nome,
    unidade: unidade === 0 ? 'un' : unidade === 1 ? 'kg' : null,
    quantidadeMil,
    precoCentavos,
    noCarrinho: noCarrinho === 0 ? false : noCarrinho === 1 ? true : null,
  };
}
