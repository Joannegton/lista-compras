import { aba, adicionar, expect, item, test, total } from './base.ts';

test('dado corrompido não derruba: avisa e guarda uma cópia', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('lista-mercado', '{"versao":1,"itens":[{'));
  await page.reload();
  await expect(page.locator('.aviso')).toContainText('danificada');
  expect(await page.evaluate(() => localStorage.getItem('lista-mercado:invalida'))).toBe('{"versao":1,"itens":[{');
  await adicionar(page, 'arroz');
  await expect(item(page, 'arroz')).toBeVisible();
  await page.getByRole('button', { name: 'Entendi' }).click();
  await expect(page.locator('.aviso')).toHaveCount(0);
});

test('armazenamento bloqueado: funciona em memória com aviso', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('bloqueado', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await adicionar(page, 'arroz');
  await aba(page, 'No mercado').click();
  await expect(item(page, 'arroz')).toBeVisible();
  await expect(page.locator('.aviso')).toContainText('Não foi possível salvar');
});

test('armazenamento cheio: avisa e não quebra', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('cheio', 'QuotaExceededError');
    };
  });
  await page.goto('/');
  await adicionar(page, 'arroz', 'sal');
  await expect(page.locator('button.item')).toHaveCount(2);
  await expect(page.locator('.aviso')).toContainText('Não foi possível salvar');
});

test('duas abas não se apagam', async ({ page, context }) => {
  await page.goto('/');
  const outra = await context.newPage();
  await outra.goto('/');
  await adicionar(page, 'arroz');
  await expect(item(outra, 'arroz')).toBeVisible();
  await adicionar(outra, 'feijão');
  await expect(page.locator('button.item')).toHaveCount(2);
});

test('nome com HTML aparece como texto', async ({ page }) => {
  const nome = '<img src=x onerror=alert(1)>';
  let dialogos = 0;
  page.on('dialog', (d) => {
    dialogos++;
    void d.dismiss();
  });
  await page.goto('/');
  await adicionar(page, nome);
  await expect(item(page, nome)).toBeVisible();
  await aba(page, 'No mercado').click();
  await expect(item(page, nome)).toBeVisible();
  await expect(page.locator('img')).toHaveCount(0);
  expect(dialogos).toBe(0);
});

test('320 px: sem rolagem horizontal, toques de 44 px e rodapé sem cobrir o fim', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  // Pior caso de largura: nome sem espaços e total de centenas de bilhões.
  await page.goto('/');
  await page.evaluate(() => {
    const itens = Array.from({ length: 300 }, (_, i) => ({
      id: `${i}`,
      nome: 'W'.repeat(60),
      unidade: 'un',
      quantidadeMil: 9_999_000,
      precoCentavos: i < 2 ? null : 9_999_999,
      noCarrinho: i > 0,
    }));
    localStorage.setItem('lista-mercado', JSON.stringify({ versao: 1, itens }));
  });
  await page.reload();

  const semRolagem = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const pequenos = () =>
    page
      .locator('button, input[type=text], .unidade label')
      .evaluateAll((alvos) =>
        alvos.map((a) => a.getBoundingClientRect()).filter((r) => r.width < 43.9 || r.height < 43.9).length,
      );

  expect(await semRolagem()).toBe(true);
  expect(await pequenos()).toBe(0);

  await aba(page, 'No mercado').click();
  await expect(total(page)).toHaveText(/^R\$ 297\./);
  expect(await semRolagem()).toBe(true);
  await page.locator('button.item').first().click();
  expect(await semRolagem()).toBe(true);
  expect(await pequenos()).toBe(0);

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const fim = await page.getByRole('button', { name: 'Nova compra' }).boundingBox();
  const rodape = await page.locator('.rodape').boundingBox();
  expect(fim!.y + fim!.height).toBeLessThanOrEqual(rodape!.y);
});
