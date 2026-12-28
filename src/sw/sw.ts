/**
 * Service worker: guarda os arquivos do próprio build, e nada mais, para o app abrir sem internet.
 * A lista não passa por aqui: fica no localStorage, e o "#" do link não chega à chave do cache.
 */
import {
  cachesAntigos,
  essencial,
  nomeDoCache,
  paginaIntacta,
  respostaServe,
  rotaDoCache,
  type Precache,
} from './regras.ts';

/** Trocado pelo build (vite.config.ts). */
declare const __PRECACHE__: Precache;

// Só o que se usa daqui: a lib "webworker" do TypeScript não convive com a "dom".
type Extensivel = Event & { waitUntil(tarefa: Promise<unknown>): void };
type Busca = Extensivel & { request: Request; respondWith(resposta: Promise<Response>): void };
type Escopo = {
  location: { origin: string };
  registration: { installing: unknown; waiting: unknown };
  skipWaiting(): Promise<void>;
  addEventListener(tipo: 'install' | 'activate', ouvinte: (evento: Extensivel) => void): void;
  addEventListener(tipo: 'fetch', ouvinte: (evento: Busca) => void): void;
  addEventListener(tipo: 'message', ouvinte: (evento: MessageEvent<unknown>) => void): void;
};

const escopo = self as unknown as Escopo;
const { versao, arquivos, integridade, tags } = __PRECACHE__;
const NOME = nomeDoCache(versao);

// ignoreVary: o pedido da página leva cabeçalhos (Origin) que o do precache não levou.
const guardado = (caminho: string) => caches.match(caminho, { cacheName: NOME, ignoreVary: true });

/** Tudo ou nada: baixa todos os arquivos antes de abrir o cache. */
async function instalar() {
  const respostas = await Promise.all(
    arquivos.map(async (caminho) => {
      // reload: nada do cache HTTP do navegador, que pode ser de outra versão.
      // integrity: um 200 com outro conteúdo faz o pedido falhar.
      const hash = integridade[caminho];
      const resposta = await fetch(caminho, { cache: 'reload', ...(hash && { integrity: hash }) });
      if (!respostaServe(resposta)) throw new Error(`Não foi possível guardar ${caminho}`);
      const corpo = await resposta.clone().text();
      const ehHtml = /text\/html/i.test(resposta.headers.get('Content-Type') ?? '');
      if (caminho === '/' && !(ehHtml && paginaIntacta(corpo, tags))) throw new Error('A página não é desta versão');
      return [caminho, resposta] as const;
    }),
  );
  const existia = await caches.has(NOME);
  try {
    const cache = await caches.open(NOME);
    await Promise.all(respostas.map(([caminho, resposta]) => cache.put(caminho, resposta)));
  } catch (erro) {
    if (!existia) await caches.delete(NOME);
    throw erro;
  }
}

let reparo: Promise<void> | null = null;

/** Refaz o cache desta versão. Se o servidor já não a tiver, nada muda. */
const reparar = () =>
  (reparo ??= instalar()
    .catch(() => {})
    .finally(() => (reparo = null)));

/**
 * A página sai do cache junto com os assets da mesma versão. Se o navegador tiver descartado algum,
 * vem da rede: o asset antigo pode não existir mais no servidor, e a tela ficaria em branco.
 */
async function pagina(evento: Busca): Promise<Response> {
  const respostas = await Promise.all(arquivos.map(guardado));
  const faltam = arquivos.filter((_, i) => !respostas[i]);
  if (faltam.length > 0) evento.waitUntil(reparar());
  const html = respostas[arquivos.indexOf('/')];
  if (html && !faltam.some(essencial)) return html;
  try {
    const daRede = await fetch(evento.request);
    return daRede.ok || !html ? daRede : html;
  } catch (erro) {
    if (html) return html;
    throw erro;
  }
}

/**
 * Com outra versão instalando ou em espera, o cache dela pode estar entre os "antigos": nada é apagado,
 * e a ativação dela faz a limpeza.
 */
async function limpar() {
  const nomes = await caches.keys();
  if (escopo.registration.installing || escopo.registration.waiting) return;
  await Promise.all(cachesAntigos(nomes, NOME).map((nome) => caches.delete(nome)));
}

escopo.addEventListener('install', (evento) => evento.waitUntil(instalar()));

escopo.addEventListener('activate', (evento) => evento.waitUntil(limpar()));

// Sem skipWaiting na instalação: a versão nova espera a pessoa tocar em "Atualizar" ou fechar o app.
escopo.addEventListener('message', (evento) => {
  if (evento.data === 'ativar') void escopo.skipWaiting();
});

escopo.addEventListener('fetch', (evento) => {
  const rota = rotaDoCache(evento.request, escopo.location.origin, arquivos);
  if (!rota) return;
  evento.respondWith(
    rota.tipo === 'pagina'
      ? pagina(evento)
      : guardado(rota.caminho).then((resposta) => resposta ?? fetch(evento.request)),
  );
});
