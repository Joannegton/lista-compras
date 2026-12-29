# Lista de Mercado: guia para o Claude

App web para montar a lista em casa e, no mercado, informar quantidade e preço para saber o total. Projeto de estudo sobre agentes. Preact + TypeScript + Vite, servido como arquivos estáticos por um nginx em contêiner, publicado por um túnel do Cloudflare.

- Plano e critérios de aceite: `docs/PLANO.md`
- Garantias de segurança: `docs/SEGURANCA.md`
- Publicação: `docs/DEPLOY.md`

## Comandos

- `npm run dev`: desenvolvimento
- `npm test`: Vitest
- `npm run build`: typecheck e build para `dist/`
- `npm run e2e`: Playwright contra o build, com a CSP de produção (na primeira vez, `npx playwright install chromium`)

Uma mudança só está pronta com `npm test` e `npm run build` passando; se mexer em tela, `npm run e2e` também.

## Fluxo com os agentes

A conversa principal coordena; os agentes não chamam uns aos outros.

1. **dev** implementa uma fase do plano.
2. **revisor** confere. Se a fase mexer em importação, armazenamento, service worker, dependência ou deploy, **seguranca** roda em paralelo com ele.
3. Achados que são bug voltam ao **dev**, e quem achou confere a correção. No máximo 2 voltas; depois disso, decida com o usuário.
4. Marque a fase como concluída em `docs/PLANO.md` e pare. A próxima fase só começa quando o usuário pedir.

Ao chamar um agente, diga a fase e os arquivos. Ao revisor e ao seguranca, não passe sua opinião sobre o código.

## Camadas

- `src/domain/`: regras puras (dinheiro, quantidade, lista). Sem DOM, sem armazenamento, sem relógio.
- `src/data/`: salvar, ler, exportar e importar. Usa `domain`.
- `src/ui/`: telas Preact. Ninguém importa `ui`.
- `src/sw/`: service worker (cache dos arquivos do app e atualização). Não importa `ui`.

## Regras invioláveis

- **Backend só o da lista compartilhada** (`server/`, decisão do usuário em 2026-12-28): sem login, analytics ou chamada a terceiros. Chave opcional via `LISTA_TOKEN`.
- **Dinheiro em centavos inteiros; quantidade em milésimos inteiros** (1,250 kg = 1250). Nunca guarde nem some reais em ponto flutuante.
- Subtotal arredondado por item, meio para cima. Total é a soma dos subtotais.
- Sem `innerHTML`, `dangerouslySetInnerHTML`, `eval`, script ou estilo inline. A CSP não ganha exceção.
- Todo dado que entra (importação, `localStorage`) é validado em `src/data/`.
- Não afrouxe o `compose.yaml`, o `Dockerfile` nem `tests/seguranca.test.ts` para algo funcionar.

## Estilo

- TypeScript estrito, sem `any`. Nomes do domínio em português.
- Interface em português do Brasil, textos curtos, pensada para uma mão no celular.
- Não faça commit sem o usuário pedir.
