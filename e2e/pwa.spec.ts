import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { build } from 'vite';
import { codificarLista } from '../src/data/compartilhar.ts';
import { aba, adicionar, campoNovo, expect, item, test, vigiar } from './base.ts';

test.use({ serviceWorkers: 'allow' });

const aviso = (page: Page) => page.getByText('Versão nova disponível');
const atualizar = (page: Page) => page.getByRole('button', { name: 'Atualizar', exact: true });
const versao = (page: Page) => page.locator('html');
const caches_ = (page: Page) =>
  page.evaluate(async () => {
    const nomes = await caches.keys();
    return Promise.all(
      nomes.map(async (nome) => ({
        nome,
        caminhos: (await (await caches.open(nome)).keys()).map((r) => r.url.replace(location.origin, '')).sort(),
      })),
    );
  });

/** Primeira visita completa: service worker ativo e a página já atendida por ele. */
async function visitar(page: Page, endereco = '/') {
  await page.goto(endereco);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test('depois da primeira visita abre sem internet, com a lista e o link, e só guarda arquivos do app', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await adicionar(page, 'arroz', 'leite');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.evaluate(() => fetch('/icon.svg?x=1'));

  await context.setOffline(true);
  await page.reload();
  await expect(item(page, 'arroz')).toBeVisible();
  await expect(item(page, 'leite')).toBeVisible();

  const codigo = codificarLista({
    versao: 1,
    itens: [{ id: '1', nome: 'sal', unidade: 'un', quantidadeMil: 1000, precoCentavos: null, noCarrinho: false }],
  })!;
  const outra = await context.newPage();
  await outra.goto(`/#l=${codigo}`);
  await expect(outra.getByRole('region', { name: 'Lista recebida' })).toContainText('sal');
  expect(new URL(outra.url()).hash).toBe('');

  const [cache, ...resto] = await caches_(page);
  expect(resto).toEqual([]);
  expect(cache!.nome).toMatch(/^lista-mercado-[0-9a-f]{16}$/);
  // O nome dos assets tem hash, que muda a ordem entre eles.
  expect(cache!.caminhos.map((c) => c.replace(/^\/assets\/index-[\w-]+/, '/assets/index')).sort()).toEqual([
    '/',
    '/apple-touch-icon.png',
    '/assets/index.css',
    '/assets/index.js',
    '/icon.svg',
    '/icone-192.png',
    '/icone-512.png',
    '/icone-maskable-512.png',
    '/manifest.webmanifest',
  ]);
});

test.describe('versão nova publicada', () => {
  let nova = '';
  let servidor: Server;
  let endereco = '';
  /** O que o servidor entrega agora; `falta` imita uma publicação incompleta. */
  let publicado: { pasta: string; falta?: string; adulterado?: string } = { pasta: resolve('dist') };

  const TIPOS: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webmanifest': 'application/manifest+json',
  };

  test.beforeAll(async () => {
    nova = mkdtempSync(join(tmpdir(), 'lista-v2-'));
    // Um build de verdade, com o mesmo plugin, de um app um pouco diferente.
    await build({
      logLevel: 'silent',
      build: { outDir: nova, emptyOutDir: true },
      plugins: [
        {
          name: 'versao-2',
          transform: (codigo, id) =>
            id.endsWith('/src/main.tsx') ? `${codigo}\ndocument.documentElement.dataset.versao = '2';` : undefined,
        },
      ],
    });
    const csp = /Content-Security-Policy "([^"]+)" always;/.exec(readFileSync('deploy/nginx.conf', 'utf8'))![1]!;
    servidor = createServer((pedido, resposta) => {
      const { pathname } = new URL(pedido.url!, 'http://x');
      const arquivo = join(publicado.pasta, pathname === '/' ? 'index.html' : pathname);
      if (pathname === publicado.falta || !existsSync(arquivo)) return void resposta.writeHead(404).end();
      resposta.writeHead(200, {
        'Content-Type': TIPOS[extname(arquivo)] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'Content-Security-Policy': csp,
      });
      if (pathname === publicado.adulterado) return void resposta.end('console.log("outra coisa")');
      createReadStream(arquivo).pipe(resposta);
    });
    await new Promise<void>((pronto) => servidor.listen(0, '127.0.0.1', pronto));
    endereco = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/`;
  });

  test.afterAll(async () => {
    servidor.closeAllConnections();
    await new Promise((fim) => servidor.close(fim));
    rmSync(nova, { recursive: true, force: true });
  });

  test.beforeEach(() => {
    publicado = { pasta: resolve('dist') };
  });

  const publicar = async (page: Page, defeito: { falta?: string; adulterado?: string } = {}) => {
    publicado = { pasta: nova, ...defeito };
    await page.evaluate(async () => void (await (await navigator.serviceWorker.getRegistration())!.update()));
  };

  test('avisa sem recarregar; "Atualizar" troca a versão, apaga o cache antigo e não quebra a outra aba', async ({
    page,
    context,
  }) => {
    await visitar(page, endereco);
    await adicionar(page, 'arroz');
    const [antigo] = await caches_(page);
    const outra = await context.newPage();
    await outra.goto(endereco);
    let cargas = 0;
    let cargasDaOutra = 0;
    page.on('load', () => cargas++);
    outra.on('load', () => cargasDaOutra++);
    await campoNovo(page).fill('fei');
    await campoNovo(outra).fill('caf');

    await publicar(page);
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())!.waiting);
    await page.waitForTimeout(500);
    // Com texto por adicionar, nem recarrega nem oferece "Atualizar", que o descartaria.
    expect(cargas + cargasDaOutra).toBe(0);
    await expect(aviso(page)).toHaveCount(0);
    await expect(campoNovo(page)).toHaveValue('fei');
    await expect(versao(page)).not.toHaveAttribute('data-versao');

    await campoNovo(page).fill('');
    await expect(aviso(page)).toBeVisible();
    await page.waitForTimeout(1100);
    await atualizar(page).click();
    await expect(versao(page)).toHaveAttribute('data-versao', '2');
    await expect(item(page, 'arroz')).toBeVisible();
    await expect(aviso(page)).toHaveCount(0);
    const depois = await caches_(page);
    expect(depois).toHaveLength(1);
    expect(depois[0]!.nome).not.toBe(antigo!.nome);

    // A outra aba continua com o que estava sendo digitado e funcionando.
    await expect(campoNovo(outra)).toHaveValue('caf');
    await expect(aviso(outra)).toHaveCount(0);
    await campoNovo(outra).press('Enter');
    await expect(item(outra, 'caf')).toBeVisible();
    await expect(aviso(outra)).toBeVisible();
    expect(cargas).toBe(1);
    expect(cargasDaOutra).toBe(0);

    await outra.waitForTimeout(1100);
    await atualizar(outra).click();
    await expect(versao(outra)).toHaveAttribute('data-versao', '2');
    await aba(outra, 'No mercado').click();
    await expect(item(outra, 'arroz')).toBeVisible();
  });

  test('sem tocar em "Atualizar", a versão nova entra depois de fechar o app', async ({ page, context }) => {
    await visitar(page, endereco);
    await publicar(page);
    await expect(aviso(page)).toBeVisible();
    // Recarregar não troca a versão, e o aviso continua lá.
    await page.reload();
    await expect(aviso(page)).toBeVisible();
    await expect(versao(page)).not.toHaveAttribute('data-versao');
    await page.close();

    const reaberta = await context.newPage();
    await reaberta.goto(endereco);
    await expect(versao(reaberta)).toHaveAttribute('data-versao', '2');
  });

  test('se um arquivo falha, a versão nova não é instalada e a atual segue inteira', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'pt-BR' });
    // O 404 aparece no console: aqui ele é o que se espera.
    const erros = await vigiar(context);
    const page = await context.newPage();
    await visitar(page, endereco);
    const antes = await caches_(page);
    await publicar(page, { falta: '/icone-512.png' });
    await page.waitForFunction(async () => {
      const registro = await navigator.serviceWorker.getRegistration();
      return !registro!.installing;
    });
    expect(await caches_(page)).toEqual(antes);
    await expect(aviso(page)).toHaveCount(0);
    expect(erros.filter((e) => !e.includes('404'))).toEqual([]);
    await context.close();
  });

  test('arquivo com 200 e conteúdo errado não entra no cache', async ({ page }) => {
    await visitar(page, endereco);
    const antes = await caches_(page);
    await publicar(page, { adulterado: '/icon.svg' });
    await page.waitForFunction(async () => !(await navigator.serviceWorker.getRegistration())!.installing);
    expect(await caches_(page)).toEqual(antes);
    await expect(aviso(page)).toHaveCount(0);
  });

  test('o aviso não desloca nada, não cobre o total e ignora o toque no primeiro segundo', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await visitar(page, endereco);
    await adicionar(page, 'arroz', 'feijão');
    await aba(page, 'No mercado').click();
    const posicoes = () =>
      // Posição na página, e não na tela: rolar não é deslocar.
      page.evaluate(() =>
        [...document.querySelectorAll('main button, main input')].map((e) => e.getBoundingClientRect().top + scrollY),
      );
    const antes = await posicoes();

    await publicar(page);
    await expect(aviso(page)).toBeVisible();
    await atualizar(page).click();
    expect(await posicoes()).toEqual(antes);
    const [botao, total] = await Promise.all([
      atualizar(page).boundingBox(),
      page.getByRole('region', { name: 'Total da compra' }).boundingBox(),
    ]);
    expect(botao!.height).toBeGreaterThanOrEqual(44);
    expect(botao!.y + botao!.height).toBeLessThanOrEqual(total!.y);
    await page.waitForTimeout(300);
    await expect(versao(page)).not.toHaveAttribute('data-versao');

    await page.waitForTimeout(800);
    await atualizar(page).click();
    await expect(versao(page)).toHaveAttribute('data-versao', '2');
  });

  test('o aviso espera: não aparece com edição, prévia ou "Desfazer" abertos', async ({ page }) => {
    await visitar(page, endereco);
    await adicionar(page, 'arroz', 'feijão');
    await item(page, 'arroz').click();
    await publicar(page);
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())!.waiting);
    // Tempo para o aviso surgir, se fosse surgir.
    await page.waitForTimeout(500);
    await expect(aviso(page)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(aviso(page)).toBeVisible();

    await page.getByRole('button', { name: 'Receber lista' }).click();
    await expect(aviso(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(aviso(page)).toBeVisible();

    const codigo = codificarLista({
      versao: 1,
      itens: [{ id: '1', nome: 'sal', unidade: 'un', quantidadeMil: 1000, precoCentavos: null, noCarrinho: false }],
    })!;
    await page.evaluate((c) => (location.hash = `l=${c}`), codigo);
    await expect(page.getByRole('region', { name: 'Lista recebida' })).toBeVisible();
    await expect(aviso(page)).toHaveCount(0);
    await page.getByRole('region', { name: 'Lista recebida' }).getByRole('button', { name: 'Cancelar' }).click();
    await expect(aviso(page)).toBeVisible();

    await page.waitForTimeout(900);
    await page.getByRole('button', { name: 'Remover arroz' }).click();
    await expect(page.getByRole('button', { name: 'Desfazer' })).toBeVisible();
    await expect(aviso(page)).toHaveCount(0);
  });

  test('o aviso some enquanto a lista não está salva, porque "Atualizar" a perderia', async ({ page }) => {
    await visitar(page, endereco);
    await publicar(page);
    await expect(aviso(page)).toBeVisible();
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('cheio', 'QuotaExceededError');
      };
    });
    await adicionar(page, 'arroz');
    await expect(page.getByText('Não foi possível salvar neste aparelho')).toBeVisible();
    await expect(aviso(page)).toHaveCount(0);
  });

  test('o aviso espera o editor do mercado', async ({ page }) => {
    await visitar(page, endereco);
    await adicionar(page, 'arroz');
    await aba(page, 'No mercado').click();
    await item(page, 'arroz').click();
    await publicar(page);
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())!.waiting);
    // Tempo para o aviso surgir, se fosse surgir.
    await page.waitForTimeout(500);
    await expect(aviso(page)).toHaveCount(0);
    // Trocar de aba desmonta o editor aberto e libera o aviso.
    await aba(page, 'Em casa').click();
    await expect(aviso(page)).toBeVisible();
  });

  test('cache incompleto e asset antigo fora do servidor não deixam a tela em branco', async ({ page }) => {
    await visitar(page, endereco);
    await page.evaluate(async () => {
      const cache = await caches.open((await caches.keys())[0]!);
      for (const pedido of await cache.keys()) if (pedido.url.endsWith('.js')) await cache.delete(pedido);
    });
    publicado = { pasta: nova };
    await page.reload();
    await expect(versao(page)).toHaveAttribute('data-versao', '2');
    await expect(campoNovo(page)).toBeVisible();
  });
});

test('pede armazenamento persistente uma vez, só depois do primeiro item', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.storage.persist = async () => {
      localStorage.setItem('pedidos', `${localStorage.getItem('pedidos') ?? ''}x`);
      return false;
    };
  });
  await page.goto('/');
  const pedidos = () => page.evaluate(() => localStorage.getItem('pedidos'));
  expect(await pedidos()).toBeNull();
  await adicionar(page, 'arroz', 'leite');
  await expect.poll(pedidos).toBe('x');
  await page.reload();
  await expect(item(page, 'arroz')).toBeVisible();
  expect(await pedidos()).toBe('x');

  // Aberto como app instalado: pede mais uma vez, e só uma.
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.reload();
  await expect.poll(pedidos).toBe('xx');
  await page.reload();
  await expect(item(page, 'arroz')).toBeVisible();
  expect(await pedidos()).toBe('xx');
});

test('oferece instalar fora do mercado e, dispensada, a dica não volta', async ({ page }) => {
  await page.goto('/');
  const instalar = page.getByRole('button', { name: 'Instalar app' });
  const convidar = () =>
    page.evaluate(() => void window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })));
  await expect(campoNovo(page)).toBeVisible();
  await expect(instalar).toHaveCount(0);
  await convidar();
  await expect(instalar).toBeVisible();
  await aba(page, 'No mercado').click();
  await expect(instalar).toHaveCount(0);
  await aba(page, 'Em casa').click();
  // Um toque logo que a dica surge não vale.
  await page.getByRole('button', { name: 'Agora não' }).click();
  await expect(instalar).toBeVisible();
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: 'Agora não' }).click();
  await page.reload();
  await expect(campoNovo(page)).toBeVisible();
  await convidar();
  await expect(instalar).toHaveCount(0);
});

test('no Safari do iPhone explica como instalar', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL: baseURL!,
    locale: 'pt-BR',
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  });
  const erros = await vigiar(context);
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByText('Adicionar à Tela de Início')).toBeVisible();
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: 'Agora não' }).click();
  await expect(page.getByText('Adicionar à Tela de Início')).toHaveCount(0);
  expect(erros).toEqual([]);
  await context.close();
});
