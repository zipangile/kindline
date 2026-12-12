#!/bin/sh
set -e
mkdir -p /data/uploads
chown -R nextjs:nodejs /data
exec su-exec nextjs sh -c "npx prisma db push --accept-data-loss --skip-generate && node scripts/seed-admin.mjs && node server.js"
