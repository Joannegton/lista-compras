/*
 * Toque duplo: o primeiro toque muda a tela (abre um editor, remove uma linha, fecha um aviso) e o
 * segundo cai no botão que foi parar embaixo do dedo. Uma proteção só, para o app inteiro.
 */

const JANELA_MS = 800;
const RAIO_PX = 30;

export type Clique = {
  x: number;
  y: number;
  tempo: number;
  /** Elemento interativo atingido; só a identidade importa. */
  alvo: object;
  /** 0 = teclado, leitor de tela ou código. */
  detail: number;
};

/** Barra o clique que repete o lugar de um clique recente mas acertaria outro elemento. */
export function avaliarClique(ultimo: Clique | null, novo: Clique): { barrado: boolean; ultimo: Clique | null } {
  if (novo.detail === 0) return { barrado: false, ultimo };
  const barrado =
    ultimo !== null &&
    novo.alvo !== ultimo.alvo &&
    novo.tempo - ultimo.tempo < JANELA_MS &&
    Math.hypot(novo.x - ultimo.x, novo.y - ultimo.y) <= RAIO_PX;
  // O barrado renova a janela: quem continua batendo no mesmo lugar continua protegido.
  return { barrado, ultimo: barrado ? { ...ultimo, tempo: novo.tempo } : novo };
}

/** O que reage ao toque. Um rótulo vale pelo campo dele, para o clique que ele repassa não ser barrado. */
function interativo(alvo: EventTarget | null): Element | null {
  if (!(alvo instanceof Element)) return null;
  const elemento = alvo.closest('button, input, label, textarea, select, a[href], summary');
  return elemento instanceof HTMLLabelElement ? (elemento.control ?? elemento) : elemento;
}

/** Ouve em captura na raiz, antes de qualquer tratador das telas. */
export function protegerToques(raiz: HTMLElement): void {
  let ultimo: Clique | null = null;

  function avaliar(evento: MouseEvent) {
    const alvo = interativo(evento.target);
    if (!alvo) return null;
    const { clientX: x, clientY: y, timeStamp: tempo, detail } = evento;
    return avaliarClique(ultimo, { x, y, tempo, alvo, detail });
  }

  // O foco vai para o campo no mousedown, antes do clique: barra já aqui.
  raiz.addEventListener('mousedown', (evento) => avaliar(evento)?.barrado && evento.preventDefault(), true);

  raiz.addEventListener(
    'click',
    (evento) => {
      const decisao = avaliar(evento);
      if (!decisao) return;
      ultimo = decisao.ultimo;
      if (decisao.barrado) {
        evento.preventDefault();
        evento.stopPropagation();
      }
    },
    true,
  );
}
