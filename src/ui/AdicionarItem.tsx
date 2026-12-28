import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ITENS_MAX, adicionarItem, normalizarNome, type Item } from '../domain/lista.ts';
import type { Acoes } from './acoes.ts';
import { Campo } from './Campo.tsx';
import { novoId } from './id.ts';
import { erroDeNome } from './mensagens.ts';

type Props = { rotulo: string; itens: Item[]; acoes: Acoes; aoAdicionar?: (id: string) => void };

export function AdicionarItem({ rotulo, itens, acoes, aoAdicionar }: Props) {
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string>();
  const [repetido, setRepetido] = useState<string>();
  const campo = useRef<HTMLInputElement>(null);
  const adicionadoEm = useRef(-Infinity);
  const digitando = texto.trim() !== '';
  useLayoutEffect(() => (digitando ? acoes.editando() : undefined), [digitando]);

  function enviar(evento: Event) {
    evento.preventDefault();
    campo.current?.focus();
    // Segundo toque em "Adicionar": o campo já foi esvaziado pelo primeiro, não é erro.
    if (texto.trim() === '' && performance.now() - adicionadoEm.current < 800) return;
    const nome = normalizarNome(texto);
    if (nome === null) return setErro(erroDeNome(texto));

    const id = novoId();
    const igual = (outro: Item) => outro.nome.toLocaleLowerCase('pt-BR') === nome.toLocaleLowerCase('pt-BR');
    const jaExiste = itens.some(igual);
    const lista = acoes.mudar((atual) => adicionarItem(atual, { id, nome }));
    if (!lista.itens.some((item) => item.id === id)) return setErro(`A lista já tem ${ITENS_MAX} itens.`);

    adicionadoEm.current = performance.now();
    setTexto('');
    setErro(undefined);
    setRepetido(jaExiste ? `“${nome}” já estava na lista. Adicionado de novo.` : undefined);
    acoes.anunciar(`${nome} adicionado.`);
    aoAdicionar?.(id);
  }

  return (
    <form class="adicionar" onSubmit={enviar} noValidate>
      <Campo
        id="novo-item"
        rotulo={rotulo}
        valor={texto}
        erro={erro}
        campoRef={campo}
        enterKeyHint="enter"
        aoDigitar={(valor) => {
          setTexto(valor);
          setErro(undefined);
        }}
      />
      <button type="submit" class="principal">
        Adicionar
      </button>
      <p class="dica" role="status">
        {repetido}
      </p>
    </form>
  );
}
