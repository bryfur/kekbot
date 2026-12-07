# KEKBot: Discord bot + kekguild.com (server in src/, site in web/).
# The base image is pinned by digest so that Dependabot proposes its updates like any other.
FROM node:26-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts ./
COPY src ./src
COPY web ./web
COPY scripts ./scripts
# /data is made here because the final image has no shell to make it with.
RUN npm run build && npm prune --omit=dev && mkdir /data

# The image that runs: Google's distroless Node 26 (Debian 13). It holds Node and
# the libraries it needs and nothing else: no shell, no package manager.
FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:856db4bb580bcae43603aeba041fb63ed778add6d65a48a09dcdf6005a271b2c
ENV NODE_ENV=production DATABASE_FILE=/data/kekbot.db
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY scripts/import-mongo.mjs ./scripts/
# The SQLite database lives in /data: mount a volume there. User 1000 is the
# owner of the existing volume (it was "node" in the previous base image).
COPY --from=build --chown=1000:1000 /data /data
VOLUME /data
USER 1000:1000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3000/healthz').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# the base image's entrypoint is node
CMD ["dist/KEKBot.js"]
