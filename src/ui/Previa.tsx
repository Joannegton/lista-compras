import { formatarPreco } from '../domain/dinheiro.ts';
import { resumirLista, type Lista } from '../domain/lista.ts';
import { formatarQuantidade } from '../domain/quantidade.ts';

type Props = {
  recebida: Lista;
  /** A lista deste aparelho está vazia: não há o que juntar. */
  vazia: boolean;
  /** Por que "Juntar" não fez nada. */
  aviso?: string | undefined;
  aoJuntar: () => void;
  aoSubstituir: () => void;
  aoCancelar: () => void;
};

/** O que chegou por link ou código. Nada é gravado antes de um dos botões. */
export function Previa({ recebida, vazia, aviso, aoJuntar, aoSubstituir, aoCancelar }: Props) {
  const quantos = recebida.itens.length;
  const noCarrinho = recebida.itens.filter((item) => item.noCarrinho).length;
  const { totalCentavos } = resumirLista(recebida);
  const resumo = [
    quantos === 1 ? '1 item' : `${quantos} itens`,
    noCarrinho > 0 && `${noCarrinho} já no carrinho`,
    totalCentavos > 0 && formatarPreco(totalCentavos),
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <section
      class="editor previa"
      id="previa"
      tabIndex={-1}
      aria-labelledby="titulo-previa"
      onKeyDown={(e) => e.key === 'Escape' && aoCancelar()}
    >
      <h2 id="titulo-previa">Lista recebida</h2>
      <p>{resumo}</p>
      <ul class="nomes" tabIndex={0} aria-label="Itens recebidos">
        {recebida.itens.map((item) => (
          <li key={item.id}>
            <span class="nome">{item.nome}</span>
            <span class="detalhe">
              {formatarQuantidade(item.quantidadeMil, item.unidade)}
              {item.precoCentavos !== null && ` × ${formatarPreco(item.precoCentavos)}`}
              {item.noCarrinho && ' · no carrinho'}
            </span>
          </li>
        ))}
      </ul>
      {!vazia && <p>Juntar: só nomes e quantidades. Substituir: também preços e carrinho.</p>}
      {aviso && (
        <p class="erro" role="alert">
          {aviso}
        </p>
      )}
      <div class="botoes">
        {vazia ? (
          <button type="button" class="principal" onClick={aoSubstituir}>
            Usar esta lista
          </button>
        ) : (
          <>
            <button type="button" class="principal" onClick={aoJuntar}>
              Juntar
            </button>
            <button type="button" class="perigo" onClick={aoSubstituir}>
              Substituir
            </button>
          </>
        )}
        <button type="button" onClick={aoCancelar}>
          Cancelar
        </button>
      </div>
    </section>
  );
}
