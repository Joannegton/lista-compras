import type { Locator, Page } from '@playwright/test';
import { aba, adicionar, campoNovo, expect, item, test, total } from './base.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

type Ponto = { x: number; y: number };

async function centro(alvo: Locator): Promise<Ponto> {
  const caixa = (await alvo.boundingBox())!;
  return { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };
}

/**
 * Para o relógio da página, toca e devolve o segundo toque, que acontece `intervalo` ms depois no
 * relógio dela. Com o tempo real, uma máquina lenta estouraria a janela da proteção e o teste falharia à toa.
 */
async function tocar(page: Page, { x, y }: Ponto, intervalo: number) {
  // Repete se, numa máquina lenta, o instante pedido já tiver passado quando a pausa chegar.
  await expect(async () => page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))).toPass();
  await page.touchscreen.tap(x, y);
  return async () => {
    await page.clock.runFor(intervalo);
    await page.touchscreen.tap(x, y);
    await page.clock.resume();
  };
}

/** Dois toques no mesmo ponto da tela, como um dedo nervoso: o segundo cai no que estiver lá. */
async function toqueDuplo(page: Page, alvo: Locator, intervalo: number) {
  await alvo.scrollIntoViewIfNeeded();
  const tocarDeNovo = await tocar(page, await centro(alvo), intervalo);
  await tocarDeNovo();
}

/**
 * Rola a página até `alvo` ficar sob o ponto tocado, como acontece quando o foco ou o teclado movem
 * a tela, e confere que um segundo toque cairia mesmo nele.
 */
async function porSobODedo(page: Page, alvo: Locator, ponto: Ponto) {
  await expect(alvo).toBeVisible();
  const atual = await centro(alvo);
  await page.evaluate((dy) => window.scrollBy(0, dy), atual.y - ponto.y);
  const acertaria = await alvo.evaluate((el, p) => el.contains(document.elementFromPoint(p.x, p.y)), ponto);
  expect(acertaria).toBe(true);
}

/** Lista longa gravada direto, para não digitar item a item. */
async function semear(page: Page, quantos: number, noCarrinho = false) {
  await page.evaluate(
    ([quantos, noCarrinho]) => {
      const itens = Array.from({ length: quantos }, (_, i) => ({
        id: `${i}`,
        nome: `item ${i}`,
        unidade: 'un',
        quantidadeMil: 1000,
        precoCentavos: noCarrinho ? 100 : null,
        noCarrinho,
      }));
      localStorage.setItem('lista-mercado', JSON.stringify({ versao: 1, itens }));
    },
    [quantos, noCarrinho] as const,
  );
  await page.reload();
}

const nomes = (page: Page) => page.locator('button.item .nome');
const botaoDesfazer = (page: Page) => page.getByRole('button', { name: 'Desfazer' });

async function comprar(page: Page, nome: string, preco: string) {
  await item(page, nome).click();
  await page.getByLabel(/^Preço/).fill(preco);
  await page.getByLabel(/^Preço/).press('Enter');
}

for (const modo of ['Manter os nomes', 'Começar do zero']) {
  test(`"${modo}" pode ser desfeito, com preços e marcações`, async ({ page }) => {
    await adicionar(page, 'arroz', 'sal');
    await aba(page, 'No mercado').click();
    await comprar(page, 'arroz', '10');
    await page.getByRole('button', { name: 'Nova compra' }).click();
    await page.getByRole('button', { name: modo }).click();
    await expect(total(page)).toHaveText('R$ 0,00');
    await botaoDesfazer(page).click();
    await expect(total(page)).toHaveText('R$ 10,00');
    await expect(nomes(page)).toHaveCount(2);
    await expect(page.locator('.total')).toContainText('falta 1');
  });
}

test('mudança depois da nova compra encerra o desfazer dela', async ({ page }) => {
  await adicionar(page, 'arroz');
  await page.getByRole('button', { name: 'Nova compra' }).click();
  await page.getByRole('button', { name: 'Começar do zero' }).click();
  await expect(botaoDesfazer(page)).toBeVisible();
  await adicionar(page, 'sal');
  await expect(botaoDesfazer(page)).toHaveCount(0);
  await expect(nomes(page)).toHaveText(['sal']);
});

test('nova compra descarta o desfazer de uma remoção', async ({ page }) => {
  await adicionar(page, 'arroz', 'sal');
  await aba(page, 'No mercado').click();
  await comprar(page, 'arroz', '10');
  await item(page, 'arroz').click();
  await page.getByRole('button', { name: 'Remover', exact: true }).click();
  await page.getByRole('button', { name: 'Nova compra' }).click();
  await page.getByRole('button', { name: 'Manter os nomes' }).click();
  await botaoDesfazer(page).click();
  // Desfaz a nova compra, não a remoção: o arroz continua removido.
  await expect(nomes(page)).toHaveText(['sal']);
  await expect(total(page)).toHaveText('R$ 0,00');
  await expect(botaoDesfazer(page)).toHaveCount(0);
});

test('remoções seguidas se acumulam e voltam todas às posições originais', async ({ page }) => {
  await adicionar(page, 'a1', 'b2', 'c3', 'd4');
  for (const nome of ['b2', 'a1', 'd4']) {
    await page.getByRole('button', { name: `Remover ${nome}` }).click();
    await page.waitForTimeout(900);
  }
  await expect(page.locator('.desfazer')).toContainText('3 itens removidos');
  await botaoDesfazer(page).click();
  await expect(nomes(page)).toHaveText(['a1', 'b2', 'c3', 'd4']);
});

test('desfazer com a lista cheia avisa e mantém o desfazer', async ({ page }) => {
  await page.evaluate(() => {
    const itens = Array.from({ length: 300 }, (_, i) => ({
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
  await page.getByRole('button', { name: 'Remover item 0', exact: true }).click();
  await adicionar(page, 'novo');
  await botaoDesfazer(page).click();
  await expect(page.locator('.desfazer')).toContainText('A lista está cheia');
  await expect(botaoDesfazer(page)).toBeVisible();
  await expect(page.locator('.so-leitor')).not.toContainText('de volta');
  await expect(nomes(page)).toHaveCount(300);
});

test.describe('toque duplo com o dedo, 360 x 640', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
  });

  for (const ms of [250, 700]) {
    test(`B1: "Nova compra" não confirma nada (${ms} ms)`, async ({ page }) => {
      await semear(page, 15);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await toqueDuplo(page, page.getByRole('button', { name: 'Nova compra' }), ms);
      await expect(page.getByRole('heading', { name: 'Começar uma nova compra?' })).toBeVisible();
      await expect(nomes(page)).toHaveCount(15);
    });

    test(`B2: o X remove um item só (${ms} ms)`, async ({ page }) => {
      await semear(page, 15);
      await toqueDuplo(page, page.getByRole('button', { name: 'Remover item 2', exact: true }), ms);
      await expect(nomes(page)).toHaveCount(14);
    });

    test(`B2: "Devolver" não age sobre a linha que subiu (${ms} ms)`, async ({ page }) => {
      await semear(page, 15, true);
      await aba(page, 'No mercado').click();
      await toqueDuplo(page, page.getByRole('button', { name: 'Devolver item 0 para Falta pegar' }), ms);
      await expect(page.locator('.total')).toContainText('falta 1');
    });

    test(`"Adicionar" não mostra erro (${ms} ms)`, async ({ page }) => {
      await campoNovo(page).fill('arroz');
      await toqueDuplo(page, page.getByRole('button', { name: 'Adicionar', exact: true }), ms);
      await expect(nomes(page)).toHaveCount(1);
      await expect(page.getByRole('alert')).toHaveCount(0);
    });

    for (const [botao, noCarrinho] of [
      ['Remover', false],
      ['Devolver para Falta pegar', true],
    ] as const) {
      test(`R1: o editor que abre sob o dedo não aciona "${botao}" (${ms} ms)`, async ({ page }) => {
        await semear(page, 15, noCarrinho);
        await aba(page, 'No mercado').click();
        const alvo = page.getByRole('button', { name: botao, exact: true });
        // Mede em que coluna o botão do editor aparece, para tocar a linha nessa mesma coluna.
        await item(page, 'item 7').click();
        const { x } = await centro(alvo);
        await page.getByRole('button', { name: 'Cancelar' }).click();
        await page.waitForTimeout(900);

        const linha = item(page, 'item 7');
        await linha.scrollIntoViewIfNeeded();
        const ponto = { x, y: (await centro(linha)).y };
        const tocarDeNovo = await tocar(page, ponto, ms);
        await porSobODedo(page, alvo, ponto);
        await tocarDeNovo();

        await expect(page.getByRole('form', { name: 'Editar item 7' })).toBeVisible();
        await expect(page.locator('.total')).toContainText(noCarrinho ? 'faltam 0' : 'faltam 15');
        await expect(botaoDesfazer(page)).toHaveCount(0);
      });
    }

    for (const vista of ['Em casa', 'No mercado'] as const) {
      test(`R2: "Desfazer" não aciona o botão que fica embaixo (${vista}, ${ms} ms)`, async ({ page }) => {
        const noCarrinho = vista === 'No mercado';
        await semear(page, 15, noCarrinho);
        await aba(page, vista).click();
        const embaixo = page.getByRole('button', {
          name: noCarrinho ? 'Devolver item 9 para Falta pegar' : 'Remover item 9',
          exact: true,
        });
        if (noCarrinho) {
          await item(page, 'item 3').click();
          await page.getByRole('button', { name: 'Remover', exact: true }).click();
        } else {
          await page.getByRole('button', { name: 'Remover item 3', exact: true }).click();
        }
        // A coluna do botão de baixo, na altura do "Desfazer": os dois ficam à direita.
        const ponto = { x: (await centro(embaixo)).x, y: (await centro(botaoDesfazer(page))).y };
        await page.waitForTimeout(900);
        const tocarDeNovo = await tocar(page, ponto, ms);
        await expect(nomes(page)).toHaveCount(15);
        await porSobODedo(page, embaixo, ponto);
        await tocarDeNovo();
        await page.waitForTimeout(100);

        await expect(nomes(page)).toHaveCount(15);
        if (noCarrinho) await expect(page.locator('.total')).toContainText('faltam 0');
      });
    }
  }
});

test('R4: nova compra em outra aba não deixa o desfazer trazer preço antigo', async ({ page, context }) => {
  await semear(page, 2, true);
  await aba(page, 'No mercado').click();
  await item(page, 'item 0').click();
  await page.getByRole('button', { name: 'Remover', exact: true }).click();

  const outra = await context.newPage();
  await outra.goto('/');
  await outra.getByRole('button', { name: 'Nova compra' }).click();
  await outra.waitForTimeout(900);
  await outra.getByRole('button', { name: 'Manter os nomes' }).click();
  await expect(total(page)).toHaveText('R$ 0,00');

  await botaoDesfazer(page).click();
  await expect(nomes(page)).toHaveCount(2);
  await expect(total(page)).toHaveText('R$ 0,00');
  await expect(page.locator('.total')).toContainText('faltam 2');
});

test('R5: com a lista cheia, o desfazer devolve primeiro as remoções mais antigas', async ({ page }) => {
  await semear(page, 300);
  for (const n of [5, 1]) {
    await page.getByRole('button', { name: `Remover item ${n}`, exact: true }).click();
    await page.waitForTimeout(900);
  }
  await adicionar(page, 'novo');
  await botaoDesfazer(page).click();
  await expect(page.locator('.desfazer')).toContainText('A lista está cheia');
  await expect(nomes(page).nth(4)).toHaveText('item 5');
  await expect(page.getByRole('button', { name: 'Remover item 1', exact: true })).toHaveCount(0);

  // Abre espaço e desfaz o resto: volta à posição original.
  await page.getByRole('button', { name: 'Remover novo' }).click();
  await page.waitForTimeout(900);
  await botaoDesfazer(page).click();
  await expect(nomes(page)).toHaveCount(300);
});

test('trocar un/kg no mercado não transforma preço por un em preço por kg', async ({ page }) => {
  await adicionar(page, 'queijo');
  await aba(page, 'No mercado').click();
  await comprar(page, 'queijo', '4,99');
  await item(page, 'queijo').click();
  await page.getByRole('radio', { name: 'kg' }).check();
  await expect(page.getByLabel('Preço por kg')).toHaveValue('');
  await page.getByRole('radio', { name: 'un' }).check();
  await expect(page.getByLabel('Preço de 1 un')).toHaveValue('4,99');
  await page.getByRole('radio', { name: 'kg' }).check();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(item(page, 'queijo')).toContainText('sem preço');
  await expect(total(page)).toHaveText('R$ 0,00');
});

test('"Devolver para Falta pegar" dentro do editor', async ({ page }) => {
  await adicionar(page, 'sal');
  await aba(page, 'No mercado').click();
  await comprar(page, 'sal', '3');
  await item(page, 'sal').click();
  await page.getByRole('button', { name: 'Devolver para Falta pegar' }).click();
  await expect(item(page, 'sal')).toBeFocused();
  await expect(page.locator('.total')).toContainText('falta 1');
  await expect(total(page)).toHaveText('R$ 0,00');
});

test('depois de "Entendi" o foco vai para o título', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('lista-mercado', '{'));
  await page.reload();
  await page.getByRole('button', { name: 'Entendi' }).click();
  await expect(page.locator('#titulo')).toBeFocused();
});

test('tocar no rótulo marca o rádio, mesmo em seguida de outro toque', async ({ page }) => {
  await adicionar(page, 'queijo');
  await item(page, 'queijo').tap();
  for (const unidade of ['kg', 'un'] as const) {
    await page.locator('.unidade label', { hasText: unidade }).tap();
    await expect(page.getByRole('radio', { name: unidade })).toBeChecked();
    await page.waitForTimeout(900);
  }
});
