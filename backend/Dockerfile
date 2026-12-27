FROM node:22-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY db/package.json db/package-lock.json ./db/
RUN cd db && npm ci

COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci

COPY db/prisma ./db/prisma
COPY db/prisma.config.ts ./db/prisma.config.ts
RUN cd db && DATABASE_URL="postgresql://postgres:postgres@localhost:5432/krikbuzz" npx prisma generate

COPY backend/tsconfig.json ./backend/tsconfig.json
COPY backend/src ./backend/src
RUN cd backend && npm run build

WORKDIR /app/backend
EXPOSE 3000

CMD ["node", "dist/index.js"]
