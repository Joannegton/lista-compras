import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import type { Precache } from './src/sw/regras.ts';

/** A CSP tem um dono só: deploy/nginx.conf. */
function cspDeProducao(): string {
  const nginx = readFileSync(new URL('./deploy/nginx.conf', import.meta.url), 'utf8');
  const csp = /Content-Security-Policy "([^"]+)" always;/.exec(nginx)?.[1];
  if (!csp) throw new Error('CSP não encontrada em deploy/nginx.conf');
  return csp;
}

const MARCADOR = '__PRECACHE__';

/**
 * Troca o marcador do service worker pelo que ele precisa saber do build. A versão deriva do conteúdo
 * dos arquivos, do próprio service worker e do nginx.conf: a página guardada leva os cabeçalhos (a CSP)
 * de quando foi baixada. `caminho` é relativo à pasta de saída, com "/".
 */
export function injetarPrecache(
  codigo: string,
  arquivos: { caminho: string; conteudo: Uint8Array }[],
  nginx: string,
): string {
  if (!codigo.includes(MARCADOR)) throw new Error(`Marcador ${MARCADOR} não encontrado no service worker`);
  const resumo = createHash('sha256').update(codigo).update(`\0${nginx}`);
  const precache: Precache = { versao: '', arquivos: [], integridade: {}, tags: [] };

  for (const { caminho, conteudo } of [...arquivos].sort((a, b) => (a.caminho < b.caminho ? -1 : 1))) {
    resumo.update(`\0${caminho}\0${conteudo.length}\0`).update(conteudo);
    // O index.html é guardado como "/", o endereço que a pessoa abre.
    const url = caminho === 'index.html' ? '/' : `/${caminho}`;
    precache.arquivos.push(url);
    if (caminho === 'index.html') {
      const html = new TextDecoder().decode(conteudo);
      precache.tags = html.match(/<script\b[^>]*><\/script>|<link\b[^>]*rel="stylesheet"[^>]*>/g) ?? [];
    } else if (!caminho.endsWith('.html')) {
      precache.integridade[url] = `sha256-${createHash('sha256').update(conteudo).digest('base64')}`;
    }
  }
  if (!precache.tags.some((tag) => tag.startsWith('<script'))) throw new Error('index.html sem a tag de script');
  precache.versao = resumo.digest('hex').slice(0, 16);
  return codigo.replaceAll(MARCADOR, () => JSON.stringify(precache));
}

/** Gera o dist/sw.js, com a lista do que foi de fato gravado em dist/. */
function serviceWorker(): Plugin {
  let raiz = '';
  let saida = '';
  return {
    name: 'service-worker',
    apply: 'build',
    config: () => ({
      build: {
        rolldownOptions: {
          input: { index: 'index.html', sw: 'src/sw/sw.ts' },
          output: { entryFileNames: ({ name }) => (name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') },
        },
      },
    }),
    configResolved(config) {
      raiz = config.root;
      saida = resolve(raiz, config.build.outDir);
    },
    generateBundle(_, pacote) {
      const sw = pacote['sw.js'];
      // Ele é registrado como script clássico: um import (código dividido com o app) o quebraria.
      if (sw?.type !== 'chunk' || sw.imports.length > 0) this.error('sw.js precisa ser um arquivo só, sem import');
    },
    writeBundle: {
      order: 'post',
      handler() {
        const nginx = readFileSync(join(raiz, 'deploy/nginx.conf'), 'utf8');
        const arquivos = readdirSync(saida, { recursive: true, withFileTypes: true })
          .filter((entrada) => entrada.isFile())
          .map((entrada) => join(entrada.parentPath, entrada.name))
          .map((arquivo) => ({ arquivo, caminho: relative(saida, arquivo).replaceAll('\\', '/') }))
          .filter(({ caminho }) => caminho !== 'sw.js')
          .map(({ arquivo, caminho }) => ({ caminho, conteudo: readFileSync(arquivo) }));
        const sw = join(saida, 'sw.js');
        writeFileSync(sw, injetarPrecache(readFileSync(sw, 'utf8'), arquivos, nginx));
      },
    },
  };
}

// Em produção quem envia a CSP é o nginx. O preview a repete para os testes de ponta a ponta;
// em dev ela não vale porque o Vite precisa de script inline (HMR).
export default defineConfig(({ isPreview }) => ({
  plugins: [serviceWorker()],
  build: {
    target: 'es2022',
    sourcemap: false,
    // Nada embutido como data: (a CSP só aceita arquivos da própria origem).
    assetsInlineLimit: 0,
  },
  preview: isPreview ? { headers: { 'Content-Security-Policy': cspDeProducao() } } : {},
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
}));
