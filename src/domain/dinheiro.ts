/** Dinheiro sempre em centavos inteiros. */
export const PRECO_MAX_CENTAVOS = 9_999_999;

export function precoValido(centavos: number): boolean {
  return Number.isInteger(centavos) && centavos >= 0 && centavos <= PRECO_MAX_CENTAVOS;
}

/** Lê "12,99", "12.99", "12", "12,", ",50" ou "R$ 12,99". Devolve centavos, ou null se inválido. */
export function lerPreco(texto: string): number | null {
  const partes = /^(?:R\$\s*)?(?=[.,]?\d)(\d*)(?:[.,](\d{0,2}))?$/.exec(texto.trim());
  if (!partes) return null;
  const [, reais = '', fracao = ''] = partes;
  const centavos = Number(reais) * 100 + Number(fracao.padEnd(2, '0'));
  return precoValido(centavos) ? centavos : null;
}

export function formatarPreco(centavos: number): string {
  const digitos = String(centavos).padStart(3, '0');
  const reais = digitos.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, '.');
  return `R$ ${reais},${digitos.slice(-2)}`;
}

/** "1234,56": para preencher o campo de edição; lerPreco aceita de volta. */
export function precoParaCampo(centavos: number): string {
  const digitos = String(centavos).padStart(3, '0');
  return `${digitos.slice(0, -2)},${digitos.slice(-2)}`;
}

/** Preço de 1 un ou 1 kg vezes a quantidade em milésimos, arredondado meio para cima. */
export function calcularSubtotal(precoCentavos: number, quantidadeMil: number): number {
  return Math.floor((precoCentavos * quantidadeMil + 500) / 1000);
}
