#!/bin/sh
set -e
mkdir -p /data/uploads
chown -R nextjs:nodejs /data
exec su-exec nextjs sh -c "node node_modules/prisma/build/index.js db push --accept-data-loss --skip-generate && node scripts/seed-admin.mjs && node server.js"
