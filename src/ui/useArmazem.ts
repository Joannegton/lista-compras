import { useEffect, useState } from 'preact/hooks';
import { abrirArmazem, type Armazenamento } from '../data/armazenamento.ts';
import type { Lista } from '../domain/lista.ts';

/** window.localStorage lança erro quando o navegador bloqueia o armazenamento. */
export function obterArmazenamento(): Armazenamento | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useArmazem() {
  const [armazem] = useState(() => abrirArmazem(obterArmazenamento()));
  const [estado, setEstado] = useState(armazem.estado);

  useEffect(() => {
    const aoMudar = (evento: StorageEvent) => setEstado(armazem.receber(evento.key, evento.newValue));
    window.addEventListener('storage', aoMudar);
    return () => window.removeEventListener('storage', aoMudar);
  }, [armazem]);

  return {
    estado,
    mudar(operacao: (lista: Lista) => Lista): Lista {
      const novo = armazem.mudar(operacao);
      setEstado(novo);
      return novo.lista;
    },
    dispensarProblema: () => setEstado(armazem.dispensarProblema()),
  };
}
