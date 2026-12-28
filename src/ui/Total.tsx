import { formatarPreco } from '../domain/dinheiro.ts';
import type { Resumo } from '../domain/lista.ts';

export function Total({ resumo: { totalCentavos, faltando, semPreco } }: { resumo: Resumo }) {
  return (
    <section class="total" aria-label="Total da compra">
      <p>
        <span>Total</span> <strong>{formatarPreco(totalCentavos)}</strong>
      </p>
      <p class="contagem">
        <span>{faltando === 1 ? 'falta 1' : `faltam ${faltando}`}</span>
        {semPreco > 0 && <span class="alerta">{semPreco} sem preço</span>}
      </p>
    </section>
  );
}
