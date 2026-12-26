import { useState } from 'preact/hooks';
import { tirarDoCarrinho, type Item } from '../domain/lista.ts';
import type { Acoes } from './acoes.ts';
import { AdicionarItem } from './AdicionarItem.tsx';
import { EditorMercado } from './EditorMercado.tsx';
import { ItemMercado } from './ItemMercado.tsx';

export function NoMercado({ itens, acoes }: { itens: Item[]; acoes: Acoes }) {
  const [editando, setEditando] = useState<string | null>(null);
  const faltam = itens.filter((item) => !item.noCarrinho);
  const noCarrinho = itens.filter((item) => item.noCarrinho);

  function fechar(focarId: string) {
    setEditando(null);
    acoes.focar(`item-${focarId}`);
  }

  function devolver(item: Item) {
    acoes.mudar((lista) => tirarDoCarrinho(lista, item.id));
    acoes.anunciar(`${item.nome} voltou para Falta pegar.`);
    acoes.focar(`item-${item.id}`);
  }

  function linha(item: Item) {
    if (editando === item.id) {
      const posicao = faltam.indexOf(item);
      const proximo = faltam[posicao + 1] ?? faltam.find((outro) => outro.id !== item.id);
      return (
        <li key={item.id}>
          <EditorMercado item={item} acoes={acoes} aoFechar={fechar} proximoId={proximo?.id} />
        </li>
      );
    }
    return (
      <li key={item.id}>
        <ItemMercado
          item={item}
          aoEditar={() => setEditando(item.id)}
          {...(item.noCarrinho && { aoDevolver: () => devolver(item) })}
        />
      </li>
    );
  }

  return (
    <>
      <section aria-labelledby="titulo-falta">
        <h2 id="titulo-falta">Falta pegar</h2>
        {faltam.length === 0 && (
          <p class="vazio">
            {itens.length === 0
              ? 'Lista vazia. Adicione abaixo o que pegar, ou monte a lista na aba Em casa.'
              : 'Tudo no carrinho. Confira o total abaixo.'}
          </p>
        )}
        <ul>{faltam.map(linha)}</ul>
      </section>
      <AdicionarItem rotulo="Adicionar item fora da lista" itens={itens} acoes={acoes} aoAdicionar={setEditando} />
      <section aria-labelledby="titulo-carrinho">
        <h2 id="titulo-carrinho">No carrinho</h2>
        {noCarrinho.length === 0 && itens.length > 0 && (
          <p class="vazio">Toque num item de Falta pegar para informar quantidade e preço.</p>
        )}
        <ul>{noCarrinho.map(linha)}</ul>
      </section>
    </>
  );
}
