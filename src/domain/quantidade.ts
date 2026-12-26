/** Quantidade sempre em milésimos inteiros: 2 un = 2000; 1,250 kg = 1250. */
export type Unidade = 'un' | 'kg';

export const QUANTIDADE_MAX_MIL = 9_999_000;

export function quantidadeValida(quantidadeMil: number, unidade: Unidade): boolean {
  return (
    Number.isInteger(quantidadeMil) &&
    quantidadeMil > 0 &&
    quantidadeMil <= QUANTIDADE_MAX_MIL &&
    (unidade === 'kg' || quantidadeMil % 1000 === 0)
  );
}

/** Em un só aceita inteiro; em kg aceita até 3 casas. Devolve milésimos, ou null se inválido. */
export function lerQuantidade(texto: string, unidade: Unidade): number | null {
  const formato = unidade === 'un' ? /^(\d+)$/ : /^(?=[.,]?\d)(\d*)(?:[.,](\d{0,3}))?$/;
  const partes = formato.exec(texto.trim());
  if (!partes) return null;
  const [, inteiro = '', fracao = ''] = partes;
  const mil = Number(inteiro) * 1000 + Number(fracao.padEnd(3, '0'));
  return quantidadeValida(mil, unidade) ? mil : null;
}

/** "2", "1,25": para preencher o campo de edição; lerQuantidade aceita de volta. */
export function quantidadeParaCampo(quantidadeMil: number): string {
  const inteiro = Math.floor(quantidadeMil / 1000);
  const fracao = String(quantidadeMil % 1000).padStart(3, '0').replace(/0+$/, '');
  return `${inteiro}${fracao && `,${fracao}`}`;
}

/** "2 un", "1,25 kg". */
export function formatarQuantidade(quantidadeMil: number, unidade: Unidade): string {
  return `${quantidadeParaCampo(quantidadeMil)} ${unidade}`;
}
