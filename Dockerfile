# Looktag production image — a Node server, not a vendor-specific function.
# Any host that runs containers works (Fly, Railway, a VPS, Kubernetes).
#
#   docker build -t looktag .
#   docker run -p 8080:8080 -e APP_URL=https://your.domain looktag
#
# Optional env:
#   DATABASE_URL  Postgres (Neon, RDS, …). Unset → embedded PGLite.
#   APP_URL       Public origin for share / canonical links.
#   NITRO_PRESET  Override at build time; this image always builds node-server.
#   OTEL_EXPORTER_OTLP_ENDPOINT  Traces / metrics / logs collector.
#   OTEL_EXPORTER_OTLP_HEADERS   Collector headers, including Authorization.
#   VITE_POSTHOG_KEY  Build arg only. Vite inlines it. Leave unset to ship with no key.

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci
COPY . .
# Declared with no default so the image never bakes a key that is not passed in.
ARG VITE_POSTHOG_KEY
ENV VITE_POSTHOG_KEY=$VITE_POSTHOG_KEY
ENV NITRO_PRESET=node-server
RUN npm run build
# Fail the image build (not the first upload) if .output cannot load a server
# package on its own, e.g. the S3 SDK for STORAGE_PROVIDER=s3.
RUN node scripts/check-server-output.mjs

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
ENV NITRO_HOST=0.0.0.0
ENV NITRO_PORT=8080
COPY --from=build /app/.output /app/.output
COPY --from=build /app/fonts /app/fonts
COPY --from=build /app/package.json /app/package.json
EXPOSE 8080
CMD ["node", ".output/server/index.mjs"]
