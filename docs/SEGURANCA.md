# Segurança

Objetivo principal: **o app não pode ser o caminho para comprometer a VPS**.

## Por que não ter login é seguro aqui

O endereço é público e a lista é compartilhada (decisão do usuário, 2026-12-28): sem `LISTA_TOKEN`, quem abrir vê e modifica a mesma lista. A API (`server/`) só aceita a lista validada (máx. 300 itens, corpo até 128k), guarda um JSON em volume próprio e roda contida como o nginx, numa rede interna só com ele. Com `LISTA_TOKEN` definido na VPS, a API exige a chave (`?chave=` uma vez por aparelho).

## Garantias

| Ameaça | Proteção |
|---|---|
| Invadir a VPS pelo app | Só arquivos estáticos; nenhum código nosso executa no servidor |
| Falha no próprio nginx | Usuário comum, sem capabilities, `no-new-privileges`, disco só leitura, sem pasta do host nem `docker.sock` |
| Acesso direto pelo IP da VPS | Nenhuma porta publicada; a única entrada é o túnel do Cloudflare |
| Consumir os recursos da VPS | 64 MB sem swap, meia CPU, 50 processos, tempo limite de conexão e logs com rotação |
| Script injetado no caminho, pelo Cloudflare | `no-transform` nas respostas e a CSP |
| Script injetado por nome de item ou link | Preact escapa o texto; CSP sem inline, `eval` ou origem externa |
| Lista importada maliciosa | Limite de tamanho, validação e confirmação (Fase 3) |
| Cópia offline guardar o que não deve | O service worker só guarda os arquivos do próprio build, conferidos por SHA-256 (no HTML, pelas tags de script e estilo); nada em tempo de execução, e a lista não passa por ele |
| Dependência comprometida | Uma única dependência de runtime, lockfile, `--ignore-scripts`, imagens fixadas por digest |

`tests/seguranca.test.ts` trava as principais garantias.

## O que isto não cobre

- **O resto da VPS.** SSH, firewall, atualizações e outros serviços são responsabilidade de quem a administra. O mínimo está em `docs/DEPLOY.md`.
- **A rede `backend` é compartilhada.** Se o nginx fosse comprometido, ele poderia tentar conexões com os outros contêineres dessa rede, como um banco. Por isso eles precisam ter senha própria. Uma rede só para o app e o `cloudflared` eliminaria esse caminho.
- **Ataque de negação de serviço em volume.** O Cloudflare absorve boa parte e os limites protegem os outros serviços da máquina, mas o site pode cair.
- **A conta do Cloudflare.** Quem a controla controla o que o domínio entrega: use verificação em duas etapas. O Cloudflare também vê os acessos, mas não a lista: ela só sai do aparelho quando a pessoa a envia, e a parte depois do `#` não vai ao servidor.
- **Quem usa o aparelho desbloqueado** vê a lista: ela não é cifrada.
- **Histórico do navegador.** O app tira a lista da barra de endereço, mas o link pode ficar no histórico (e na sincronização do histórico) de quem o abre. O código colado em "Receber lista" não deixa esse rastro.
- Digest fixo não se atualiza sozinho: veja "Manutenção" em `docs/DEPLOY.md`.
