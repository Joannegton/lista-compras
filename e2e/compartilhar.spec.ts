import type { BrowserContext, Page, Request } from '@playwright/test';
import { codificarLista } from '../src/data/compartilhar.ts';
import type { Item } from '../src/domain/lista.ts';
import { aba, adicionar, campoNovo, expect, item, test, total, vigiar } from './base.ts';

const nomes = (page: Page) => page.locator('button.item .nome');
const salvo = (page: Page) => page.evaluate(() => localStorage.getItem('lista-mercado'));
const previa = (page: Page) => page.getByRole('region', { name: 'Lista recebida' });
const botao = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const desfazer = (page: Page) => botao(page, 'Desfazer');

function codigoDe(...itens: (Partial<Item> & { nome: string })[]): string {
  return codificarLista({
    versao: 1,
    itens: itens.map((i, n) => ({
      id: `${n}`,
      unidade: 'un',
      quantidadeMil: 1000,
      precoCentavos: null,
      noCarrinho: false,
      ...i,
    })),
  })!;
}

async function colar(page: Page, texto: string) {
  await botao(page, 'Receber lista').click();
  await page.getByLabel('Cole o link ou o código').fill(texto);
  await botao(page, 'Ver lista').click();
}

/** Guarda tudo o que sairia para o servidor; o fragmento não sai do navegador. */
function registrar(context: BrowserContext, pedidos: Request[]) {
  context.on('request', (pedido) => pedidos.push(pedido));
}

async function enviado(pedidos: Request[]): Promise<string> {
  const partes = await Promise.all(
    pedidos.map(async (pedido) => {
      const url = new URL(pedido.url());
      url.hash = '';
      return [pedido.method(), url.href, JSON.stringify(await pedido.allHeaders()), pedido.postData() ?? ''].join(' ');
    }),
  );
  return partes.join('\n');
}

async function semAreaDeTransferencia(page: Page) {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.reload();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('envia o link, abre em outro aparelho igual, sem a lista chegar ao servidor', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const pedidos: Request[] = [];
  registrar(context, pedidos);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.reload();
  await expect(botao(page, 'Enviar para o celular')).toHaveCount(0);

  await adicionar(page, 'pão de açúcar 🥖', 'maçã');
  await aba(page, 'No mercado').click();
  await item(page, 'maçã').click();
  await page.getByRole('radio', { name: 'kg' }).check();
  await page.getByLabel('Quantidade').fill('1,250');
  await page.getByLabel('Preço por kg').fill('39,90');
  await botao(page, 'Pôr no carrinho').click();
  await aba(page, 'Em casa').click();

  await botao(page, 'Enviar para o celular').click();
  await expect(page.getByText('É uma cópia: não sincroniza.')).toBeVisible();
  await botao(page, 'Copiar código').click();
  await expect(page.getByText('Código copiado.')).toBeVisible();
  const codigo = await page.evaluate(() => navigator.clipboard.readText());
  await botao(page, 'Copiar link').click();
  await expect(page.getByText('Link copiado.')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toBe(`${baseURL}/#l=${codigo}`);

  const celular = await browser.newContext({ baseURL: baseURL!, locale: 'pt-BR' });
  const erros = await vigiar(celular);
  registrar(celular, pedidos);
  const outra = await celular.newPage();
  await outra.goto(link);
  await expect(previa(outra)).toContainText('2 itens');
  await expect(previa(outra).locator('.nome')).toHaveText(['pão de açúcar 🥖', 'maçã']);
  await expect(outra).toHaveURL(`${baseURL}/`);
  expect(await salvo(outra)).toBeNull();
  await expect(botao(outra, 'Juntar')).toHaveCount(0);

  await botao(outra, 'Usar esta lista').click();
  await expect(nomes(outra)).toHaveText(['pão de açúcar 🥖', 'maçã']);
  await aba(outra, 'No mercado').click();
  await expect(item(outra, 'maçã')).toContainText('1,25 kg × R$ 39,90');
  await expect(total(outra)).toHaveText('R$ 49,88');
  await outra.reload();
  await expect(total(outra)).toHaveText('R$ 49,88');
  await expect(previa(outra)).toHaveCount(0);

  const tudo = await enviado(pedidos);
  expect(tudo).toContain(`${baseURL}/`);
  for (const trecho of ['#l=', 'LM1.', codigo.slice(4, 30), 'ma%C3%A7', 'maçã']) expect(tudo).not.toContain(trecho);
  expect(pedidos.every((pedido) => pedido.method() === 'GET' && pedido.url().startsWith(baseURL!))).toBe(true);
  expect(erros).toEqual([]);
  await celular.close();
});

test('colar o código no meio de uma mensagem; cancelar não altera nada', async ({ page }) => {
  await adicionar(page, 'sal');
  const antes = await salvo(page);
  const codigo = codigoDe({ nome: 'feijão' });

  await colar(page, `[10:32] Ana: olha a lista\nexemplo.test/#l=${codigo}\nvaleu!`);
  await expect(previa(page)).toBeFocused();
  await expect(previa(page).locator('.nome')).toHaveText(['feijão']);
  expect(await salvo(page)).toBe(antes);
  await botao(page, 'Cancelar').click();
  await expect(previa(page)).toHaveCount(0);
  await expect(nomes(page)).toHaveText(['sal']);
  expect(await salvo(page)).toBe(antes);
});

test('juntar e substituir podem ser desfeitos', async ({ page }) => {
  await adicionar(page, 'Feijão', 'sal');
  const codigo = codigoDe({ nome: 'FEIJAO' }, { nome: 'café', precoCentavos: 500, noCarrinho: true });

  await colar(page, codigo);
  await botao(page, 'Juntar').click();
  await expect(nomes(page)).toHaveText(['Feijão', 'sal', 'café']);
  await expect(page.locator('.desfazer')).toContainText('1 item acrescentado. 1 já estava na lista e foi ignorado.');
  await expect(desfazer(page)).toBeFocused();
  await desfazer(page).click();
  await expect(nomes(page)).toHaveText(['Feijão', 'sal']);

  await page.waitForTimeout(900);
  await colar(page, codigo);
  await botao(page, 'Substituir').click();
  await expect(nomes(page)).toHaveText(['FEIJAO', 'café']);
  await desfazer(page).click();
  await expect(nomes(page)).toHaveText(['Feijão', 'sal']);

  await page.waitForTimeout(900);
  await colar(page, codigoDe({ nome: 'Sal' }));
  await botao(page, 'Juntar').click();
  await expect(previa(page).getByRole('alert')).toHaveText('Nada a juntar: o item recebido já está na sua lista.');
});

test('juntar que passaria de 300 é recusado; um link do tamanho máximo abre', async ({ page }) => {
  await adicionar(page, 'sal');
  const antes = await salvo(page);
  const cheia = codigoDe(
    ...Array.from({ length: 300 }, (_, i) => ({ nome: `${i}`.padEnd(60, 'ã'), precoCentavos: 9_999_999 })),
  );
  await page.goto(`/#l=${cheia}`);
  await expect(previa(page)).toContainText('300 itens');
  await botao(page, 'Juntar').click();
  await expect(previa(page).getByRole('alert')).toContainText('passaria de 300');
  expect(await salvo(page)).toBe(antes);

  // Carregamento do zero, como quem toca no link.
  const outra = await page.context().newPage();
  await outra.goto(`/#l=${cheia}`);
  await expect(previa(outra)).toContainText('300 itens');
  await expect(outra).not.toHaveURL(/#/);
});

test('link hostil ou quebrado não altera a lista nem executa HTML', async ({ page }) => {
  let dialogos = 0;
  page.on('dialog', (d) => {
    dialogos++;
    void d.dismiss();
  });
  await adicionar(page, 'sal');
  const antes = await salvo(page);

  for (const [fragmento, mensagem] of [
    ['<img src=x onerror=alert(1)>', 'não é uma lista'],
    [codigoDe({ nome: 'arroz' }).slice(0, -5), 'incompleto'],
    ['LM9.abc', 'versão mais nova'],
    [`LM1.${'A'.repeat(70_000)}`, 'grande demais'],
  ] as const) {
    await page.evaluate((f) => (location.hash = `l=${f}`), fragmento);
    await expect(page.locator('#erro-link')).toContainText(mensagem);
    await expect(page).not.toHaveURL(/#/);
    await expect(previa(page)).toHaveCount(0);
  }
  await botao(page, 'Entendi').click();

  await page.evaluate((c) => (location.hash = `l=${c}`), codigoDe({ nome: '<img src=x onerror=alert(1)>' }));
  await expect(previa(page)).toContainText('<img src=x onerror=alert(1)>');
  await expect(page.locator('img')).toHaveCount(0);
  expect(await salvo(page)).toBe(antes);
  expect(dialogos).toBe(0);

  await botao(page, 'Cancelar').click();
  await colar(page, 'comprar leite');
  await expect(page.getByRole('alert')).toHaveText('Isso não é uma lista deste app.');
  await expect(page.getByLabel('Cole o link ou o código')).toHaveValue('comprar leite');
});

test('sem área de transferência, mostra o texto já selecionado', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.reload();
  await adicionar(page, 'sal');
  await botao(page, 'Enviar para o celular').click();
  await botao(page, 'Copiar link').click();
  const campo = page.getByLabel('Link', { exact: true });
  await expect(campo).toBeFocused();
  await expect(campo).toHaveValue(/\/#l=LM1\./);
  expect(await campo.evaluate((c: HTMLTextAreaElement) => c.selectionEnd - c.selectionStart === c.value.length)).toBe(
    true,
  );
  await botao(page, 'Fechar').click();
  await expect(botao(page, 'Enviar para o celular')).toBeFocused();
});

test('"Compartilhar" usa o menu do aparelho, quando existe', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'share', {
      value: async (dados: ShareData) => void (document.title = dados.url ?? ''),
    }),
  );
  await page.reload();
  await adicionar(page, 'sal');
  await botao(page, 'Enviar para o celular').click();
  await botao(page, 'Compartilhar').click();
  await expect(page).toHaveTitle(/\/#l=LM1\./);
});

for (const tema of ['light', 'dark'] as const) {
  test(`320 px, tema ${tema}: painéis e prévia sem rolagem horizontal e com toques de 44 px`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await page.reload();
    await campoNovo(page).fill('W'.repeat(60));
    await campoNovo(page).press('Enter');

    const conferir = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= 320)).toBe(true);
      const pequenos = await page
        .locator('button, textarea')
        .evaluateAll((alvos) =>
          alvos.map((a) => a.getBoundingClientRect()).filter((r) => r.width < 43.9 || r.height < 43.9).length,
        );
      expect(pequenos).toBe(0);
    };

    await botao(page, 'Enviar para o celular').click();
    await botao(page, 'Copiar código').click();
    await conferir();
    await botao(page, 'Receber lista').click();
    await conferir();
    await page
      .getByLabel('Cole o link ou o código')
      .fill(codigoDe(...Array.from({ length: 40 }, () => ({ nome: 'M'.repeat(60) }))));
    await botao(page, 'Ver lista').click();
    await conferir();
    const rolagem = page.getByRole('list', { name: 'Itens recebidos' });
    expect(await rolagem.evaluate((ul) => ul.scrollHeight > ul.clientHeight && ul.clientHeight <= 200)).toBe(true);
  });
}

const gravados = async (page: Page): Promise<Item[]> => JSON.parse((await salvo(page))!).itens;
const linhas = (page: Page) => previa(page).getByRole('listitem');
const abrirLink = (page: Page, codigo: string) => page.evaluate((c) => (location.hash = `l=${c}`), codigo);

const RECEBIDA = codigoDe(
  { nome: 'arroz', quantidadeMil: 2000, precoCentavos: 499, noCarrinho: true },
  { nome: 'carne', unidade: 'kg', quantidadeMil: 1250, precoCentavos: 3990 },
  { nome: 'sal', noCarrinho: true },
);

test('a prévia mostra o que "Substituir" grava', async ({ page }) => {
  await adicionar(page, 'ovo');
  await abrirLink(page, RECEBIDA);
  await expect(previa(page)).toContainText('3 itens, 2 já no carrinho, R$ 9,98');
  await expect(previa(page)).toContainText('Juntar: só nomes e quantidades. Substituir: também preços e carrinho.');
  await expect(linhas(page)).toHaveText([
    'arroz2 un × R$ 4,99 · no carrinho',
    'carne1,25 kg × R$ 39,90',
    'sal1 un · no carrinho',
  ]);

  await botao(page, 'Substituir').click();
  expect((await gravados(page)).map(({ id: _, ...resto }) => resto)).toEqual([
    { nome: 'arroz', unidade: 'un', quantidadeMil: 2000, precoCentavos: 499, noCarrinho: true },
    { nome: 'carne', unidade: 'kg', quantidadeMil: 1250, precoCentavos: 3990, noCarrinho: false },
    { nome: 'sal', unidade: 'un', quantidadeMil: 1000, precoCentavos: null, noCarrinho: true },
  ]);
  await aba(page, 'No mercado').click();
  await expect(total(page)).toHaveText('R$ 9,98');
});

test('"Juntar" grava só nome, unidade e quantidade e conta os ignorados', async ({ page }) => {
  await adicionar(page, 'ARROZ', 'Sal');
  await abrirLink(page, RECEBIDA);
  await botao(page, 'Juntar').click();
  await expect(page.locator('.desfazer')).toContainText('1 item acrescentado. 2 já estavam na lista e foram ignorados.');
  const itens = await gravados(page);
  expect(itens.map((i) => i.nome)).toEqual(['ARROZ', 'Sal', 'carne']);
  expect(itens[2]).toMatchObject({ unidade: 'kg', quantidadeMil: 1250, precoCentavos: null, noCarrinho: false });
});

for (const fragmento of ['l%3D', 'L=', '']) {
  test(`fragmento "#${fragmento}LM1..." também é lido e sai da barra`, async ({ page, baseURL }) => {
    await page.goto(`/#${fragmento}${codigoDe({ nome: 'sal' })}`);
    await expect(linhas(page)).toHaveText(['sal1 un']);
    await expect(page).toHaveURL(`${baseURL}/`);
  });
}

test('um segundo link substitui a prévia do primeiro', async ({ page }) => {
  await abrirLink(page, codigoDe({ nome: 'arroz' }));
  await expect(linhas(page)).toHaveText(['arroz1 un']);
  await abrirLink(page, codigoDe({ nome: 'sal' }, { nome: 'café' }));
  await expect(linhas(page)).toHaveText(['sal1 un', 'café1 un']);
  await expect(previa(page)).toHaveCount(1);
  await botao(page, 'Usar esta lista').click();
  await expect(nomes(page)).toHaveText(['sal', 'café']);
});

test('link durante uma edição: cancelar mantém o que estava sendo digitado', async ({ page }) => {
  await adicionar(page, 'arroz');
  await item(page, 'arroz').click();
  await page.getByLabel('Nome').fill('arroz integral');
  const antes = await salvo(page);

  await abrirLink(page, codigoDe({ nome: 'sal' }));
  await expect(previa(page)).toBeFocused();
  await botao(page, 'Cancelar').first().click();
  await expect(page.getByLabel('Nome')).toHaveValue('arroz integral');
  expect(await salvo(page)).toBe(antes);

  await abrirLink(page, codigoDe({ nome: 'sal' }));
  await botao(page, 'Substituir').click();
  await expect(page.getByLabel('Nome')).toHaveCount(0);
  await expect(nomes(page)).toHaveText(['sal']);
});

test('mudança depois de receber encerra o desfazer do recebimento', async ({ page }) => {
  await adicionar(page, 'arroz');
  await abrirLink(page, codigoDe({ nome: 'sal' }));
  await botao(page, 'Substituir').click();
  await expect(desfazer(page)).toBeVisible();
  await adicionar(page, 'café');
  await expect(desfazer(page)).toHaveCount(0);
  await expect(nomes(page)).toHaveText(['sal', 'café']);
});

test('depois de "Substituir", desfazer uma remoção em outra aba não leva o preço antigo', async ({ page, context }) => {
  await adicionar(page, 'arroz');
  await aba(page, 'No mercado').click();
  await item(page, 'arroz').click();
  await page.getByLabel('Preço de 1 un').fill('10');
  await page.getByLabel('Preço de 1 un').press('Enter');
  await item(page, 'arroz').click();
  await botao(page, 'Remover').click();

  const outra = await context.newPage();
  await outra.goto(`/#l=${codigoDe({ nome: 'sal' })}`);
  await botao(outra, 'Usar esta lista').click();
  await expect(item(page, 'sal')).toBeVisible();

  await desfazer(page).click();
  await expect(item(page, 'arroz')).toHaveText('arroz1 un');
  await expect(total(page)).toHaveText('R$ 0,00');
});

test('o texto para cópia e a confirmação somem quando a lista muda', async ({ page }) => {
  await semAreaDeTransferencia(page);
  await adicionar(page, 'sal');
  await botao(page, 'Enviar para o celular').click();
  await botao(page, 'Copiar link').click();
  await expect(page.getByLabel('Link', { exact: true })).toBeVisible();
  await adicionar(page, 'arroz');
  await expect(page.getByLabel('Link', { exact: true })).toHaveCount(0);
  await expect(page.locator('.confirmacao')).toHaveText('');
});

test('"Link copiado." some quando a lista muda', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await adicionar(page, 'sal');
  await botao(page, 'Enviar para o celular').click();
  await botao(page, 'Copiar link').click();
  await expect(page.getByText('Link copiado.')).toBeVisible();
  await adicionar(page, 'arroz');
  await expect(page.getByText('Link copiado.')).toHaveCount(0);
});

test('sem área de transferência, o segundo toque seleciona o texto de novo', async ({ page }) => {
  await semAreaDeTransferencia(page);
  await adicionar(page, 'sal');
  await botao(page, 'Enviar para o celular').click();
  await botao(page, 'Copiar link').click();
  const campo = page.getByLabel('Link', { exact: true });
  await expect(campo).toBeFocused();
  await campo.evaluate((c: HTMLTextAreaElement) => c.setSelectionRange(0, 0));
  await botao(page, 'Copiar link').click();
  await expect(campo).toBeFocused();
  await expect
    .poll(() => campo.evaluate((c: HTMLTextAreaElement) => c.selectionEnd - c.selectionStart === c.value.length))
    .toBe(true);
});

for (const [nome, falha] of [
  ['AbortError', false],
  ['NotAllowedError', true],
] as const) {
  test(`"Compartilhar" com ${nome}`, async ({ page }) => {
    await page.addInitScript(
      (erro) =>
        Object.defineProperty(navigator, 'share', {
          value: async () => {
            document.title = 'chamado';
            throw new DOMException('x', erro);
          },
        }),
      nome,
    );
    await page.reload();
    await adicionar(page, 'sal');
    await botao(page, 'Enviar para o celular').click();
    await botao(page, 'Compartilhar').click();
    await expect(page).toHaveTitle('chamado');
    await expect(page.getByLabel('Link', { exact: true })).toHaveCount(falha ? 1 : 0);
    if (!falha) await expect(page.locator('.confirmacao')).toHaveText('');
  });
}

test.describe('toque duplo nos botões da prévia, 360 x 640', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  async function toqueDuplo(page: Page, name: string) {
    const alvo = botao(page, name);
    await alvo.scrollIntoViewIfNeeded();
    const caixa = (await alvo.boundingBox())!;
    const ponto = [caixa.x + caixa.width / 2, caixa.y + caixa.height / 2] as const;
    await page.touchscreen.tap(...ponto);
    await page.waitForTimeout(250);
    await page.touchscreen.tap(...ponto);
    await page.waitForTimeout(100);
  }

  const semear = async (page: Page) => {
    await page.evaluate(() => {
      const itens = Array.from({ length: 15 }, (_, i) => ({
        id: `${i}`,
        nome: `item ${i}`,
        unidade: 'un',
        quantidadeMil: 1000,
        precoCentavos: null,
        noCarrinho: false,
      }));
      localStorage.setItem('lista-mercado', JSON.stringify({ versao: 1, itens }));
    });
    await page.reload();
  };

  for (const [name, quantos] of [
    ['Juntar', 16],
    ['Substituir', 1],
    ['Cancelar', 15],
    ['Usar esta lista', 1],
  ] as const) {
    test(`"${name}" age uma vez e nada mais`, async ({ page }) => {
      if (name !== 'Usar esta lista') await semear(page);
      await abrirLink(page, codigoDe({ nome: 'sal' }));
      await toqueDuplo(page, name);
      await expect(previa(page)).toHaveCount(0);
      await expect(nomes(page)).toHaveCount(quantos);
      await expect(page.locator('form.editor')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Começar uma nova compra?' })).toHaveCount(0);
      // O "Desfazer" continua sendo o da lista recebida.
      if (name !== 'Cancelar') await expect(page.locator('.desfazer')).toContainText(/acrescentado|substituída|recebida/);
      else await expect(desfazer(page)).toHaveCount(0);
    });
  }

  test('"Ver lista" não aciona um botão da prévia', async ({ page }) => {
    await semear(page);
    const antes = await salvo(page);
    await botao(page, 'Receber lista').click();
    await page.getByLabel('Cole o link ou o código').fill(codigoDe({ nome: 'sal' }));
    await toqueDuplo(page, 'Ver lista');
    await expect(previa(page)).toBeVisible();
    expect(await salvo(page)).toBe(antes);
  });
});
