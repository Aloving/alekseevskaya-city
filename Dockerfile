FROM node:22-alpine

WORKDIR /app

# Install minimal runtime dependencies (only pg)
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev

# Copy backend server, SQL schema, standalone seed data, and compiled Angular beta bundle
COPY prisma/init.sql ./prisma/init.sql
COPY server/src ./server/src
COPY dist/alekseevskaya-city/browser ./dist/alekseevskaya-city/browser

ENV NODE_ENV=production
ENV API_HOST=0.0.0.0
ENV API_PORT=5020
ENV STATIC_DIR=/app/dist/alekseevskaya-city/browser
ENV AUTO_SEED=1

EXPOSE 5020

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:5020/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/src/index.mjs"]
