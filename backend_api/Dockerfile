# syntax=docker/dockerfile:1
FROM node:22-alpine AS deps
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM deps AS build
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY src/config/localPostgres.js ./src/config/localPostgres.js
# La generación del cliente no necesita conectarse a PostgreSQL.
RUN ./node_modules/.bin/prisma generate

FROM node:22-alpine AS runtime
WORKDIR /app
RUN apk add --no-cache ca-certificates openssl tini qpdf
ENV NODE_ENV=production PORT=5000 PDF_VALIDATION_MODE=qpdf
COPY --from=build /app/node_modules ./node_modules
COPY package.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY src ./src
COPY contracts ./contracts
COPY scripts ./scripts
RUN mkdir -p /data/cvs /data/rosters /data/journal && chown -R node:node /data
USER node
EXPOSE 5000
HEALTHCHECK --interval=15s --timeout=10s --start-period=20s --retries=5 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-5000}/api/ready" || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
# Ejecutar las migraciones por separado con el rol de migración.
CMD ["node", "src/index.js"]
