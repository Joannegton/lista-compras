import type { Lista } from '../domain/lista.ts';

export type Acoes = {
  /** Aplica uma operação do domínio, salva e devolve a lista resultante. */
  mudar(operacao: (lista: Lista) => Lista): Lista;
  /** Remove com direito a "Desfazer". */
  remover(id: string): void;
  /** Começa outra compra, com direito a "Desfazer". */
  novaCompra(modo: 'manter' | 'zerar'): void;
  /** Move o foco para o elemento com este id depois de redesenhar. */
  focar(id: string): void;
  /** Mensagem para o leitor de tela. */
  anunciar(mensagem: string): void;
};
