import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ler = (arquivo: string) => readFileSync(arquivo, 'utf8');
const fontes = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .map((f) => join('src', f));

// Comentários não contam, para as regras poderem ser citadas neles.
const PROIBIDO =
  /innerHTML|outerHTML|insertAdjacentHTML|document\.write|srcdoc|\beval\(|new Function|https?:\/\/|["'`]\/\/[\w-]|url\(\s*\/\//i;

const semComentarios = (texto: string) =>
  texto
    .replace(/^\s*#.*$/gm, '')
    .replace(/\n{2,}/g, '\n')
    .trim();

/**
 * Cópia exata do compose.yaml, sem comentários. De propósito: abrir porta, montar volume, dar capability ou afrouxar
 * limite tem que ser uma decisão, com este texto alterado junto.
 */
const COMPOSE_APROVADO = `
name: lista-mercado
services:
  web:
    build: .
    image: lista-mercado:local
    restart: unless-stopped
    networks:
      backend:
        aliases: [lista-mercado]
      interna:
    read_only: true
    tmpfs:
      - /tmp:noexec,nosuid,size=16m,mode=1777
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 64m
    memswap_limit: 64m
    cpus: 0.5
    pids_limit: 50
    logging:
      driver: json-file
      options:
        max-size: "5m"
        max-file: "2"
  api:
    build: ./server
    image: lista-mercado-api:local
    restart: unless-stopped
    networks: [interna]
    environment:
      LISTA_TOKEN: "\${LISTA_TOKEN:-}"
    volumes:
      - dados:/dados
    read_only: true
    tmpfs:
      - /tmp:noexec,nosuid,size=16m,mode=1777
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 64m
    memswap_limit: 64m
    cpus: 0.5
    pids_limit: 50
    logging:
      driver: json-file
      options:
        max-size: "5m"
        max-file: "2"
networks:
  backend:
    external: true
  interna:
volumes:
  dados:
`.trim();

describe('garantias de segurança', () => {
  it.each([
    'el.innerHTML = x',
    '<div dangerouslySetInnerHTML={x} />',
    'el.outerHTML = x',
    'document.write(x)',
    '<iframe srcDoc={x} />',
    "fetch('//exemplo.com/x')",
    'background: url(//exemplo.com/a.png)',
  ])('a regra de código pega %j', (trecho) => {
    expect(trecho).toMatch(PROIBIDO);
  });

  it('o contêiner continua exatamente como aprovado', () => {
    expect(semComentarios(ler('compose.yaml'))).toBe(COMPOSE_APROVADO);
  });

  it('a imagem é fixada por digest, instala sem scripts e termina sem root', () => {
    const linhas = semComentarios(ler('Dockerfile')).split('\n');
    const imagens = linhas.filter((l) => /^from /i.test(l));
    expect(imagens).toHaveLength(2);
    for (const imagem of imagens) expect(imagem).toMatch(/@sha256:[0-9a-f]{64}( AS \w+)?$/);
    expect(linhas.filter((l) => /\bnpm\b/.test(l))).toEqual(['RUN npm ci --ignore-scripts']);
    expect(linhas.filter((l) => /^user /i.test(l)).at(-1)).toBe('USER 101:101');
  });

  it('a CSP bloqueia tudo por padrão e não abre exceção inline, eval ou externa', () => {
    const csp = /Content-Security-Policy "([^"]+)" always;/.exec(ler('deploy/nginx.conf'))?.[1] ?? '';
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/unsafe-|https?:|\*|data:/);
  });

  it('o nginx só faz proxy de /api/ para a api interna', () => {
    const diretivas = ler('deploy/nginx.conf').replace(/#.*$/gm, '');
    expect(diretivas.match(/proxy_pass[^;]+;/g)).toEqual(['proxy_pass http://api:8081;']);
    expect(diretivas).not.toMatch(/fastcgi_pass|autoindex/);
  });

  it.each([...fontes, 'index.html'])('%s não injeta HTML, não executa texto e não chama terceiros', (arquivo) => {
    expect(ler(arquivo)).not.toMatch(PROIBIDO);
  });
});
