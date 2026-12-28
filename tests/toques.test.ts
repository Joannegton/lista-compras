import { describe, expect, it } from 'vitest';
import { avaliarClique, type Clique } from '../src/ui/toques.ts';

const a = {};
const b = {};
const clique = (mudancas: Partial<Clique> = {}): Clique => ({
  x: 100,
  y: 100,
  tempo: 1000,
  alvo: a,
  detail: 1,
  ...mudancas,
});

/** Aplica os cliques em ordem e diz quais foram barrados. */
function barrados(...cliques: Clique[]): boolean[] {
  let ultimo: Clique | null = null;
  return cliques.map((novo) => {
    const decisao = avaliarClique(ultimo, novo);
    ultimo = decisao.ultimo;
    return decisao.barrado;
  });
}

describe('avaliarClique', () => {
  it.each([250, 550, 700, 799])('barra outro elemento no mesmo ponto %i ms depois', (ms) => {
    expect(barrados(clique(), clique({ alvo: b, tempo: 1000 + ms }))).toEqual([false, true]);
  });

  it('libera depois de 800 ms', () => {
    expect(barrados(clique(), clique({ alvo: b, tempo: 1800 }))).toEqual([false, false]);
  });

  it('o mesmo elemento aceita cliques seguidos', () => {
    expect(barrados(clique(), clique({ tempo: 1100 }), clique({ tempo: 1200 }))).toEqual([false, false, false]);
  });

  it('pontos diferentes não são barrados', () => {
    expect(barrados(clique(), clique({ alvo: b, tempo: 1100, x: 131 }))).toEqual([false, false]);
    expect(barrados(clique(), clique({ alvo: b, tempo: 1100, x: 122, y: 122 }))).toEqual([false, false]);
    expect(barrados(clique(), clique({ alvo: b, tempo: 1100, x: 130 }))).toEqual([false, true]);
  });

  it('teclado e leitor de tela (detail 0) nunca são barrados nem contam como último toque', () => {
    expect(barrados(clique(), clique({ alvo: b, tempo: 1100, detail: 0 }))).toEqual([false, false]);
    expect(barrados(clique({ detail: 0 }), clique({ alvo: b, tempo: 1100 }))).toEqual([false, false]);
  });

  it('clique barrado renova a janela', () => {
    const insistente = [1000, 1700, 2400, 3100].map((tempo, i) => clique({ tempo, alvo: i ? b : a }));
    expect(barrados(...insistente)).toEqual([false, true, true, true]);
  });
});
