FROM node:26.15.1-bookworm-slim AS base
WORKDIR /app

# The old validator preview needs no dependencies.
FROM base AS preview
COPY package.json tsconfig.json ./
COPY packages/ packages/
COPY preview/ preview/
USER node
CMD ["node", "preview/server.mjs"]

FROM base AS manifests
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/yard/package.json packages/yard/

# All dependencies and sources: development servers, migrations, tests and builds.
FROM manifests AS dev
# The Prisma schema engine detects the OpenSSL version.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
RUN npm ci
COPY --chown=node:node . .
RUN npm run generate -w @spgs/api && chown -R node:node apps packages
ENV NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1
USER node

FROM dev AS api-build
RUN npm run build -w @spgs/api

# The Prisma command line tool is an optional peer of its client. Migrations run in the dev image, so it stays out.
FROM manifests AS api-modules
RUN npm ci --omit=dev --omit=optional --omit=peer --workspace @spgs/api --workspace @spgs/shared --workspace @spgs/yard

# Package managers are not needed at run time, and their own dependencies regularly have vulnerabilities.
FROM base AS runtime
RUN rm -rf /usr/local/lib/node_modules /opt/yarn-* /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
  /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production

FROM runtime AS api
COPY --from=api-modules /app/ ./
COPY packages/ packages/
COPY --from=api-build /app/apps/api/dist apps/api/dist
USER node
CMD ["node", "apps/api/dist/src/main.js"]

FROM dev AS web-build
# Next.js writes rewrite targets into the build, so the API address is fixed here.
ARG API_URL=http://api:3001
ENV API_URL=$API_URL
RUN npm run build -w @spgs/web && mkdir -p apps/web/public

FROM runtime AS web
ENV NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3080
COPY --from=web-build /app/apps/web/.next/standalone ./
COPY --from=web-build /app/apps/web/.next/static apps/web/.next/static
COPY --from=web-build /app/apps/web/public apps/web/public
USER node
CMD ["node", "apps/web/server.js"]
