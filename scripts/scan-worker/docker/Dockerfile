FROM node:24-alpine
WORKDIR /worker
COPY --chmod=0444 scripts/scan-worker/worker.mjs scripts/scan-worker/clamd.mjs scripts/scan-worker/health.mjs ./
COPY --chmod=0444 scripts/scan-worker/docker/healthcheck.mjs ./
USER node
CMD ["node", "worker.mjs"]
