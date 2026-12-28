import { useEffect, useState } from 'preact/hooks';
import { gravarMarca, lerMarca } from '../data/armazenamento.ts';
import { obterArmazenamento } from './useArmazem.ts';

/** Evento do Chrome que ainda não está nos tipos do DOM. */
type Convite = Event & { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

export type Instalacao = { dispensar: () => void } & ({ tipo: 'botao'; instalar: () => void } | { tipo: 'iphone' });

/** No iPhone só o Safari tem "Adicionar à Tela de Início" garantido, e não há evento para o convite. */
export const ehSafariDoIphone = (agente: string): boolean =>
  /iPhone|iPad|iPod/.test(agente) && /Safari\//.test(agente) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(agente);

export const instalado = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Dica de instalação, ou null quando não há o que sugerir. Dispensada, não volta. */
export function useInstalacao(): Instalacao | null {
  const [dispensada, setDispensada] = useState(() => lerMarca(obterArmazenamento(), 'instalacao'));
  const [convite, setConvite] = useState<Convite | null>(null);

  function dispensar() {
    gravarMarca(obterArmazenamento(), 'instalacao');
    setDispensada(true);
  }

  useEffect(() => {
    const aoConvidar = (evento: Event) => {
      // Dispensada ou não, o convite do navegador não aparece sozinho por cima da lista.
      evento.preventDefault();
      setConvite(evento as Convite);
    };
    const aoInstalar = () => setConvite(null);
    window.addEventListener('beforeinstallprompt', aoConvidar);
    window.addEventListener('appinstalled', aoInstalar);
    return () => {
      window.removeEventListener('beforeinstallprompt', aoConvidar);
      window.removeEventListener('appinstalled', aoInstalar);
    };
  }, []);

  if (dispensada || instalado()) return null;
  if (convite) {
    const instalar = async () => {
      // O mesmo convite não pode ser usado duas vezes.
      setConvite(null);
      await convite.prompt();
      if ((await convite.userChoice).outcome === 'dismissed') dispensar();
    };
    return { tipo: 'botao', instalar: () => void instalar(), dispensar };
  }
  return ehSafariDoIphone(navigator.userAgent) ? { tipo: 'iphone', dispensar } : null;
}
