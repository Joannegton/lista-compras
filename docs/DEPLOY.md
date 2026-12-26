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
- Deixe desligados neste hostname os recursos que injetam script na página (Rocket Loader, ofuscação de e-mail, Web Analytics automático). A CSP os bloqueia de propósito.
- Opcional: o **Cloudflare Access** restringe quem abre o endereço, sem mudar o app. Não é necessário para proteger dados, porque não há nenhum no servidor.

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
- **Todo mês:** `npm audit` no seu computador, troca dos digests do `Dockerfile` pelos atuais (`docker buildx imagetools inspect nginxinc/nginx-unprivileged:stable-alpine`) e novo build.
- **Voltar atrás:** `git checkout <commit anterior>` e suba de novo. As listas estão nos aparelhos e não são afetadas.
- **Backup:** não há dado no servidor.
