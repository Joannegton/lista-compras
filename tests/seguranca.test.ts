import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ler = (arquivo: string) => readFileSync(arquivo, 'utf8');
const fontes = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .map((f) => join('src', f));

describe('garantias de segurança', () => {
  it('a CSP bloqueia tudo por padrão e não abre exceção inline, eval ou externa', () => {
    const csp = /Content-Security-Policy "([^"]+)" always;/.exec(ler('deploy/nginx.conf'))?.[1] ?? '';
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/unsafe-|https?:|\*|data:/);
  });

  it('o servidor só entrega arquivos (sem proxy para outro serviço)', () => {
    const diretivas = ler('deploy/nginx.conf').replace(/#.*$/gm, '');
    expect(diretivas).not.toMatch(/proxy_pass|fastcgi_pass|autoindex/);
  });

  it('o contêiner continua contido', () => {
    const compose = ler('compose.yaml').replace(/#.*$/gm, '');
    expect(compose).not.toMatch(/^\s*ports:/m);
    expect(compose).toContain('read_only: true');
    expect(compose).toContain('cap_drop: [ALL]');
    expect(compose).toContain('no-new-privileges:true');
    expect(compose).not.toMatch(/docker\.sock|privileged: true|network_mode/);
    expect(ler('Dockerfile')).toMatch(/^USER 101:101$/m);
  });

  it.each(fontes)('%s não injeta HTML, não executa texto e não chama terceiros', (arquivo) => {
    expect(ler(arquivo)).not.toMatch(/innerHTML|insertAdjacentHTML|\beval\(|new Function|https?:\/\//);
  });
});
