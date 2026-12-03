FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json ./

# Built only by the Jenkins 'Unit tests' stage: docker build --target test
FROM base AS test
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm test

FROM base AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/health || exit 1
CMD ["node", "src/server.js"]
