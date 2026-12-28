import { calcularSubtotal, formatarPreco } from '../domain/dinheiro.ts';
import type { Item } from '../domain/lista.ts';
import { formatarQuantidade } from '../domain/quantidade.ts';

type Props = { item: Item; aoEditar: () => void; aoDevolver?: () => void };

export function ItemMercado({ item, aoEditar, aoDevolver }: Props) {
  const { precoCentavos, quantidadeMil, unidade, noCarrinho } = item;
  const falta = noCarrinho && precoCentavos === null;
  const quantidade = formatarQuantidade(quantidadeMil, unidade);

  return (
    <div class={falta ? 'linha sem-preco' : 'linha'}>
      <button type="button" class="item" id={`item-${item.id}`} onClick={aoEditar}>
        <span class="nome">{item.nome}</span>
        <span class="detalhe">
          {noCarrinho && precoCentavos !== null ? `${quantidade} × ${formatarPreco(precoCentavos)}` : quantidade}
          {falta && ' · sem preço'}
        </span>
        {noCarrinho && precoCentavos !== null && (
          <span class="valor">{formatarPreco(calcularSubtotal(precoCentavos, quantidadeMil))}</span>
        )}
      </button>
      {aoDevolver && (
        <button type="button" aria-label={`Devolver ${item.nome} para Falta pegar`} onClick={aoDevolver}>
          Devolver
        </button>
      )}
    </div>
  );
}
