import { useEffect, useState } from 'preact/hooks';

/** Voltar ao app muitas vezes seguidas não consulta o servidor a cada vez. */
const INTERVALO_MS = 15 * 60_000;

/**
 * Registra o service worker e diz quando há uma versão nova. Devolve a função de "Atualizar", ou null.
 * A página nunca é recarregada sozinha, só por essa função.
 */
export function useAtualizacao(): (() => void) | null {
  const [atualizar, setAtualizar] = useState<(() => void) | null>(null);

  useEffect(() => {
    if (!import.meta.env.PROD || !window.isSecureContext || !('serviceWorker' in navigator)) return;
    const { serviceWorker } = navigator;
    let registro: ServiceWorkerRegistration | undefined;
    let verificado = 0;
    let recarregada = false;

    function recarregar() {
      if (recarregada) return;
      recarregada = true;
      location.reload();
    }

    function ativar() {
      const nova = registro?.waiting;
      // Sem versão em espera, outra aba já a ativou: falta só recarregar esta.
      if (!nova) return recarregar();
      nova.addEventListener('statechange', () => {
        if (nova.state === 'activated' || nova.state === 'redundant') recarregar();
      });
      nova.postMessage('ativar');
    }

    const avisar = () => setAtualizar(() => ativar);

    function observar(worker: ServiceWorker | null) {
      if (!worker) return;
      // Na primeira instalação não há outra versão ativa, e não há o que avisar.
      const conferir = () => worker.state === 'installed' && registro?.active && registro.active !== worker && avisar();
      worker.addEventListener('statechange', conferir);
      conferir();
    }

    function verificar() {
      const agora = Date.now();
      if (!registro || document.visibilityState !== 'visible' || !navigator.onLine) return;
      if (agora - verificado < INTERVALO_MS) return;
      verificado = agora;
      registro.update().catch(() => {});
    }

    // Outra aba ativou a versão nova: esta continua como está, só passa a mostrar o aviso.
    let controlador = serviceWorker.controller;
    function aoTrocar() {
      if (controlador) avisar();
      controlador = serviceWorker.controller;
    }

    async function registrar() {
      try {
        registro = await serviceWorker.register('/sw.js');
        if (!registro) return;
        registro.addEventListener('updatefound', () => observar(registro!.installing));
        observar(registro.waiting);
        observar(registro.installing);
        verificar();
      } catch {
        // Sem service worker o app funciona igual, só não abre sem internet.
      }
    }

    serviceWorker.addEventListener('controllerchange', aoTrocar);
    document.addEventListener('visibilitychange', verificar);
    void registrar();
    return () => {
      serviceWorker.removeEventListener('controllerchange', aoTrocar);
      document.removeEventListener('visibilitychange', verificar);
    };
  }, []);

  return atualizar;
}
