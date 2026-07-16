FROM mcr.microsoft.com/playwright:v1.61.1-noble AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM mcr.microsoft.com/playwright:v1.61.1-noble AS runtime

ENV NODE_ENV=production
ENV CRAWLER_OUTPUT_DIRECTORY=/app/data/output
ENV CRAWLER_LOG_PATH=/app/evidence/execution.log
ENV CRAWLER_EVIDENCE_DIRECTORY=/app/evidence/errors
ENV CRAWLER_DATABASE_PATH=/app/data/crawler.sqlite
ENV CRAWLER_BROWSER=firefox
ENV CRAWLER_HEADLESS=true
ENV CRAWLER_CONCURRENCY=1
ENV CRAWLER_MAX_STARTS=1
ENV CRAWLER_INTERVAL_MS=4000
ENV CRAWLER_STALE_AFTER_MS=300000
ENV CRAWLER_NAVIGATION_TIMEOUT_MS=15000
ENV CRAWLER_RESPONSE_TIMEOUT_MS=8000
ENV CRAWLER_MAX_ATTEMPTS=2
ENV BLOCK_STRATEGY=pause
ENV BLOCK_COOLDOWN_HOURS=1
ENV BLOCK_MAX_CYCLES=12
ENV RUN_BUDGET_HOURS=20

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build --chown=pwuser:pwuser /app/dist ./dist
COPY --chown=pwuser:pwuser database ./database

RUN mkdir -p /app/input /app/data/output /app/evidence/errors \
  && chown -R pwuser:pwuser /app/input /app/data /app/evidence

USER pwuser

ENTRYPOINT ["node", "--disable-warning=ExperimentalWarning"]
CMD ["dist/cli/crawl-supervised.js", "/app/input/input.xlsx"]
