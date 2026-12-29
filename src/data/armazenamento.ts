import { precoValido } from '../domain/dinheiro.ts';
import { ITENS_MAX, listaVazia, normalizarNome, type Item, type Lista } from '../domain/lista.ts';
import { quantidadeValida } from '../domain/quantidade.ts';

export const CHAVE = 'lista-mercado';
/** Cópia do último conteúdo que não passou na validação. */
export const CHAVE_INVALIDA = 'lista-mercado:invalida';
const CHAVE_ABA = 'lista-mercado:aba';
const CHAVE_COMPRA = 'lista-mercado:compra';
const ID_MAX = 64;

export type Armazenamento = Pick<Storage, 'getItem' | 'setItem'>;

export type Aba = 'casa' | 'mercado';

export type Estado = {
  lista: Lista;
  /** O conteúdo salvo não pôde ser lido; diz se foi possível guardar uma cópia dele. */
  problema: 'invalida' | 'invalida-sem-copia' | null;
  /** false = o que está na tela pode se perder ao fechar. */
  salvo: boolean;
};

/** Confere campo a campo um dado de fora. Devolve uma lista só com os campos conhecidos, ou null. */
export function validarLista(desconhecido: unknown): Lista | null {
  if (!ehObjeto(desconhecido) || desconhecido.versao !== 1) return null;
  const { itens } = desconhecido;
  if (!Array.isArray(itens) || itens.length > ITENS_MAX) return null;

  const validos: Item[] = [];
  const ids = new Set<string>();
  for (const dado of itens as unknown[]) {
    const item = validarItem(dado);
    if (!item || ids.has(item.id)) return null;
    ids.add(item.id);
    validos.push(item);
  }
  return { versao: 1, itens: validos };
}

/**
 * Guarda a lista atual e a mantém salva. Sem armazenamento (null, bloqueado ou cheio), segue em memória.
 */
export function abrirArmazem(armazenamento: Armazenamento | null) {
  let estado: Estado = { lista: listaVazia(), problema: null, salvo: true };
  // Há um conteúdo inválido que não conseguimos copiar: gravar por cima o destruiria.
  let preservar = false;

  /**
   * Lista salva neste momento, que outra aba pode ter mudado. Conteúdo ilegível é copiado para outra
   * chave e avisado; se a cópia falhar, nada mais é gravado por cima dele. Lança se a leitura falhar.
   */
  function salva(origem: Armazenamento): Lista | null {
    const texto = origem.getItem(CHAVE);
    if (texto === null) return null;
    const lista = interpretar(texto);
    if (lista) return lista;
    if (!preservar) {
      preservar = !gravar(origem, CHAVE_INVALIDA, texto);
      estado = {
        ...estado,
        problema: preservar ? 'invalida-sem-copia' : 'invalida',
        salvo: estado.salvo && !preservar,
      };
    }
    return null;
  }

  if (!armazenamento) {
    estado.salvo = false;
  } else {
    try {
      const lista = salva(armazenamento);
      if (lista) estado.lista = lista;
    } catch {
      estado.salvo = false;
    }
  }

  return {
    estado: (): Estado => estado,

    mudar(operacao: (lista: Lista) => Lista): Estado {
      let gravada: Lista | null = null;
      try {
        if (armazenamento) gravada = salva(armazenamento);
      } catch {
        // Sem leitura, segue com a memória.
      }
      // Se a última gravação falhou, o salvo está velho e a memória é que vale.
      const base = (estado.salvo && gravada) || estado.lista;
      const lista = operacao(base);
      if (lista === base) {
        estado = { ...estado, lista };
      } else {
        const salvo = !preservar && armazenamento !== null && gravar(armazenamento, CHAVE, JSON.stringify(lista));
        estado = { ...estado, lista, salvo };
      }
      return estado;
    },

    /**
     * Trata o evento "storage": adota a lista que outra aba acabou de gravar, a não ser que esta tenha
     * mudanças que não conseguiu salvar.
     */
    receber(chave: string | null, texto: string | null): Estado {
      const lista = chave === CHAVE && texto !== null ? interpretar(texto) : null;
      if (lista && estado.salvo) estado = { ...estado, lista };
      return estado;
    },

    /** Adota a lista vinda do servidor (sincronização) e a guarda como cópia local. */
    adotar(lista: Lista): Estado {
      const salvo = !preservar && armazenamento !== null && gravar(armazenamento, CHAVE, JSON.stringify(lista));
      estado = { ...estado, lista, salvo };
      return estado;
    },

    dispensarProblema(): Estado {
      estado = { ...estado, problema: null };
      return estado;
    },
  };
}

export function lerAba(armazenamento: Armazenamento | null): Aba {
  try {
    return armazenamento?.getItem(CHAVE_ABA) === 'mercado' ? 'mercado' : 'casa';
  } catch {
    return 'casa';
  }
}

export function salvarAba(armazenamento: Armazenamento | null, aba: Aba): void {
  if (armazenamento) gravar(armazenamento, CHAVE_ABA, aba);
}

/**
 * Número da compra atual, comum a todas as abas. Serve para saber se houve uma nova compra entre uma
 * remoção e o desfazer dela, mesmo que o evento "storage" não tenha contado nada.
 */
export function lerCompra(armazenamento: Armazenamento | null): number {
  try {
    return Number(armazenamento?.getItem(CHAVE_COMPRA)) || 0;
  } catch {
    return 0;
  }
}

export function marcarNovaCompra(armazenamento: Armazenamento | null): void {
  if (armazenamento) gravar(armazenamento, CHAVE_COMPRA, String(lerCompra(armazenamento) + 1));
}

/** Coisas que só se faz uma vez por aparelho. */
export type Marca = 'persistencia' | 'persistencia-app' | 'instalacao';

export function lerMarca(armazenamento: Armazenamento | null, marca: Marca): boolean {
  try {
    return armazenamento?.getItem(`${CHAVE}:${marca}`) === 'sim';
  } catch {
    return false;
  }
}

export function gravarMarca(armazenamento: Armazenamento | null, marca: Marca): void {
  if (armazenamento) gravar(armazenamento, `${CHAVE}:${marca}`, 'sim');
}

function interpretar(texto: string): Lista | null {
  try {
    return validarLista(JSON.parse(texto));
  } catch {
    return null;
  }
}

function gravar(armazenamento: Armazenamento, chave: string, valor: string): boolean {
  try {
    armazenamento.setItem(chave, valor);
    return true;
  } catch {
    return false;
  }
}

function ehObjeto(dado: unknown): dado is Record<string, unknown> {
  return typeof dado === 'object' && dado !== null && !Array.isArray(dado);
}

function validarItem(dado: unknown): Item | null {
  if (!ehObjeto(dado)) return null;
  const { id, nome, unidade, quantidadeMil, precoCentavos, noCarrinho } = dado;
  if (typeof id !== 'string' || id === '' || id.length > ID_MAX) return null;
  if (typeof nome !== 'string') return null;
  const limpo = normalizarNome(nome);
  if (limpo === null) return null;
  if (unidade !== 'un' && unidade !== 'kg') return null;
  if (typeof quantidadeMil !== 'number' || !quantidadeValida(quantidadeMil, unidade)) return null;
  if (precoCentavos !== null && (typeof precoCentavos !== 'number' || !precoValido(precoCentavos))) return null;
  if (typeof noCarrinho !== 'boolean') return null;
  return { id, nome: limpo, unidade, quantidadeMil, precoCentavos, noCarrinho };
}
