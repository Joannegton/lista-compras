import type { InputHTMLAttributes, Ref } from 'preact';

type Props = {
  id: string;
  rotulo: string;
  valor: string;
  erro?: string | undefined;
  aoDigitar: (valor: string) => void;
  campoRef?: Ref<HTMLInputElement>;
} & Pick<InputHTMLAttributes, 'inputMode' | 'enterKeyHint' | 'onFocus'>;

/** Campo de texto com rótulo e mensagem de erro ligada a ele. */
export function Campo({ id, rotulo, valor, erro, aoDigitar, campoRef, ...resto }: Props) {
  return (
    <div class="campo">
      <label for={id}>{rotulo}</label>
      <input
        {...resto}
        id={id}
        ref={campoRef}
        type="text"
        autocomplete="off"
        value={valor}
        aria-invalid={erro ? 'true' : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        onInput={(evento) => aoDigitar(evento.currentTarget.value)}
      />
      {erro && (
        <p class="erro" id={`${id}-erro`} role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}
