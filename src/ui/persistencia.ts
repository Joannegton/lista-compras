import { gravarMarca, lerMarca } from '../data/armazenamento.ts';
import { instalado } from './instalacao.ts';
import { obterArmazenamento } from './useArmazem.ts';

/**
 * Pede ao navegador para não descartar a lista quando faltar espaço: uma vez no navegador e outra no app
 * instalado, onde ele costuma aceitar o que antes negou. Negado, nada muda.
 */
export function pedirPersistencia(): void {
  const armazenamento = obterArmazenamento();
  const marca = instalado() ? 'persistencia-app' : 'persistencia';
  if (!armazenamento || !navigator.storage?.persist || lerMarca(armazenamento, marca)) return;
  gravarMarca(armazenamento, marca);
  navigator.storage.persist().catch(() => {});
}
