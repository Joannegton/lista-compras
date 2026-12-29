import { useEffect, useRef, useState } from 'preact/hooks';
import { abrirArmazem, type Armazenamento } from '../data/armazenamento.ts';
import { buscarRemota, enviarRemota, mesclar, type Remota } from '../data/sincronizar.ts';
import { juntarListas, type Lista } from '../domain/lista.ts';
import { novoId } from './id.ts';

/** window.localStorage lança erro quando o navegador bloqueia o armazenamento. */
export function obterArmazenamento(): Armazenamento | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const mesma = (a: Lista, b: Lista) => JSON.stringify(a) === JSON.stringify(b);
const MARCA_SINCRONIZADO = 'lista-mercado:sincronizado';

/**
 * Lista compartilhada: o servidor é a fonte comum (todos veem e modificam a mesma lista);
 * o localStorage é cópia para abrir offline. Mudanças sobem com debounce; a cada 3s (e ao
 * voltar o foco) busca o que a outra pessoa mudou. Conflito resolve com merge de três vias.
 */
export function useArmazem() {
  const [armazem] = useState(() => abrirArmazem(obterArmazenamento()));
  const [estado, setEstado] = useState(armazem.estado);
  const atual = useRef(estado.lista);
  const base = useRef<Lista | null>(null); // última lista igual à do servidor
  const revisao = useRef<number | null>(null);
  const enviando = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  function adotar(lista: Lista) {
    atual.current = lista;
    setEstado(armazem.adotar(lista));
  }

  async function empurrar(): Promise<void> {
    if (enviando.current || revisao.current === null || !base.current) return;
    if (mesma(atual.current, base.current)) return;
    enviando.current = true;
    try {
      const enviada = atual.current;
      const resposta = await enviarRemota(revisao.current, enviada);
      if (!resposta) return; // sem rede: tenta no próximo ciclo
      if (mesma(resposta.lista, enviada)) {
        base.current = enviada;
        revisao.current = resposta.revisao;
      } else {
        // Outra pessoa gravou antes: mescla e tenta de novo com a revisão nova.
        const mesclada = mesclar(base.current, atual.current, resposta.lista);
        base.current = resposta.lista;
        revisao.current = resposta.revisao;
        if (!mesma(mesclada, atual.current)) adotar(mesclada);
      }
    } finally {
      enviando.current = false;
    }
    if (base.current && !mesma(atual.current, base.current)) void empurrar();
  }

  function agendarEnvio() {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => void empurrar(), 400);
  }

  async function puxar(): Promise<void> {
    const remota: Remota | null = await buscarRemota();
    if (!remota) return;
    if (revisao.current === null) {
      // Primeira sincronização neste aparelho: junta o que já havia local com a lista comum,
      // sem duplicar nomes, para ninguém perder itens ao entrar.
      let primeira = true;
      try { primeira = localStorage.getItem(MARCA_SINCRONIZADO) !== 'sim'; } catch { /* segue */ }
      const junta = primeira ? juntarListas(remota.lista, atual.current, novoId) : null;
      base.current = remota.lista;
      revisao.current = remota.revisao;
      adotar(junta ?? remota.lista);
      try { localStorage.setItem(MARCA_SINCRONIZADO, 'sim'); } catch { /* segue */ }
      void empurrar();
      return;
    }
    if (remota.revisao === revisao.current) return;
    if (base.current && mesma(atual.current, base.current)) {
      base.current = remota.lista;
      revisao.current = remota.revisao;
      adotar(remota.lista);
    } else {
      void empurrar(); // tenho mudança pendente: o merge resolve no envio
    }
  }

  useEffect(() => {
    // Chave opcional (?chave=...) fica guardada e sai da barra de endereço.
    try {
      const chave = new URLSearchParams(location.search).get('chave');
      if (chave) {
        localStorage.setItem('lista-mercado:chave', chave);
        history.replaceState(history.state, '', location.pathname);
      }
    } catch { /* segue sem chave */ }
    void puxar();
    const intervalo = setInterval(() => { void puxar(); void empurrar(); }, 3000);
    const aoVoltar = () => { if (!document.hidden) void puxar(); };
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('focus', aoVoltar);
    const aoMudar = (evento: StorageEvent) => {
      const novo = armazem.receber(evento.key, evento.newValue);
      atual.current = novo.lista;
      setEstado(novo);
    };
    window.addEventListener('storage', aoMudar);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', aoVoltar);
      window.removeEventListener('focus', aoVoltar);
      window.removeEventListener('storage', aoMudar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armazem]);

  return {
    estado,
    mudar(operacao: (lista: Lista) => Lista): Lista {
      const novo = armazem.mudar(operacao);
      atual.current = novo.lista;
      setEstado(novo);
      agendarEnvio();
      return novo.lista;
    },
    dispensarProblema: () => setEstado(armazem.dispensarProblema()),
  };
}
