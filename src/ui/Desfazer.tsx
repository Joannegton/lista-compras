import { useEffect } from 'preact/hooks';

const DURACAO_MS = 8000;

type Props = {
  /** Muda a cada ação nova, e o prazo recomeça. */
  marca: object;
  mensagem: string;
  erro?: string | undefined;
  aoDesfazer: () => void;
  aoExpirar: () => void;
};

/** Aviso temporário de uma remoção ou de uma nova compra. */
export function Desfazer({ marca, mensagem, erro, aoDesfazer, aoExpirar }: Props) {
  useEffect(() => {
    const prazo = setTimeout(aoExpirar, DURACAO_MS);
    return () => clearTimeout(prazo);
  }, [marca]);

  return (
    <div class="desfazer">
      <span>
        {mensagem}
        {erro && <span class="erro"> {erro}</span>}
      </span>
      <button type="button" id="desfazer" onClick={aoDesfazer}>
        Desfazer
      </button>
    </div>
  );
}
