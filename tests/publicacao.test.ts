import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ler = (arquivo: string) => readFileSync(arquivo, 'utf8');
const nginx = ler('deploy/nginx.conf').replace(/#.*$/gm, '');

describe('publicação', () => {
  it('o Cloudflare não pode transformar as respostas, e o gzip vale para pedido com "Via"', () => {
    expect(nginx).toContain('default "no-cache, no-transform";');
    expect(nginx).toContain('"public, max-age=31536000, immutable, no-transform";');
    expect(nginx).toContain('gzip_proxied any;');
  });

  it('o estágio que compila tem o nginx.conf, que entra na versão do service worker', () => {
    const [compilacao] = ler('Dockerfile').split(/^FROM nginxinc/m);
    expect(compilacao).toMatch(/^COPY deploy\/nginx\.conf \.\/deploy\/$/m);
  });
});
