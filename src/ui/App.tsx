import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { lerCodigo, temCodigo, type Leitura } from '../data/compartilhar.ts';
import { lerAba, lerCompra, marcarNovaCompra, salvarAba, type Aba } from '../data/armazenamento.ts';
import {
  comIdsNovos,
  juntarListas,
  novaCompra,
  removerItem,
  restaurarItens,
  resumirLista,
  type Item,
  type Lista,
  type Remocao,
} from '../domain/lista.ts';
import type { Acoes } from './acoes.ts';
import { useAtualizacao } from './atualizacao.ts';
import { AvisoVersao } from './AvisoVersao.tsx';
import { Desfazer } from './Desfazer.tsx';
import { DicaInstalar } from './DicaInstalar.tsx';
import { EmCasa } from './EmCasa.tsx';
import { novoId } from './id.ts';
import { useInstalacao } from './instalacao.ts';
import { ERROS_CODIGO } from './mensagens.ts';
import { NoMercado } from './NoMercado.tsx';
import { NovaCompra } from './NovaCompra.tsx';
import { pedirPersistencia } from './persistencia.ts';
import { Previa } from './Previa.tsx';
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
  /** A lista inteira mudou (nova compra ou lista recebida): desfazer volta para `antes`. */
  | { tipo: 'troca'; antes: Lista; depois: Lista; mensagem: string; desfeito: string };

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
  /** Lista que chegou e espera a decisão na prévia. */
  const [recebida, setRecebida] = useState<{ lista: Lista; aviso?: string } | null>(null);
  const [erroDoLink, setErroDoLink] = useState<string | null>(null);

  const atualizar = useAtualizacao();
  /** Quantos formulários estão abertos. */
  const [editores, setEditores] = useState(0);
  const instalacao = useInstalacao();
  const temItens = lista.itens.length > 0;

  useEffect(() => {
    if (temItens) pedirPersistencia();
  }, [temItens]);

  function mostrar(leitura: Leitura) {
    const falhou = 'erro' in leitura;
    setRecebida(falhou ? null : { lista: leitura.lista });
    setErroDoLink(falhou ? ERROS_CODIGO[leitura.erro] : null);
    setFoco({ id: falhou ? 'erro-link' : 'previa' });
  }

  // Lista que veio no endereço. Sai da barra antes de ser lida, para não ser reaberta ao recarregar
  // nem copiada dali. O histórico do navegador ainda pode guardar o endereço com o qual a página abriu.
  useLayoutEffect(() => {
    function lerEndereco() {
      const fragmento = location.hash;
      if (!temCodigo(fragmento)) return;
      history.replaceState(history.state, '', `${location.pathname}${location.search}`);
      mostrar(lerCodigo(fragmento));
    }
    lerEndereco();
    window.addEventListener('hashchange', lerEndereco);
    return () => window.removeEventListener('hashchange', lerEndereco);
  }, []);

  useLayoutEffect(() => {
    if (foco) document.getElementById(foco.id)?.focus();
  }, [foco]);

  // Qualquer mudança posterior encerra o desfazer da nova compra, para ele não apagá-la.
  useEffect(() => {
    if (pendente?.tipo === 'troca' && !mesmaLista(lista, pendente.depois)) setPendente(null);
  }, [lista, pendente]);

  const acoes: Acoes = {
    mudar,
    focar: (id) => setFoco({ id }),
    anunciar: setAnuncio,
    editando() {
      setEditores((n) => n + 1);
      return () => setEditores((n) => n - 1);
    },
    receber: (lista) => mostrar({ lista }),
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
      const anuncio = modo === 'manter' ? 'Nova compra: nomes mantidos.' : 'Nova compra: lista vazia.';
      trocar({ antes, depois, mensagem: 'Nova compra iniciada.', desfeito: 'Compra anterior de volta.' }, anuncio);
    },
  };

  function trocar(troca: Omit<Extract<Pendente, { tipo: 'troca' }>, 'tipo'>, anuncio = troca.mensagem) {
    setPendente({ tipo: 'troca', ...troca });
    setAnuncio(anuncio);
    setFoco({ id: 'desfazer' });
  }

  function fecharPrevia() {
    setRecebida(null);
    setFoco({ id: 'titulo' });
  }

  function substituir(chegou: Lista) {
    let antes = lista;
    // Como na nova compra: um item removido em outra aba não volta com o preço da lista anterior.
    marcarNovaCompra(obterArmazenamento());
    const depois = mudar((atual) => {
      antes = atual;
      return comIdsNovos(chegou, novoId);
    });
    setRecebida(null);
    const mensagem = antes.itens.length === 0 ? 'Lista recebida.' : 'Lista substituída.';
    trocar({ antes, depois, mensagem, desfeito: 'Lista anterior de volta.' });
  }

  function juntar(chegou: Lista) {
    let antes = lista;
    let cabe = true;
    const depois = mudar((atual) => {
      antes = atual;
      const junta = juntarListas(atual, chegou, novoId);
      cabe = junta !== null;
      return junta ?? atual;
    });
    if (depois === antes) {
      const nada =
        chegou.itens.length === 1
          ? 'o item recebido já está na sua lista.'
          : `os ${chegou.itens.length} itens recebidos já estão na sua lista.`;
      const aviso = cabe
        ? `Nada a juntar: ${nada}`
        : 'Juntar passaria de 300 itens. Remova alguns dos seus ou use Substituir.';
      return setRecebida({ lista: chegou, aviso });
    }
    setRecebida(null);
    const novos = depois.itens.length - antes.itens.length;
    const ignorados = chegou.itens.length - novos;
    const mensagem = [
      novos === 1 ? '1 item acrescentado.' : `${novos} itens acrescentados.`,
      ignorados === 1 && '1 já estava na lista e foi ignorado.',
      ignorados > 1 && `${ignorados} já estavam na lista e foram ignorados.`,
    ]
      .filter(Boolean)
      .join(' ');
    trocar({ antes, depois, mensagem, desfeito: 'Lista anterior de volta.' });
  }

  function abrir(nova: Aba) {
    setAba(nova);
    salvarAba(obterArmazenamento(), nova);
  }

  function desfazer() {
    if (!pendente) return;

    if (pendente.tipo === 'troca') {
      const { antes, depois, desfeito } = pendente;
      const resultado = mudar((atual) => (mesmaLista(atual, depois) ? antes : atual));
      setPendente(null);
      setAnuncio(mesmaLista(resultado, antes) ? desfeito : 'A lista mudou; nada foi desfeito.');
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
        {erroDoLink && (
          <div class="aviso" id="erro-link" tabIndex={-1} role="alert">
            <p>{erroDoLink}</p>
            <button
              type="button"
              onClick={() => {
                setErroDoLink(null);
                setFoco({ id: 'titulo' });
              }}
            >
              Entendi
            </button>
          </div>
        )}
        {recebida && (
          <Previa
            recebida={recebida.lista}
            vazia={lista.itens.length === 0}
            aviso={recebida.aviso}
            aoJuntar={() => juntar(recebida.lista)}
            aoSubstituir={() => substituir(recebida.lista)}
            aoCancelar={fecharPrevia}
          />
        )}
        <Tela itens={lista.itens} acoes={acoes} />
        {lista.itens.length > 0 && <NovaCompra acoes={acoes} />}
        {aba === 'casa' && instalacao && (
          <DicaInstalar
            instalacao={instalacao}
            aoDispensar={() => {
              instalacao.dispensar();
              setFoco({ id: 'titulo' });
            }}
          />
        )}
      </main>
      <div class="rodape">
        {/* No rodapé para não empurrar a lista; some quando "Atualizar" descartaria algo em andamento ou não salvo. */}
        {/* Sempre montado: leitores de tela só anunciam o que surge dentro de uma região que já existia. */}
        <div role="status">
          {atualizar && salvo && !recebida && !pendente && editores === 0 && <AvisoVersao atualizar={atualizar} />}
        </div>
        {pendente && (
          <Desfazer
            marca={pendente}
            mensagem={pendente.tipo === 'troca' ? pendente.mensagem : contar(pendente.removidos)}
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
