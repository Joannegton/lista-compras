import type { Unidade } from '../domain/quantidade.ts';

export function CampoUnidade({ valor, aoMudar }: { valor: Unidade; aoMudar: (unidade: Unidade) => void }) {
  return (
    <fieldset class="unidade">
      <legend>Unidade</legend>
      {(['un', 'kg'] as const).map((unidade) => (
        <label key={unidade}>
          <input type="radio" name="unidade" value={unidade} checked={valor === unidade} onChange={() => aoMudar(unidade)} />
          {unidade}
        </label>
      ))}
    </fieldset>
  );
}
