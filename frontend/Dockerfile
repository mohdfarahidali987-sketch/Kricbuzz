FROM node:22-slim

WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./

ARG API_PROXY_TARGET=http://backend:3000
ENV API_PROXY_TARGET=$API_PROXY_TARGET
ARG NEXT_PUBLIC_WS_URL=
ENV NEXT_PUBLIC_WS_URL=$NEXT_PUBLIC_WS_URL

RUN npm run build

EXPOSE 3001

CMD ["npm", "run", "start"]
