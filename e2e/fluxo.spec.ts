import { aba, adicionar, campoNovo, expect, item, test, total } from './base.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('serve com a CSP de produção', async ({ page }) => {
  const resposta = await page.reload();
  expect(resposta?.headers()['content-security-policy']).toContain("default-src 'none'");
});

test('monta em casa, compra no mercado e chega ao total; recarregar mantém tudo', async ({ page }) => {
  await adicionar(page, 'arroz', 'leite', 'carne');
  await expect(campoNovo(page)).toBeFocused();
  await expect(campoNovo(page)).toHaveValue('');

  await item(page, 'leite').click();
  await page.getByLabel('Quantidade').fill('3');
  await page.getByLabel('Quantidade').press('Enter');
  await expect(item(page, 'leite')).toContainText('3 un');
  await expect(item(page, 'leite')).toBeFocused();

  await item(page, 'carne').click();
  await page.getByRole('radio', { name: 'kg' }).check();
  await page.getByLabel('Quantidade').fill('1,250');
  await page.getByRole('button', { name: 'Salvar' }).click();

  await aba(page, 'No mercado').click();
  await expect(total(page)).toHaveText('R$ 0,00');

  await item(page, 'leite').click();
  await expect(page.getByLabel('Preço de 1 un')).toBeFocused();
  await expect(page.getByLabel('Preço de 1 un')).toHaveAttribute('inputmode', 'decimal');
  await page.getByLabel('Preço de 1 un').fill('4,99');
  await expect(page.locator('output')).toHaveText('R$ 14,97');
  await page.getByLabel('Preço de 1 un').press('Enter');
  await expect(item(page, 'leite')).toContainText('3 un × R$ 4,99');
  await expect(item(page, 'carne')).toBeFocused();
  await expect(total(page)).toHaveText('R$ 14,97');

  // "carne" subiu para onde "leite" foi tocado: o robô precisa da pausa que uma pessoa faz digitando.
  await page.waitForTimeout(900);
  await item(page, 'carne').click();
  await page.getByLabel('Preço por kg').fill('39,90');
  await page.getByRole('button', { name: 'Pôr no carrinho' }).click();
  await expect(total(page)).toHaveText('R$ 64,85');

  await item(page, 'arroz').click();
  await page.getByRole('button', { name: 'Pôr no carrinho' }).click();
  await expect(page.locator('.sem-preco')).toContainText('sem preço');
  await expect(page.locator('.total')).toContainText('faltam 0');
  await expect(page.locator('.total')).toContainText('1 sem preço');

  // Fora da lista: o editor já abre no preço.
  await adicionar(page, 'café');
  await page.getByLabel('Preço de 1 un').fill(',50');
  await page.getByLabel('Preço de 1 un').press('Enter');
  await expect(total(page)).toHaveText('R$ 65,35');

  await page.getByRole('button', { name: 'Devolver café para Falta pegar' }).click();
  await expect(total(page)).toHaveText('R$ 64,85');
  await expect(page.locator('.total')).toContainText('falta 1');

  await page.reload();
  await expect(aba(page, 'No mercado')).toHaveAttribute('aria-current', 'page');
  await expect(total(page)).toHaveText('R$ 64,85');
  await expect(item(page, 'carne')).toContainText('1,25 kg × R$ 39,90');

  // Edição de valor acima de mil: o campo vem num formato que o próprio app aceita.
  await item(page, 'leite').click();
  await page.getByLabel('Preço de 1 un').fill('1234,56');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await item(page, 'leite').click();
  await expect(page.getByLabel('Preço de 1 un')).toHaveValue('1234,56');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(item(page, 'leite')).toContainText('R$ 3.703,68');
});

test('entrada inválida mostra erro junto do campo sem perder o digitado', async ({ page }) => {
  await campoNovo(page).press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Digite o nome do item.');
  await campoNovo(page).fill('x'.repeat(61));
  await campoNovo(page).press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Use até 60 caracteres.');
  await expect(campoNovo(page)).toHaveValue('x'.repeat(61));
  await expect(campoNovo(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(campoNovo(page)).toHaveAccessibleDescription('Use até 60 caracteres.');

  await adicionar(page, 'ovo');
  await aba(page, 'No mercado').click();
  await item(page, 'ovo').click();
  await page.getByLabel('Quantidade').fill('1,5');
  await page.getByLabel('Preço de 1 un').fill('abc');
  await page.getByRole('button', { name: 'Pôr no carrinho' }).click();
  await expect(page.getByLabel('Quantidade')).toHaveValue('1,5');
  await expect(page.getByLabel('Quantidade')).toBeFocused();
  await expect(page.getByLabel('Quantidade')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Preço de 1 un')).toHaveValue('abc');
  await expect(page.getByLabel('Preço de 1 un')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('.total')).toContainText('falta 1');
});

test('remover pode ser desfeito e nome repetido só avisa', async ({ page }) => {
  await adicionar(page, 'pão', 'sal', 'Pão');
  await expect(page.locator('.dica')).toContainText('já estava na lista');
  await expect(page.locator('button.item')).toHaveCount(3);

  await page.getByRole('button', { name: 'Remover sal' }).click();
  await expect(page.locator('button.item')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeFocused();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.locator('button.item .nome')).toHaveText(['pão', 'sal', 'Pão']);
  await expect(item(page, 'sal')).toBeFocused();
});

test('o aviso de desfazer some sozinho', async ({ page }) => {
  await page.clock.install();
  await page.reload();
  await adicionar(page, 'sal');
  await page.getByRole('button', { name: 'Remover sal' }).click();
  await page.clock.runFor(9000);
  await expect(page.getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
  await expect(page.locator('#titulo')).toBeFocused();
});

test('nova compra: cancelar, manter os nomes e começar do zero', async ({ page }) => {
  await adicionar(page, 'arroz');
  await aba(page, 'No mercado').click();
  await item(page, 'arroz').click();
  await page.getByLabel('Preço de 1 un').fill('10');
  await page.getByLabel('Preço de 1 un').press('Enter');

  const botao = page.getByRole('button', { name: 'Nova compra' });
  await botao.click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(botao).toBeFocused();
  await expect(total(page)).toHaveText('R$ 10,00');

  await botao.click();
  await page.getByRole('button', { name: 'Manter os nomes' }).click();
  await expect(total(page)).toHaveText('R$ 0,00');
  await expect(item(page, 'arroz')).toHaveText('arroz1 un');

  await botao.click();
  await page.getByRole('button', { name: 'Começar do zero' }).click();
  await expect(page.locator('button.item')).toHaveCount(0);
  await expect(page.locator('.vazio')).toContainText('Lista vazia');
});

test('remover pelo editor e desfazer devolve o item fechado e com foco', async ({ page }) => {
  await adicionar(page, 'sal');
  for (const nome of ['Em casa', 'No mercado'] as const) {
    await aba(page, nome).click();
    await item(page, 'sal').click();
    await page.getByRole('button', { name: 'Remover', exact: true }).click();
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(item(page, 'sal')).toBeFocused();
  }
});

test('sem nada a mostrar, o rodapé não ocupa espaço mas continua no leitor de tela', async ({ page }) => {
  await page.goto('/');
  const rodape = page.locator('.rodape');
  await expect(rodape.locator('[role=status]')).toBeAttached();
  expect(await rodape.evaluate((e) => [e.getBoundingClientRect().height, getComputedStyle(e).display])).toEqual([0, 'block']);
  await aba(page, 'No mercado').click();
  expect(await rodape.evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThan(40);
});
