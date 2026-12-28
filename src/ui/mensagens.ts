import { NOME_MAX } from '../domain/lista.ts';
import type { Unidade } from '../domain/quantidade.ts';

export function erroDeNome(texto: string): string {
  return [...texto.trim()].length > NOME_MAX ? `Use até ${NOME_MAX} caracteres.` : 'Digite o nome do item.';
}

export function erroDeQuantidade(unidade: Unidade): string {
  return unidade === 'un' ? 'Use um número inteiro, de 1 a 9999.' : 'Use um peso como 1,250 (até 9999).';
}

export const ERRO_PRECO = 'Preço inválido. Use algo como 4,99 (até 99999,99).';
