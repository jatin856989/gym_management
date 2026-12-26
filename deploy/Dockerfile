FROM node:22-slim
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --chown=node:node .next/standalone ./
COPY --chown=node:node .next/static ./.next/static
COPY --chown=node:node public ./public
COPY --chown=node:node node_modules/argon2 ./node_modules/argon2
COPY --chown=node:node node_modules/@phc ./node_modules/@phc
COPY --chown=node:node node_modules/node-gyp-build ./node_modules/node-gyp-build
COPY --chown=node:node dist ./dist
COPY --chown=node:node db ./db
USER node
CMD ["node", "server.js"]
