#!/usr/bin/env bash
# Builds, seeds a fresh temp DB plus an empty one, starts two servers, runs the acceptance script, stops the servers.
# Usage: runs/poc-a/run-1/qa/run.sh   (from the repo root)
set -u
QA="$(cd "$(dirname "$0")" && pwd)"; APP="$QA/../app"; T="$(mktemp -d)"
P1=${P1:-4850}; P2=${P2:-4851}
(cd "$APP" && npm run build >/dev/null && DB_PATH="$T/seed.db" npm run seed >/dev/null)
(cd "$APP" && PORT=$P1 DB_PATH="$T/seed.db" node server/dist/index.js >"$T/s1.log" 2>&1 & echo $! >"$T/p1")
(cd "$APP" && PORT=$P2 DB_PATH="$T/empty.db" node server/dist/index.js >"$T/s2.log" 2>&1 & echo $! >"$T/p2")
sleep 2
for port in $P1 $P2; do curl -s localhost:$port/api/health >/dev/null || { echo "server on $port not up"; cat "$T/s1.log"; exit 3; }; done
node "$QA/collisions.mjs" http://localhost:$P1; RC0=$?
node "$QA/acceptance.mjs" http://localhost:$P1 http://localhost:$P2; RC=$?
[ $RC0 -ne 0 ] && RC=$RC0
for port in $P1 $P2; do
  pid=$(netstat -ano 2>/dev/null | grep ":$port " | grep LISTEN | awk '{print $5}' | head -1)
  if [ -n "$pid" ]; then taskkill //PID "$pid" //F >/dev/null 2>&1 || kill "$pid" 2>/dev/null; fi
done
exit $RC
