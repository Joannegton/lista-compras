import { useCarencia } from './carencia.ts';

export function AvisoVersao({ atualizar }: { atualizar: () => void }) {
  const depois = useCarencia();
  return (
    <div class="aviso versao">
      <span>Versão nova disponível</span>
      <button type="button" onClick={depois(atualizar)}>
        Atualizar
      </button>
    </div>
  );
}
