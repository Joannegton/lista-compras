# Lista de Mercado

Monte a lista em casa; no mercado, informe quantidade e preço e veja o total antes do caixa. Lista compartilhada: quem abre o endereço vê e modifica a mesma lista, sincronizada pelo servidor (com cópia local para abrir offline).

**Estado:** veja as fases concluídas em [`docs/PLANO.md`](docs/PLANO.md).

## Rodar

Requer Node 24.

```sh
npm install
npm run dev
npm test
npm run build
npm run e2e   # na primeira vez: npx playwright install chromium
```

## Os agentes

Ficam em `.claude/agents/` e são chamados pelo Claude Code aberto nesta pasta.

| Agente | Faz | Edita código? |
|---|---|---|
| `dev` | Implementa uma fase, com testes | Sim |
| `revisor` | Confere aceite, cálculo e testes | Não |
| `seguranca` | Tenta quebrar as garantias do app e do deploy | Não |

Quem escreve não aprova o próprio trabalho: os revisores começam sem o contexto do dev e julgam só o código. "Não edita" é uma instrução somada à falta das ferramentas de edição; como eles têm Bash para rodar testes, não é um bloqueio técnico completo.

Para começar, abra o Claude Code nesta pasta e peça:

> Execute a Fase 1 do docs/PLANO.md seguindo o fluxo dos agentes do CLAUDE.md.

## Documentos

- [`docs/PLANO.md`](docs/PLANO.md): fluxo, decisões, dados, fases e critérios de aceite
- [`docs/SEGURANCA.md`](docs/SEGURANCA.md): ameaças, proteções e limites
- [`docs/DEPLOY.md`](docs/DEPLOY.md): publicação na VPS
