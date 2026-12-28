/** Decisões do service worker, sem as APIs dele: é o que os testes unitários conferem. */

/** Só caches com este prefixo são do app, e só eles são apagados. */
export const PREFIXO = 'lista-mercado-';

/** Injetado pelo build. */
export type Precache = {
  /** Resumo do conteúdo dos arquivos, do service worker e do nginx.conf. */
  versao: string;
  /** "/" é o index.html. */
  arquivos: string[];
  /** SHA-256 de cada arquivo que não é HTML, no formato do "integrity". */
  integridade: Record<string, string>;
  /** Tags de script e de stylesheet do index.html desta versão. */
  tags: string[];
};

export type Rota = { tipo: 'pagina' } | { tipo: 'arquivo'; caminho: string };

export const nomeDoCache = (versao: string): string => `${PREFIXO}${versao}`;

export const cachesAntigos = (nomes: string[], atual: string): string[] =>
  nomes.filter((nome) => nome.startsWith(PREFIXO) && nome !== atual);

/** O que sai do cache. null = o pedido segue para a rede como se não houvesse service worker. */
export function rotaDoCache(
  pedido: { method: string; url: string; mode: string },
  origem: string,
  arquivos: readonly string[],
): Rota | null {
  if (pedido.method !== 'GET') return null;
  const { origin, pathname, search } = new URL(pedido.url);
  if (origin !== origem) return null;
  // A consulta e o fragmento não importam para a página: a chave do cache é sempre "/".
  if (pedido.mode === 'navigate') return pathname === '/' ? { tipo: 'pagina' } : null;
  if (pathname === '/' || search !== '' || !arquivos.includes(pathname)) return null;
  return { tipo: 'arquivo', caminho: pathname };
}

/** Redirecionamento (uma tela de login, por exemplo) e erro nunca entram no cache. */
export const respostaServe = ({ status, redirected }: { status: number; redirected: boolean }): boolean =>
  status === 200 && !redirected;

/**
 * A página é a desta versão? O HTML não tem hash porque o Cloudflare pode acrescentar algo inofensivo a
 * ele; exigir as tags intactas recusa página de manutenção, tag reescrita e HTML de outra versão.
 */
export const paginaIntacta = (html: string, tags: readonly string[]): boolean => tags.every((tag) => html.includes(tag));

/** Sem isto a página não funciona; ícone e manifesto podem faltar. */
export const essencial = (caminho: string): boolean => caminho === '/' || caminho.startsWith('/assets/');
