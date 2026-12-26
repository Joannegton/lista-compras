import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

/** A CSP tem um dono só: deploy/nginx.conf. */
function cspDeProducao(): string {
  const nginx = readFileSync(new URL('./deploy/nginx.conf', import.meta.url), 'utf8');
  const csp = /Content-Security-Policy "([^"]+)" always;/.exec(nginx)?.[1];
  if (!csp) throw new Error('CSP não encontrada em deploy/nginx.conf');
  return csp;
}

// Em produção quem envia a CSP é o nginx. O preview a repete para os testes de ponta a ponta;
// em dev ela não vale porque o Vite precisa de script inline (HMR).
export default defineConfig(({ isPreview }) => ({
  build: {
    target: 'es2022',
    sourcemap: false,
    // Nada embutido como data: (a CSP só aceita arquivos da própria origem).
    assetsInlineLimit: 0,
  },
  // Só no preview: o build do Docker não copia deploy/ para o estágio que compila.
  preview: isPreview ? { headers: { 'Content-Security-Policy': cspDeProducao() } } : {},
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
}));
