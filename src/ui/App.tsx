import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { lerAba, lerCompra, marcarNovaCompra, salvarAba, type Aba } from '../data/armazenamento.ts';
import {
  novaCompra,
  removerItem,
  restaurarItens,
  resumirLista,
  type Item,
  type Lista,
  type Remocao,
} from '../domain/lista.ts';
import type { Acoes } from './acoes.ts';
import { Desfazer } from './Desfazer.tsx';
import { EmCasa } from './EmCasa.tsx';
import { NoMercado } from './NoMercado.tsx';
import { NovaCompra } from './NovaCompra.tsx';
import { Total } from './Total.tsx';
import { obterArmazenamento, useArmazem } from './useArmazem.ts';

const ABAS: [Aba, string][] = [
  ['casa', 'Em casa'],
  ['mercado', 'No mercado'],
];

/** O que o aviso de "Desfazer" está segurando. */
type Pendente =
  /** Remoções na ordem em que foram feitas; `compra` é o número da compra em que aconteceram. */
  | { tipo: 'remocao'; removidos: Remocao[]; compra: number; cheia?: boolean }
  | { tipo: 'nova'; antes: Lista; depois: Lista };

const mesmaLista = (a: Lista, b: Lista) => JSON.stringify(a) === JSON.stringify(b);

const contar = (removidos: { item: Item }[]) =>
  removidos.length === 1 ? `${removidos[0]!.item.nome} removido.` : `${removidos.length} itens removidos.`;

export function App() {
  const { estado, mudar, dispensarProblema } = useArmazem();
  const { lista, problema, salvo } = estado;
  const [aba, setAba] = useState(() => lerAba(obterArmazenamento()));
  const [pendente, setPendente] = useState<Pendente | null>(null);
  const [foco, setFoco] = useState<{ id: string } | null>(null);
  const [anuncio, setAnuncio] = useState('');

  useLayoutEffect(() => {
    if (foco) document.getElementById(foco.id)?.focus();
  }, [foco]);

  // Qualquer mudança posterior encerra o desfazer da nova compra, para ele não apagá-la.
  useEffect(() => {
    if (pendente?.tipo === 'nova' && !mesmaLista(lista, pendente.depois)) setPendente(null);
  }, [lista, pendente]);

  const acoes: Acoes = {
    mudar,
    focar: (id) => setFoco({ id }),
    anunciar: setAnuncio,
    remover(id) {
      const posicao = lista.itens.findIndex((item) => item.id === id);
      const item = lista.itens[posicao];
      if (!item) return;
      mudar((atual) => removerItem(atual, id));
      const anteriores = pendente?.tipo === 'remocao' ? pendente.removidos : [];
      const removidos = [...anteriores, { item, posicao }];
      const compra = pendente?.tipo === 'remocao' ? pendente.compra : lerCompra(obterArmazenamento());
      setPendente({ tipo: 'remocao', removidos, compra });
      setAnuncio(contar(removidos));
      setFoco({ id: 'desfazer' });
    },
    novaCompra(modo) {
      let antes = lista;
      // Antes de gravar a lista, para quem a ler já ver a compra nova.
      marcarNovaCompra(obterArmazenamento());
      const depois = mudar((atual) => {
        antes = atual;
        return novaCompra(atual, modo);
      });
      setPendente({ tipo: 'nova', antes, depois });
      setAnuncio(modo === 'manter' ? 'Nova compra: nomes mantidos.' : 'Nova compra: lista vazia.');
      setFoco({ id: 'desfazer' });
    },
  };

  function abrir(nova: Aba) {
    setAba(nova);
    salvarAba(obterArmazenamento(), nova);
  }

  function desfazer() {
    if (!pendente) return;

    if (pendente.tipo === 'nova') {
      const { antes, depois } = pendente;
      const resultado = mudar((atual) => (mesmaLista(atual, depois) ? antes : atual));
      setPendente(null);
      setAnuncio(mesmaLista(resultado, antes) ? 'Compra anterior de volta.' : 'A lista mudou; nada foi desfeito.');
      setFoco({ id: 'titulo' });
      return;
    }

    // Se outra aba começou uma compra nova, o item volta sem o preço e o carrinho da anterior.
    const outraCompra = lerCompra(obterArmazenamento()) !== pendente.compra;
    const removidos = outraCompra
      ? pendente.removidos.map(({ item, posicao }) => ({
          item: { ...item, precoCentavos: null, noCarrinho: false } satisfies Item,
          posicao,
        }))
      : pendente.removidos;

    let restantes: Remocao[] = [];
    mudar((atual) => {
      const resultado = restaurarItens(atual, removidos);
      restantes = resultado.restantes;
      return resultado.lista;
    });

    if (restantes.length > 0) {
      setPendente({ ...pendente, removidos: restantes, compra: lerCompra(obterArmazenamento()), cheia: true });
      setAnuncio('A lista está cheia. Não foi possível desfazer tudo.');
      setFoco({ id: 'desfazer' });
      return;
    }
    const [primeiro] = removidos;
    setPendente(null);
    setAnuncio(removidos.length === 1 ? `${primeiro!.item.nome} de volta à lista.` : 'Itens de volta à lista.');
    setFoco({ id: `item-${primeiro!.item.id}` });
  }

  function expirar() {
    // Sem isto o foco se perde junto com o botão.
    if (document.activeElement?.id === 'desfazer') setFoco({ id: 'titulo' });
    setPendente(null);
  }

  const Tela = aba === 'casa' ? EmCasa : NoMercado;

  return (
    <div class="app">
      <header>
        <h1 id="titulo" tabIndex={-1}>
          Lista de Mercado
        </h1>
        <nav aria-label="Seções">
          {ABAS.map(([valor, rotulo]) => (
            <button key={valor} type="button" aria-current={aba === valor ? 'page' : undefined} onClick={() => abrir(valor)}>
              {rotulo}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <div role="status">
          {!salvo && (
            <p class="aviso">
              Não foi possível salvar neste aparelho. Se fechar a página, as últimas mudanças serão perdidas.
            </p>
          )}
          {problema && (
            <div class="aviso">
              <p>
                {problema === 'invalida'
                  ? 'A lista salva estava danificada e não pôde ser aberta. Uma cópia foi guardada neste aparelho.'
                  : 'A lista salva está danificada e não pôde ser aberta nem copiada. Ela foi mantida como está.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  dispensarProblema();
                  setFoco({ id: 'titulo' });
                }}
              >
                Entendi
              </button>
            </div>
          )}
        </div>
        <Tela itens={lista.itens} acoes={acoes} />
        {lista.itens.length > 0 && <NovaCompra acoes={acoes} />}
      </main>
      <div class="rodape">
        {pendente && (
          <Desfazer
            marca={pendente}
            mensagem={pendente.tipo === 'nova' ? 'Nova compra iniciada.' : contar(pendente.removidos)}
            erro={
              pendente.tipo === 'remocao' && pendente.cheia
                ? 'A lista está cheia (300 itens). Remova algum para desfazer o resto.'
                : undefined
            }
            aoDesfazer={desfazer}
            aoExpirar={expirar}
          />
        )}
        {aba === 'mercado' && <Total resumo={resumirLista(lista)} />}
      </div>
      <div class="so-leitor" aria-live="polite">
        {anuncio}
      </div>
    </div>
  );
}
