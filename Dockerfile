# Estágio 1: compila. Node, npm e código-fonte não vão para a imagem final.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
# Entra na versão do service worker: mudar a CSP publica uma versão nova.
COPY deploy/nginx.conf ./deploy/
RUN npx vite build

# Estágio 2: nginx servindo arquivos estáticos, como usuário comum (101).
FROM nginxinc/nginx-unprivileged:stable-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
COPY deploy/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist /srv
USER 101:101
# Direto no nginx, sem os scripts de inicialização da imagem.
ENTRYPOINT ["nginx", "-g", "daemon off;"]
