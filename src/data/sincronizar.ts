import { validarLista } from './armazenamento.ts';
import type { Item, Lista } from '../domain/lista.ts';

export type Remota = { revisao: number; lista: Lista };

const igual = (a: Item | undefined, b: Item | undefined) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Merge de três vias por id: o que mudou localmente (contra a base comum) vence;
 * o que só mudou no servidor entra; remoções dos dois lados valem.
 */
export function mesclar(base: Lista, local: Lista, servidor: Lista): Lista {
  const porId = (l: Lista) => new Map(l.itens.map((i) => [i.id, i]));
  const b = porId(base); const l = porId(local); const s = porId(servidor);
  const itens: Item[] = [];
  const vistos = new Set<string>();
  for (const item of servidor.itens) {
    vistos.add(item.id);
    const meu = l.get(item.id);
    if (!meu) { if (!b.has(item.id)) itens.push(item); continue; } // removido por mim ou novo do servidor
    itens.push(igual(meu, b.get(item.id)) ? item : meu);
  }
  for (const item of local.itens) if (!vistos.has(item.id) && !b.has(item.id)) itens.push(item);
  return { versao: 1, itens: itens.slice(0, 300) };
}

function interpretar(dado: unknown): Remota | null {
  if (!dado || typeof dado !== 'object') return null;
  const { revisao, lista } = dado as { revisao?: unknown; lista?: unknown };
  const valida = validarLista(lista);
  return valida && Number.isInteger(revisao) && (revisao as number) >= 0
    ? { revisao: revisao as number, lista: valida } : null;
}

const cabecalhos = (): Record<string, string> => {
  try {
    const chave = localStorage.getItem('lista-mercado:chave');
    return chave ? { 'x-lista-token': chave } : {};
  } catch { return {}; }
};

export async function buscarRemota(): Promise<Remota | null> {
  try {
    const r = await fetch('/api/lista', { headers: cabecalhos(), cache: 'no-store' });
    return r.ok ? interpretar(await r.json()) : null;
  } catch { return null; }
}

/** Devolve a remota aceita, a atual em caso de conflito (409), ou null sem rede. */
export async function enviarRemota(revisaoBase: number, lista: Lista): Promise<Remota | null> {
  try {
    const r = await fetch('/api/lista', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...cabecalhos() },
      body: JSON.stringify({ revisaoBase, lista }),
    });
    return r.ok || r.status === 409 ? interpretar(await r.json()) : null;
  } catch { return null; }
}
