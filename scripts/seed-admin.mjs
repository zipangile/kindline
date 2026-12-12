// Seeds the first admin from ADMIN_EMAIL / ADMIN_PASSWORD env vars (idempotent).
import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';

const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || '';
if (!email || !password) {
  console.log('[seed-admin] ADMIN_EMAIL/ADMIN_PASSWORD not set, skipping');
  process.exit(0);
}
const prisma = new PrismaClient();
const salt = crypto.randomBytes(16).toString('hex');
const passwordHash = `scrypt:${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;

await prisma.managedAdmin.upsert({
  where: { email },
  update: { role: 'SUPER_ADMIN' },
  create: { email, name: 'Administrator', role: 'SUPER_ADMIN' },
});
const existing = await prisma.user.findUnique({ where: { email } });
if (!existing) {
  await prisma.user.create({
    data: { email, name: 'Administrator', role: 'SUPERADMIN', passwordHash },
  });
  console.log(`[seed-admin] admin user created for ${email}`);
} else {
  console.log(`[seed-admin] admin user already exists for ${email}`);
}
await prisma.$disconnect();
