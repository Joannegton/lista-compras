import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { lerCodigo } from '../data/compartilhar.ts';
import type { Acoes } from './acoes.ts';
import { ERROS_CODIGO } from './mensagens.ts';

export function Receber({ acoes }: { acoes: Acoes }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string>();
  const campo = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => campo.current?.focus(), [aberto]);
  useLayoutEffect(() => (aberto ? acoes.editando() : undefined), [aberto]);

  function abrir(sim: boolean) {
    setAberto(sim);
    setTexto('');
    setErro(undefined);
  }

  function fechar() {
    abrir(false);
    acoes.focar('receber');
  }

  function enviar(evento: Event) {
    evento.preventDefault();
    const leitura = lerCodigo(texto);
    if ('erro' in leitura) {
      setErro(ERROS_CODIGO[leitura.erro]);
      return acoes.focar('texto-recebido');
    }
    abrir(false);
    acoes.receber(leitura.lista);
  }

  if (!aberto) {
    return (
      <button type="button" id="receber" onClick={() => abrir(true)}>
        Receber lista
      </button>
    );
  }

  return (
    <form
      class="editor painel"
      aria-label="Receber lista"
      onSubmit={enviar}
      onKeyDown={(e) => e.key === 'Escape' && fechar()}
      noValidate
    >
      <div class="campo">
        <label for="texto-recebido">Cole o link ou o código</label>
        {/* textarea: um input apagaria as quebras de linha e grudaria a mensagem no código. */}
        <textarea
          id="texto-recebido"
          ref={campo}
          rows={4}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          value={texto}
          aria-invalid={erro ? 'true' : undefined}
          aria-describedby={erro ? 'texto-recebido-erro' : undefined}
          onInput={(e) => {
            setTexto(e.currentTarget.value);
            setErro(undefined);
          }}
        />
        {erro && (
          <p class="erro" id="texto-recebido-erro" role="alert">
            {erro}
          </p>
        )}
      </div>
      <div class="botoes">
        <button type="submit" class="principal">
          Ver lista
        </button>
        <button type="button" onClick={fechar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
