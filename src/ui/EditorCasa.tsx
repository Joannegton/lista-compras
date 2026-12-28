import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { editarItem, normalizarNome, type Item } from '../domain/lista.ts';
import { lerQuantidade, quantidadeParaCampo } from '../domain/quantidade.ts';
import type { Acoes } from './acoes.ts';
import { Campo } from './Campo.tsx';
import { CampoUnidade } from './CampoUnidade.tsx';
import { erroDeNome, erroDeQuantidade } from './mensagens.ts';

type Props = { item: Item; acoes: Acoes; aoFechar: () => void };

export function EditorCasa({ item, acoes, aoFechar }: Props) {
  const [nome, setNome] = useState(item.nome);
  const [unidade, setUnidade] = useState(item.unidade);
  const [quantidade, setQuantidade] = useState(quantidadeParaCampo(item.quantidadeMil));
  const [erros, setErros] = useState<{ nome?: string | undefined; quantidade?: string | undefined }>({});
  const campoNome = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => campoNome.current?.focus(), []);
  useLayoutEffect(() => acoes.editando(), []);

  function fechar() {
    aoFechar();
    acoes.focar(`item-${item.id}`);
  }

  function remover() {
    aoFechar();
    acoes.remover(item.id);
  }

  function salvar(evento: Event) {
    evento.preventDefault();
    const quantidadeMil = lerQuantidade(quantidade, unidade);
    const novos = {
      nome: normalizarNome(nome) === null ? erroDeNome(nome) : undefined,
      quantidade: quantidadeMil === null ? erroDeQuantidade(unidade) : undefined,
    };
    setErros(novos);
    if (novos.nome || quantidadeMil === null) return acoes.focar(novos.nome ? 'editar-nome' : 'editar-quantidade');
    acoes.mudar((lista) => editarItem(lista, item.id, { nome, unidade, quantidadeMil }));
    fechar();
  }

  return (
    <form class="editor" aria-label={`Editar ${item.nome}`} onSubmit={salvar} onKeyDown={(e) => e.key === 'Escape' && fechar()} noValidate>
      <Campo
        id="editar-nome"
        rotulo="Nome"
        valor={nome}
        erro={erros.nome}
        campoRef={campoNome}
        aoDigitar={(valor) => {
          setNome(valor);
          setErros({ ...erros, nome: undefined });
        }}
      />
      <CampoUnidade
        valor={unidade}
        aoMudar={(valor) => {
          setUnidade(valor);
          setErros({ ...erros, quantidade: undefined });
        }}
      />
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
      <div class="botoes">
        <button type="submit" class="principal">
          Salvar
        </button>
        <button type="button" onClick={fechar}>
          Cancelar
        </button>
        <button type="button" class="perigo" onClick={remover}>
          Remover
        </button>
      </div>
    </form>
  );
}
