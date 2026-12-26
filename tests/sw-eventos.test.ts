/** O src/sw/sw.ts de verdade, com o self, o caches e o fetch de mentira. */
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGEM = 'https://lista.exemplo';
const SCRIPT = '<script type="module" crossorigin src="/assets/a.js"></script>';
const ESTILO = '<link rel="stylesheet" crossorigin href="/assets/a.css">';
const HTML = `<!doctype html><head>${SCRIPT}${ESTILO}</head>`;

type Entrega = { corpo?: string; status?: number; tipo?: string };
const CERTO: Record<string, Entrega> = {
  '/': { corpo: HTML, tipo: 'text/html' },
  '/assets/a.js': { corpo: 'js', tipo: 'application/javascript' },
  '/assets/a.css': { corpo: 'css', tipo: 'text/css' },
  '/icone.png': { corpo: 'png', tipo: 'image/png' },
};
const hash = (texto: string) => `sha256-${createHash('sha256').update(texto).digest('base64')}`;
const NOME = 'lista-mercado-v2';

let servidor: Record<string, Entrega>;
let semRede: boolean;
let guardados: Map<string, Map<string, Response>>;
let registro: { installing: object | null; waiting: object | null };
let ouvintes: Record<string, (evento: unknown) => void>;

beforeEach(async () => {
  servidor = { ...CERTO };
  semRede = false;
  guardados = new Map();
  registro = { installing: null, waiting: null };
  ouvintes = {};
  vi.stubGlobal('__PRECACHE__', {
    versao: 'v2',
    arquivos: Object.keys(CERTO),
    integridade: Object.fromEntries(Object.entries(CERTO).flatMap(([c, e]) => (c === '/' ? [] : [[c, hash(e.corpo!)]]))),
    tags: [SCRIPT, ESTILO],
  });
  vi.stubGlobal('self', {
    location: { origin: ORIGEM },
    registration: registro,
    skipWaiting: async () => {},
    addEventListener: (tipo: string, ouvinte: (evento: unknown) => void) => void (ouvintes[tipo] = ouvinte),
  });
  vi.stubGlobal('caches', {
    has: async (nome: string) => guardados.has(nome),
    keys: async () => [...guardados.keys()],
    delete: async (nome: string) => guardados.delete(nome),
    open: async (nome: string) => {
      const cache = guardados.get(nome) ?? new Map<string, Response>();
      guardados.set(nome, cache);
      return { put: async (chave: string, resposta: Response) => void cache.set(chave, resposta.clone()) };
    },
    match: async (chave: string, { cacheName }: { cacheName: string }) => guardados.get(cacheName)?.get(chave)?.clone(),
  });
  // Como o navegador: sem rede o pedido falha, e conteúdo diferente do "integrity" também.
  vi.stubGlobal('fetch', async (pedido: string | { url: string }, opcoes?: { integrity?: string }) => {
    if (semRede) throw new TypeError('sem rede');
    const caminho = new URL(typeof pedido === 'string' ? pedido : pedido.url, ORIGEM).pathname;
    const { corpo = '', status = 200, tipo = 'text/plain' } = servidor[caminho] ?? { status: 404 };
    if (opcoes?.integrity && opcoes.integrity !== hash(corpo)) throw new TypeError('integridade');
    return new Response(corpo, { status, headers: { 'Content-Type': tipo } });
  });
  vi.resetModules();
  await import('../src/sw/sw.ts');
});

afterEach(() => vi.unstubAllGlobals());

async function disparar(tipo: 'install' | 'activate') {
  let tarefa: Promise<unknown> = Promise.resolve();
  ouvintes[tipo]!({ waitUntil: (p: Promise<unknown>) => (tarefa = p) });
  await tarefa;
}

/** Abre "/" e espera também o que o service worker deixou para depois. */
async function abrir() {
  let resposta: Promise<Response> | undefined;
  const depois: Promise<unknown>[] = [];
  ouvintes.fetch!({
    request: { url: `${ORIGEM}/`, method: 'GET', mode: 'navigate' },
    respondWith: (p: Promise<Response>) => (resposta = p),
    waitUntil: (p: Promise<unknown>) => depois.push(p),
  });
  const pagina = await resposta!;
  await Promise.all(depois);
  return { status: pagina.status, texto: await pagina.text() };
}

const noCache = () => [...(guardados.get(NOME)?.keys() ?? [])].sort();
const tudo = Object.keys(CERTO).sort();

describe('instalação', () => {
  it('guarda todos os arquivos, e aceita um HTML com algo a mais que não mexe nas tags', async () => {
    servidor['/'] = { corpo: `${HTML}<!-- cloudflare -->`, tipo: 'text/html; charset=utf-8' };
    await disparar('install');
    expect(noCache()).toEqual(tudo);
  });

  it.each<[string, string, Entrega]>([
    ['página de manutenção com 200', '/', { corpo: '<h1>Voltamos já</h1>', tipo: 'text/html' }],
    ['tag de script reescrita', '/', { corpo: HTML.replace('type="module"', 'type="x-module"'), tipo: 'text/html' }],
    ['página que não é HTML', '/', { corpo: HTML, tipo: 'text/plain' }],
    ['HTML no lugar do .js', '/assets/a.js', { corpo: HTML, tipo: 'text/html' }],
    ['ícone trocado', '/icone.png', { corpo: 'outro', tipo: 'image/png' }],
  ])('não instala com %s', async (_, caminho, entrega) => {
    servidor[caminho] = entrega;
    await expect(disparar('install')).rejects.toThrow();
    expect(guardados.size).toBe(0);
  });
});

describe('ativação', () => {
  beforeEach(() => {
    for (const nome of ['lista-mercado-v1', NOME, 'lista-mercado-v3', 'outro-app']) guardados.set(nome, new Map());
  });

  it.each(['installing', 'waiting'] as const)('com outra versão em %s, não apaga nenhum cache', async (estado) => {
    registro[estado] = {};
    await disparar('activate');
    expect([...guardados.keys()]).toContain('lista-mercado-v3');
  });

  it('sem outra versão a caminho, apaga os antigos do app', async () => {
    await disparar('activate');
    expect([...guardados.keys()]).toEqual([NOME, 'outro-app']);
  });
});

describe('página', () => {
  beforeEach(() => disparar('install'));

  it('refaz o cache incompleto ao servir a página com rede', async () => {
    guardados.get(NOME)!.delete('/assets/a.js');
    await abrir();
    expect(noCache()).toEqual(tudo);
  });

  it('refaz o cache que sumiu inteiro', async () => {
    guardados.clear();
    await abrir();
    expect(noCache()).toEqual(tudo);
  });

  it('com o cache incompleto e o servidor em erro, serve o HTML guardado', async () => {
    guardados.get(NOME)!.delete('/assets/a.js');
    for (const caminho of tudo) servidor[caminho] = { status: 502, corpo: 'Bad gateway' };
    expect(await abrir()).toEqual({ status: 200, texto: HTML });
  });

  it('ícone ausente não impede servir a página guardada', async () => {
    guardados.get(NOME)!.delete('/icone.png');
    servidor['/'] = { corpo: 'outra versão', tipo: 'text/html' };
    expect((await abrir()).texto).toBe(HTML);
  });

  it('sem rede e sem um asset, ainda entrega o HTML guardado', async () => {
    guardados.get(NOME)!.delete('/assets/a.js');
    semRede = true;
    expect((await abrir()).texto).toBe(HTML);
  });
});
