import { defineConfig } from 'vitest/config';

// A CSP vale em produção e é enviada pelo nginx (deploy/nginx.conf). Em dev o Vite precisa de script inline (HMR).
export default defineConfig({
  build: {
    target: 'es2022',
    sourcemap: false,
    // Nada embutido como data: (a CSP só aceita arquivos da própria origem).
    assetsInlineLimit: 0,
  },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
