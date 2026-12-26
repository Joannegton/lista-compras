import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { build as construir } from 'vite';
import { describe, expect, it } from 'vitest';
import { cachesAntigos, nomeDoCache, paginaIntacta, respostaServe, rotaDoCache } from '../src/sw/regras.ts';
import { ehSafariDoIphone } from '../src/ui/instalacao.ts';
import { injetarPrecache } from '../vite.config.ts';

const bytes = (texto: string) => new TextEncoder().encode(texto);
const HTML = '<html><script type="module" src="/assets/index-1.js"></script><link rel="stylesheet" href="/assets/a.css">';
const build = (js = 'a', html = HTML) => [
  { caminho: 'index.html', conteudo: bytes(html) },
  { caminho: 'assets/index-1.js', conteudo: bytes(js) },
];
type Gerado = { versao: string; arquivos: string[]; integridade: Record<string, string>; tags: string[] };
const gerar = (arquivos = build(), codigo = 'const p=__PRECACHE__;', nginx = 'csp') =>
  JSON.parse(/\{.*\}/.exec(injetarPrecache(codigo, arquivos, nginx))![0]) as Gerado;

describe('plugin do precache', () => {
  it('lista os arquivos do build, com o index.html como "/"', () => {
    expect(gerar().arquivos).toEqual(['/assets/index-1.js', '/']);
  });

  it('a versão vem do conteúdo e do nginx.conf, não da ordem', () => {
    expect(gerar([...build()].reverse()).versao).toBe(gerar().versao);
    expect(gerar(build('b')).versao).not.toBe(gerar().versao);
    expect(gerar(build(), 'outro(__PRECACHE__)').versao).not.toBe(gerar().versao);
    expect(gerar(build(), undefined, 'outra csp').versao).not.toBe(gerar().versao);
  });

  it('leva o SHA-256 de tudo que não é HTML e as tags de script e stylesheet da página', () => {
    expect(gerar().integridade).toEqual({
      '/assets/index-1.js': 'sha256-ypeBEsobvcr6wjGzmiPcTaeG7/gUfE5yuYB3ha/uSLs=',
    });
    expect(gerar().tags).toEqual([
      '<script type="module" src="/assets/index-1.js"></script>',
      '<link rel="stylesheet" href="/assets/a.css">',
    ]);
  });

  it('falha sem o marcador ou sem a tag de script', () => {
    expect(() => injetarPrecache('const p = 1;', build(), 'csp')).toThrow('__PRECACHE__');
    expect(() => injetarPrecache('__PRECACHE__', build('a', '<html>'), 'csp')).toThrow('script');
  });

  it('o build falha se deploy/nginx.conf não existir', async () => {
    // Projeto mínimo, só com o que o plugin usa.
    const raiz = mkdtempSync(join(tmpdir(), 'lista-sem-nginx-'));
    const criar = (arquivo: string, texto: string) => {
      mkdirSync(dirname(join(raiz, arquivo)), { recursive: true });
      writeFileSync(join(raiz, arquivo), texto);
    };
    criar('index.html', '<script type="module" src="/src/main.js"></script>');
    criar('src/main.js', 'console.log(1)');
    criar('src/sw/sw.ts', 'console.log(__PRECACHE__)');
    const compilar = () => construir({ configFile: resolve('vite.config.ts'), root: raiz, logLevel: 'silent' });
    try {
      await expect(compilar()).rejects.toThrow('nginx.conf');
      criar('deploy/nginx.conf', '');
      await expect(compilar()).resolves.toBeDefined();
    } finally {
      rmSync(raiz, { recursive: true, force: true });
    }
  });
});

describe('regras do service worker', () => {
  const origem = 'https://lista.exemplo';
  const arquivos = ['/', '/assets/index-1.js'];
  const rota = (caminho: string, mode = 'cors', method = 'GET') =>
    rotaDoCache({ method, mode, url: new URL(caminho, origem).href }, origem, arquivos);

  it('atende a navegação para "/" com a página, sem olhar consulta nem fragmento', () => {
    for (const caminho of ['/', '/?a=1', '/#l=abc']) expect(rota(caminho, 'navigate')).toEqual({ tipo: 'pagina' });
  });

  it('atende só os arquivos da lista', () => {
    expect(rota('/assets/index-1.js')).toEqual({ tipo: 'arquivo', caminho: '/assets/index-1.js' });
  });

  it.each([
    ['/outra', 'navigate', 'GET'],
    ['/assets/index-1.js', 'navigate', 'GET'],
    ['/', 'cors', 'GET'],
    ['/assets/index-0.js', 'cors', 'GET'],
    ['/assets/index-1.js?v=2', 'cors', 'GET'],
    ['/assets/index-1.js', 'cors', 'POST'],
    ['https://outro.exemplo/assets/index-1.js', 'cors', 'GET'],
  ])('deixa %s (%s, %s) ir para a rede', (caminho, mode, method) => {
    expect(rota(caminho, mode, method)).toBeNull();
  });

  it('só guarda resposta 200 sem redirecionamento', () => {
    expect(respostaServe({ status: 200, redirected: false })).toBe(true);
    expect(respostaServe({ status: 200, redirected: true })).toBe(false);
    for (const status of [204, 206, 404, 500]) expect(respostaServe({ status, redirected: false })).toBe(false);
  });

  it('apaga só os caches antigos do próprio app', () => {
    const nomes = [nomeDoCache('1'), nomeDoCache('2'), 'outro-app-1'];
    expect(cachesAntigos(nomes, nomeDoCache('2'))).toEqual([nomeDoCache('1')]);
  });

  it('exige na página as tags exatas desta versão', () => {
    const tags = ['<script src="/assets/index-1.js"></script>'];
    expect(paginaIntacta(`<head>${tags[0]}<script src="/outro.js"></script>`, tags)).toBe(true);
    expect(paginaIntacta('<script src="/assets/index-2.js"></script>', tags)).toBe(false);
  });
});

it('reconhece o Safari do iPhone, e não os outros navegadores', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  expect(ehSafariDoIphone(`${iphone} Version/18.0 Mobile/15E148 Safari/604.1`)).toBe(true);
  expect(ehSafariDoIphone(`${iphone} CriOS/130.0 Mobile/15E148 Safari/604.1`)).toBe(false);
  expect(ehSafariDoIphone(`${iphone} Mobile/15E148`)).toBe(false);
  expect(ehSafariDoIphone('Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36')).toBe(false);
});
