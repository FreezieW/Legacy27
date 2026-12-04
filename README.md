# LEGACY 27 — V1 Foundation
Node.js 22 + PostgreSQL, native ES modules. Fictional player and club names. Offline match uses fixed-step 3D world coordinates projected onto a Canvas 2D perspective (not a WebGL mesh renderer). Basic AI; no offside, fouls or realistic throw-ins yet. No online multiplayer or economy in V1.

## Run
npm install; set DATABASE_URL to a PostgreSQL connection URI; npm test; npm start. No local-storage fallback for accounts. GET /health checks PostgreSQL. Set NODE_ENV=production and use HTTPS. The pool replaces broken connections for later requests; no blind retries of writes. A failed response may be ambiguous after COMMIT; reload club to reconcile.

## Render
Blueprint in render.yaml links internal DB credentials without committing secrets. Keep package.json and public/news.json versions synchronized. Free database expires; production needs a durable database and automatic backups. scripts/backup.sh creates an atomic pg_dump when DATABASE_URL and BACKUP_DIR are configured; it does not schedule itself. Test restoration into an isolated database.

## Pre-release gates
Verify live DB, registration, login, account isolation, squad persistence after restart, DB outage and recovery, mobile and desktop touch/keyboard play, health check, and deploy logs. Automated fixture tests are not live DB tests.