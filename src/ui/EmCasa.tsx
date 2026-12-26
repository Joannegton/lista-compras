import { useState } from 'preact/hooks';
import type { Item } from '../domain/lista.ts';
import { formatarQuantidade } from '../domain/quantidade.ts';
import type { Acoes } from './acoes.ts';
import { AdicionarItem } from './AdicionarItem.tsx';
import { EditorCasa } from './EditorCasa.tsx';
import { Enviar } from './Enviar.tsx';
import { Receber } from './Receber.tsx';

export function EmCasa({ itens, acoes }: { itens: Item[]; acoes: Acoes }) {
  const [editando, setEditando] = useState<string | null>(null);

  return (
    <>
      <AdicionarItem rotulo="O que comprar?" itens={itens} acoes={acoes} />
      <section aria-labelledby="titulo-lista">
        <h2 id="titulo-lista">Minha lista</h2>
        {itens.length === 0 && (
          <p class="vazio">Sua lista está vazia. Digite o primeiro item acima e toque em Adicionar.</p>
        )}
        <ul>
          {itens.map((item) => (
            <li key={item.id}>
              {editando === item.id ? (
                <EditorCasa item={item} acoes={acoes} aoFechar={() => setEditando(null)} />
              ) : (
                <div class="linha">
                  <button type="button" class="item" id={`item-${item.id}`} onClick={() => setEditando(item.id)}>
                    <span class="nome">{item.nome}</span>
                    <span class="detalhe">{formatarQuantidade(item.quantidadeMil, item.unidade)}</span>
                  </button>
                  <button type="button" aria-label={`Remover ${item.nome}`} onClick={() => acoes.remover(item.id)}>
                    ✕
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
      <div class="envio">
        {itens.length > 0 && <Enviar itens={itens} acoes={acoes} />}
        <Receber acoes={acoes} />
      </div>
    </>
  );
}
