# Stage 1: Build React + Vite + Three.js frontend
FROM node:22-alpine AS client-builder
WORKDIR /app/client

COPY client/package.json client/package-lock.json ./
RUN npm ci

COPY client/ ./
RUN npm run build

# Stage 2: Install production server dependencies
FROM node:22-alpine AS server-deps
WORKDIR /app/server

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

# Stage 3: Minimal production runtime serving API + built SPA
FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=5000

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=server-deps /app/server/node_modules ./server/node_modules
COPY server/ ./server/
COPY client/src/i18n ./client/src/i18n
COPY --from=client-builder /app/client/dist ./client/dist

RUN mkdir -p /app/server/.cache/tts && chown -R appuser:appgroup /app

USER appuser
WORKDIR /app/server

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-5000}/api/health" || exit 1

CMD ["node", "index.js"]
