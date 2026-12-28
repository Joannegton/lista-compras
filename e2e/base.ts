import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';

/** Junta os erros de console, exceções e violações de CSP das páginas do contexto. */
export async function vigiar(context: BrowserContext): Promise<string[]> {
  const erros: string[] = [];
  context.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  context.on('weberror', (e) => erros.push(e.error().message));
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP: ${e.violatedDirective}`));
  });
  return erros;
}

/** Todo teste falha se houver erro no console, exceção na página ou violação de CSP. */
export const test = base.extend<{ semErros: void }>({
  semErros: [
    async ({ context }, use) => {
      const erros = await vigiar(context);
      await use();
      expect(erros).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const campoNovo = (page: Page) => page.locator('#novo-item');
export const item = (page: Page, nome: string) => page.locator('button.item').filter({ hasText: nome });
export const total = (page: Page) => page.locator('.total strong');
export const aba = (page: Page, nome: 'Em casa' | 'No mercado') => page.getByRole('button', { name: nome, exact: true });

export async function adicionar(page: Page, ...nomes: string[]) {
  for (const nome of nomes) {
    await campoNovo(page).fill(nome);
    await campoNovo(page).press('Enter');
  }
}
