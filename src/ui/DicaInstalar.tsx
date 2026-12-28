import { useCarencia } from './carencia.ts';
import type { Instalacao } from './instalacao.ts';

export function DicaInstalar({ instalacao, aoDispensar }: { instalacao: Instalacao; aoDispensar: () => void }) {
  const depois = useCarencia();
  return (
    <aside class="instalar" aria-label="Instalar o app">
      {instalacao.tipo === 'iphone' && (
        <p>
          Para instalar: Compartilhar &gt; Adicionar à Tela de Início. O app instalado começa com a lista vazia: copie o
          código em "Enviar para o celular" e cole nele em "Receber lista".
        </p>
      )}
      <div class="botoes">
        {instalacao.tipo === 'botao' && (
          <button type="button" onClick={depois(instalacao.instalar)}>
            Instalar app
          </button>
        )}
        <button type="button" onClick={depois(aoDispensar)}>
          Agora não
        </button>
      </div>
    </aside>
  );
}
