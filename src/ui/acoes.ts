import type { Lista } from '../domain/lista.ts';

export type Acoes = {
  /** Aplica uma operação do domínio, salva e devolve a lista resultante. */
  mudar(operacao: (lista: Lista) => Lista): Lista;
  /** Remove com direito a "Desfazer". */
  remover(id: string): void;
  /** Começa outra compra, com direito a "Desfazer". */
  novaCompra(modo: 'manter' | 'zerar'): void;
  /** Mostra a prévia de uma lista que veio de fora; nada é gravado ainda. */
  receber(lista: Lista): void;
  /** Move o foco para o elemento com este id depois de redesenhar. */
  focar(id: string): void;
  /** Mensagem para o leitor de tela. */
  anunciar(mensagem: string): void;
  /** Avisa que um formulário abriu; chame o que ela devolve quando fechar. */
  editando(): () => void;
};
