# Publicar na VPS com o túnel do Cloudflare

Precisa de Docker com Compose v2, da rede Docker `backend` e do `cloudflared` já funcionando em contêiner. O app não usa domínio, certificado, `.env` nem segredo.

```
celular → Cloudflare (HTTPS) → contêiner cloudflared → rede backend → contêiner do app
```

Nenhuma porta é aberta na VPS, nem em `127.0.0.1`.

## 1. Conferir a rede

```sh
docker network inspect backend --format '{{range .Containers}}{{.Name}} {{end}}'
```

O contêiner do `cloudflared` precisa aparecer. Se não aparecer, acrescente a rede no compose dele, mantendo as que já usa:

```yaml
services:
  cloudflared:
    networks: [default, backend]

networks:
  backend:
    external: true
```

Depois de editar, rode `docker compose up -d` na pasta do cloudflared e repita o `inspect`. Se o cloudflared foi criado com `docker run`, use `docker network connect backend <contêiner>`.

Se a rede tiver outro nome (o Compose costuma criar `projeto_backend`; veja em `docker network ls`), informe-o no `compose.yaml` do app, com `name: projeto_backend` ao lado de `external: true`.

## 2. Subir e ligar ao túnel

```sh
docker compose up -d --build
```

Crie o hostname (ex.: `lista.seudominio.com.br`) apontando para o serviço `http://lista-mercado:8080`: no painel, em hostname público do túnel, ou no `config.yml`, antes da regra final `http_status:404`.

### Se o cloudflared está instalado direto na VPS

Fora do Docker ele não enxerga o nome do contêiner. Crie um `compose.override.yaml` na VPS (o Git o ignora), suba de novo e use `http://127.0.0.1:8088` como serviço:

```yaml
services:
  web:
    ports: ["127.0.0.1:8088:8080"]
```

Não tire o `127.0.0.1`: sem ele o Docker abre a porta para fora, por cima do ufw.

## 3. Ajustes no Cloudflare

- Ative **Always Use HTTPS**: sem HTTPS o app não instala nem abre offline.
- Deixe desligados neste hostname os recursos que injetam script na página (Rocket Loader, ofuscação de e-mail, Web Analytics automático) ou recomprimem imagens (Polish), e não troque o `Cache-Control` por regra: com um arquivo alterado, a versão nova do app não instala. O `no-transform` que o nginx envia pede ao Cloudflare que não mexa no conteúdo, mas não conte só com ele: a CSP barra script de outro domínio, não os que o Cloudflare serve pelo seu próprio endereço nem a recompressão de imagem.
- Não ponha **Cloudflare Access** na frente deste app: com a sessão expirada o `sw.js` é bloqueado e o aparelho fica preso na versão antiga sem avisar.

## 4. Conferir

```sh
docker compose ps                                  # nenhuma porta publicada (só "8080/tcp")
curl -I https://SEU_SUBDOMINIO/                    # 200, com Content-Security-Policy
curl -X POST -o /dev/null -w '%{http_code}\n' https://SEU_SUBDOMINIO/   # 405
```

## Cuidados com a VPS

- SSH só com chave, sem senha e sem login de root. Teste o novo acesso antes de fechar a sessão atual.
- Atualizações automáticas de segurança (`unattended-upgrades` no Debian e no Ubuntu).
- O token do túnel é um segredo: fora do repositório.

## Manutenção

- **Atualizar o app:** `git pull` e `docker compose up -d --build`.
- **Como a versão nova chega:** o aparelho a procura ao abrir o app e mostra "Versão nova disponível"; ela entra ao tocar em "Atualizar" ou depois de fechar todas as janelas do app (o que vale também se a versão antiga estiver com defeito). Não crie no Cloudflare regra de cache para a página nem para o `sw.js`.
- **Todo mês:** `npm audit` no seu computador, troca dos digests do `Dockerfile` pelos atuais (`docker buildx imagetools inspect node:24-alpine` e `docker buildx imagetools inspect nginxinc/nginx-unprivileged:stable-alpine`) e novo build.
- **Voltar atrás:** `git checkout <commit anterior>` e suba de novo. As listas estão nos aparelhos e não são afetadas. Nunca volte a uma versão sem `sw.js` (anterior à Fase 4): o service worker já instalado continuaria servindo a versão que está no aparelho.
- **Backup:** a lista comum fica no volume `dados` do serviço `api` (`/dados/lista.json`); inclua o volume no backup da VPS. Na primeira subida, a lista nasce com os 25 itens da rave.
- **Chave (opcional):** sem `LISTA_TOKEN`, quem tem o endereço vê e modifica a lista. Para exigir chave, defina `LISTA_TOKEN` num `compose.override.yaml` na VPS e abra o app uma vez com `?chave=VALOR` em cada aparelho (a chave fica guardada e sai da barra).
