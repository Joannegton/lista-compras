import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { calcularSubtotal, formatarPreco, lerPreco, precoParaCampo } from '../domain/dinheiro.ts';
import { editarItem, porNoCarrinho, tirarDoCarrinho, type Item } from '../domain/lista.ts';
import { lerQuantidade, quantidadeParaCampo, type Unidade } from '../domain/quantidade.ts';
import type { Acoes } from './acoes.ts';
import { Campo } from './Campo.tsx';
import { CampoUnidade } from './CampoUnidade.tsx';
import { ERRO_PRECO, erroDeQuantidade } from './mensagens.ts';

type Props = {
  item: Item;
  acoes: Acoes;
  /** Fecha o editor e põe o foco no item indicado. */
  aoFechar: (focarId: string) => void;
  /** Próximo item a pegar, para o foco seguir a compra. */
  proximoId: string | undefined;
};

export function EditorMercado({ item, acoes, aoFechar, proximoId }: Props) {
  const precoInicial = item.precoCentavos === null ? '' : precoParaCampo(item.precoCentavos);
  const [unidade, setUnidade] = useState(item.unidade);
  const [quantidade, setQuantidade] = useState(quantidadeParaCampo(item.quantidadeMil));
  const [preco, setPreco] = useState(precoInicial);
  const [erros, setErros] = useState<{ quantidade?: string | undefined; preco?: string | undefined }>({});
  const campoPreco = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => campoPreco.current?.focus(), []);
  useLayoutEffect(() => acoes.editando(), []);

  const quantidadeMil = lerQuantidade(quantidade, unidade);
  const semPreco = preco.trim() === '';
  const precoCentavos = semPreco ? null : lerPreco(preco);
  const subtotal =
    quantidadeMil !== null && precoCentavos !== null
      ? formatarPreco(calcularSubtotal(precoCentavos, quantidadeMil))
      : '—';

  function trocarUnidade(nova: Unidade) {
    setUnidade(nova);
    setErros({});
    // O preço que veio do item era por outra unidade; o que foi digitado agora fica.
    if (nova !== item.unidade && preco === precoInicial) setPreco('');
    if (nova === item.unidade && preco === '') setPreco(precoInicial);
  }

  function confirmar(evento: Event) {
    evento.preventDefault();
    const precoInvalido = !semPreco && precoCentavos === null;
    setErros({
      quantidade: quantidadeMil === null ? erroDeQuantidade(unidade) : undefined,
      preco: precoInvalido ? ERRO_PRECO : undefined,
    });
    if (quantidadeMil === null) return acoes.focar('editar-quantidade');
    if (precoInvalido) return acoes.focar('editar-preco');

    acoes.mudar((lista) =>
      porNoCarrinho(editarItem(lista, item.id, { unidade, quantidadeMil, precoCentavos }), item.id),
    );
    acoes.anunciar(
      precoCentavos === null ? `${item.nome} no carrinho, sem preço.` : `${item.nome} no carrinho: ${subtotal}.`,
    );
    aoFechar(item.noCarrinho ? item.id : (proximoId ?? item.id));
  }

  function devolver() {
    acoes.mudar((lista) => tirarDoCarrinho(lista, item.id));
    acoes.anunciar(`${item.nome} voltou para Falta pegar.`);
    aoFechar(item.id);
  }

  function remover() {
    // Fecha antes: se a remoção for desfeita, o item volta fechado. O foco vai para "Desfazer".
    aoFechar(item.id);
    acoes.remover(item.id);
  }

  return (
    <form
      class="editor"
      aria-label={`Editar ${item.nome}`}
      onSubmit={confirmar}
      onKeyDown={(e) => e.key === 'Escape' && aoFechar(item.id)}
      noValidate
    >
      <h3>{item.nome}</h3>
      <CampoUnidade valor={unidade} aoMudar={trocarUnidade} />
      <div class="lado-a-lado">
        <Campo
          id="editar-quantidade"
          rotulo="Quantidade"
          valor={quantidade}
          erro={erros.quantidade}
          inputMode="decimal"
          enterKeyHint="done"
          onFocus={(e) => e.currentTarget.select()}
          aoDigitar={(valor) => {
            setQuantidade(valor);
            setErros({ ...erros, quantidade: undefined });
          }}
        />
        <Campo
          id="editar-preco"
          rotulo={unidade === 'un' ? 'Preço de 1 un' : 'Preço por kg'}
          valor={preco}
          erro={erros.preco}
          campoRef={campoPreco}
          inputMode="decimal"
          enterKeyHint="done"
          onFocus={(e) => e.currentTarget.select()}
          aoDigitar={(valor) => {
            setPreco(valor);
            setErros({ ...erros, preco: undefined });
          }}
        />
      </div>
      <p class="subtotal">
        Subtotal: <output>{subtotal}</output>
      </p>
      <div class="botoes">
        <button type="submit" class="principal">
          {item.noCarrinho ? 'Salvar' : 'Pôr no carrinho'}
        </button>
        <button type="button" onClick={() => aoFechar(item.id)}>
          Cancelar
        </button>
        {item.noCarrinho && (
          <button type="button" onClick={devolver}>
            Devolver para Falta pegar
          </button>
        )}
        <button type="button" class="perigo" onClick={remover}>
          Remover
        </button>
      </div>
    </form>
  );
}
