import { useState } from 'preact/hooks';
import type { Acoes } from './acoes.ts';

export function NovaCompra({ acoes }: { acoes: Acoes }) {
  const [confirmando, setConfirmando] = useState(false);

  function fechar(focarId: string) {
    setConfirmando(false);
    acoes.focar(focarId);
  }

  function comecar(modo: 'manter' | 'zerar') {
    setConfirmando(false);
    acoes.novaCompra(modo);
  }

  if (!confirmando) {
    return (
      <button
        type="button"
        id="nova-compra"
        class="nova-compra"
        onClick={() => {
          setConfirmando(true);
          acoes.focar('confirmar-nova');
        }}
      >
        Nova compra
      </button>
    );
  }

  return (
    <section
      class="editor"
      id="confirmar-nova"
      tabIndex={-1}
      aria-labelledby="titulo-nova"
      onKeyDown={(e) => e.key === 'Escape' && fechar('nova-compra')}
    >
      <h2 id="titulo-nova">Começar uma nova compra?</h2>
      <p>Manter os nomes guarda itens e quantidades e apaga preços e marcações. Começar do zero apaga a lista.</p>
      <div class="botoes">
        <button type="button" class="principal" onClick={() => comecar('manter')}>
          Manter os nomes
        </button>
        <button type="button" class="perigo" onClick={() => comecar('zerar')}>
          Começar do zero
        </button>
        <button type="button" onClick={() => fechar('nova-compra')}>
          Cancelar
        </button>
      </div>
    </section>
  );
}
