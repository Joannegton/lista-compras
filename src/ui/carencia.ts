import { useRef } from 'preact/hooks';

const CARENCIA_MS = 1000;

/** Para o que surge sozinho na tela: o toque que já vinha a caminho não aciona o botão recém-chegado. */
export function useCarencia() {
  const surgiu = useRef(performance.now());
  return (acao: () => void) => () => {
    if (performance.now() - surgiu.current >= CARENCIA_MS) acao();
  };
}
