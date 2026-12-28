import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { codificarLista } from '../data/compartilhar.ts';
import type { Item } from '../domain/lista.ts';
import type { Acoes } from './acoes.ts';

/**
 * O que foi copiado, ou o texto a mostrar para a pessoa copiar à mão. `codigo` é o da lista naquele
 * momento: quando ela muda, o aviso deixa de valer.
 */
type Retorno = { codigo: string } & ({ copiado: string } | { rotulo: string; texto: string });

export function Enviar({ itens, acoes }: { itens: Item[]; acoes: Acoes }) {
  const [aberto, setAberto] = useState(false);
  const [guardado, setRetorno] = useState<Retorno | null>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const codigo = aberto ? codificarLista({ versao: 1, itens }) : null;
  const retorno = guardado?.codigo === codigo ? guardado : null;
  const manual = retorno && 'texto' in retorno ? retorno : null;

  // Cada pedido de cópia cria um objeto novo: o texto é selecionado de novo mesmo sendo o mesmo.
  useLayoutEffect(() => {
    campo.current?.focus();
    campo.current?.select();
  }, [manual]);

  if (!aberto) {
    return (
      <button
        type="button"
        id="enviar"
        onClick={() => {
          setAberto(true);
          setRetorno(null);
          acoes.focar('painel-enviar');
        }}
      >
        Enviar para o celular
      </button>
    );
  }

  const link = codigo && `${location.origin}${location.pathname}#l=${codigo}`;

  function fechar() {
    setAberto(false);
    acoes.focar('enviar');
  }

  async function copiar(rotulo: 'Link' | 'Código', texto: string) {
    if (!codigo) return;
    setRetorno(null);
    try {
      // Fora de HTTPS navigator.clipboard não existe, e o acesso também cai no catch.
      await navigator.clipboard.writeText(texto);
      setRetorno({ codigo, copiado: `${rotulo} copiado.` });
    } catch {
      setRetorno({ codigo, rotulo, texto });
    }
  }

  async function compartilhar(url: string) {
    if (!codigo) return;
    setRetorno(null);
    try {
      await navigator.share({ title: 'Lista de Mercado', url });
    } catch (erro) {
      // Fechar a folha de compartilhamento não é falha.
      if (!(erro instanceof Error && erro.name === 'AbortError')) setRetorno({ codigo, rotulo: 'Link', texto: url });
    }
  }

  return (
    <section
      class="editor painel"
      id="painel-enviar"
      tabIndex={-1}
      aria-labelledby="titulo-enviar"
      onKeyDown={(e) => e.key === 'Escape' && fechar()}
    >
      <h2 id="titulo-enviar">Enviar para o celular</h2>
      {codigo && link ? (
        <>
          <p>Quem tiver o link vê a lista. É uma cópia: não sincroniza.</p>
          <div class="botoes">
            {typeof navigator.share === 'function' && (
              <button type="button" class="principal" onClick={() => void compartilhar(link)}>
                Compartilhar
              </button>
            )}
            <button type="button" onClick={() => void copiar('Link', link)}>
              Copiar link
            </button>
            <button type="button" onClick={() => void copiar('Código', codigo)}>
              Copiar código
            </button>
          </div>
        </>
      ) : (
        <p class="erro">A lista é grande demais para enviar. Encurte os nomes ou remova itens.</p>
      )}
      <p class="confirmacao" role="status">
        {retorno && ('copiado' in retorno ? retorno.copiado : 'Não deu para copiar sozinho. Copie o texto abaixo.')}
      </p>
      {manual && (
        <div class="campo">
          <label for="texto-envio">{manual.rotulo}</label>
          <textarea
            id="texto-envio"
            ref={campo}
            readOnly
            rows={4}
            value={manual.texto}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}
      <button type="button" onClick={fechar}>
        Fechar
      </button>
    </section>
  );
}
