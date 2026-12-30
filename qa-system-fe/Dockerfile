# Spell QA (Railway): the Vite preview server IS the app server (file store, sign-in and license plugin),
# so the image keeps devDependencies (vite) and starts it. Do not set NODE_ENV=production before `npm ci`.
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV HOST=0.0.0.0
EXPOSE 8080
# Runs as root on purpose: a Railway volume mounted at /data is root-owned, and a non-root user could not write to it.
CMD ["sh", "-c", "npx vite preview --host 0.0.0.0 --port ${PORT:-8080}"]
