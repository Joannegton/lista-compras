import type { ErroCodigo } from '../data/compartilhar.ts';
import { NOME_MAX } from '../domain/lista.ts';
import type { Unidade } from '../domain/quantidade.ts';

export function erroDeNome(texto: string): string {
  return [...texto.trim()].length > NOME_MAX ? `Use até ${NOME_MAX} caracteres.` : 'Digite o nome do item.';
}

export function erroDeQuantidade(unidade: Unidade): string {
  return unidade === 'un' ? 'Use um número inteiro, de 1 a 9999.' : 'Use um peso como 1,250 (até 9999).';
}

export const ERRO_PRECO = 'Preço inválido. Use algo como 4,99 (até 99999,99).';

export const ERROS_CODIGO: Record<ErroCodigo, string> = {
  incompleto: 'O link ou código está incompleto. Copie tudo e tente de novo.',
  versao: 'Essa lista veio de uma versão mais nova do app. Recarregue a página e tente de novo.',
  grande: 'Texto grande demais para ser uma lista.',
  'nao-e-lista': 'Isso não é uma lista deste app.',
};
