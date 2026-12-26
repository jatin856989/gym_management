#!/bin/bash
# Builds with capped CPU and memory, tries the release on staging, then updates production and rolls back if it isn't healthy.
set -euo pipefail
R=/opt/gym-app; TAG=$(date +%Y%m%d%H%M%S); cd $R
exec 9>$R/.lock; flock -n 9 || { echo "another deploy is running"; exit 1; }
# "deploy.sh --image TAG" releases an image that is already built, for example to go back by hand.
if [ "${1:-}" = --image ]; then TAG=$2; docker image inspect gym-app:$TAG >/dev/null; else
docker run --rm --name gym-app-build --cpus 1.5 --memory 3g -v $R/src:/w -v $R/npm-cache:/root/.npm -w /w -e NEXT_TELEMETRY_DISABLED=1 node:22-slim sh -c "npm ci --no-audit --no-fund --loglevel=error && npm run build && node scripts/bundle.mjs"
docker build -q -t gym-app:$TAG -f src/deploy/Dockerfile src
fi
# Every step is chained, so a failed backup or migration stops the release.
up() { # folder, image tag
  cd $R/$1 && cp $R/src/deploy/{compose.yml,haproxy.cfg,backup.sh} . && export TAG=$2 &&
  docker compose up -d --wait --wait-timeout 90 db redis &&
  docker compose run --rm --no-deps backup once &&
  docker compose run --rm --no-deps app node dist/migrate.mjs &&
  docker compose up -d --wait --wait-timeout 90 &&
  docker compose kill -s HUP lb && sleep 4 &&
  curl -fsS -m 10 "http://127.0.0.1:$(grep ^PORT_LOCAL= .env | cut -d= -f2)/api/health" && echo " $1 healthy on $2"
}
[ -n "${DRILL_SKIP_STAGING:-}" ] || ( up staging $TAG ) || { echo "staging failed, production was not touched"; (cd $R/staging && docker compose logs --tail 30 app; docker compose stop) || true; exit 1; }
(cd $R/staging && TAG=$TAG docker compose stop -t 5) || true
PREV=$(cat $R/current 2>/dev/null || true)
if ( up production $TAG ); then echo $TAG > $R/current; else echo "production failed"; if [ -n "$PREV" ]; then cd $R/production; TAG=$PREV docker compose up -d --wait --wait-timeout 90; echo "rolled back to $PREV"; fi; exit 1; fi
docker images gym-app --format '{{.Tag}}' | sort -r | tail -n +4 | while read -r t; do docker rmi "gym-app:$t" >/dev/null 2>&1 || true; done
echo "deployed $TAG"
