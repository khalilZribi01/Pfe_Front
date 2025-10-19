# ---- Build (Node 18 / Debian) ----
FROM node:18-bullseye-slim AS build
WORKDIR /app

# 1) Manifests d'abord pour profiter du cache
COPY package*.json ./

# 2) Installer les deps (inclure les optional pour Rollup/Esbuild)
RUN npm ci --include=optional

# 3) Copier le code et builder (Vite -> dist/)
COPY . .
RUN npm run build

# ---- Serve (Nginx) ----
FROM nginx:alpine

# 4) Conf Nginx (SPA + proxy /api)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# 5) Copier le build Vite -> dossier servi par Nginx
COPY --from=build /app/dist/ /usr/share/nginx/html/

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
