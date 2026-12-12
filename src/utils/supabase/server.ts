/**
 * Local replacement for the Supabase server client.
 * Same interface the app already uses (auth.getUser / signInWithPassword /
 * signUp / signOut, storage.from().upload/getPublicUrl), backed by the
 * local SQLite database and filesystem. No external services.
 */
import { cookies } from 'next/headers';
import fs from 'fs';
import path from 'path';
import prisma from '@/lib/prisma';
import {
  SESSION_COOKIE,
  createSessionToken,
  getUserFromToken,
  hashPassword,
  sessionCookieOptions,
  toLocalUser,
  verifyPassword,
} from '@/lib/local-auth';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');

export async function createClient() {
  const cookieStore = await cookies();

  return {
    auth: {
      async getUser() {
        const token = cookieStore.get(SESSION_COOKIE)?.value;
        const user = await getUserFromToken(token).catch(() => null);
        return { data: { user }, error: user ? null : { message: 'Not signed in' } };
      },

      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const dbUser = await prisma.user.findUnique({
          where: { email: email.trim().toLowerCase() },
        });
        if (!dbUser || !verifyPassword(password, dbUser.passwordHash)) {
          return { data: { user: null }, error: { message: 'Invalid login credentials' } };
        }
        const user = toLocalUser(dbUser);
        cookieStore.set(SESSION_COOKIE, createSessionToken(user), sessionCookieOptions);
        return { data: { user }, error: null };
      },

      async signUp({
        email,
        password,
        options,
      }: {
        email: string;
        password: string;
        options?: { data?: Record<string, string | undefined> };
      }) {
        const normalized = email.trim().toLowerCase();
        const existing = await prisma.user.findUnique({ where: { email: normalized } });
        if (existing) {
          return { data: { user: null }, error: { message: 'User already registered' } };
        }
        const meta = options?.data || {};
        const role =
          meta.role === 'volunteer' ? 'VOLUNTEER' : meta.role === 'org_admin' ? 'ORG_ADMIN' : 'DONOR';
        const dbUser = await prisma.user.create({
          data: {
            email: normalized,
            name: meta.name || null,
            role,
            passwordHash: hashPassword(password),
          },
        });
        const user = toLocalUser(dbUser);
        cookieStore.set(SESSION_COOKIE, createSessionToken(user), sessionCookieOptions);
        return { data: { user }, error: null };
      },

      async signOut() {
        cookieStore.set(SESSION_COOKIE, '', { ...sessionCookieOptions, maxAge: 0 });
        return { error: null };
      },

      async exchangeCodeForSession() {
        return { data: { user: null }, error: { message: 'Email confirmation links are not used.' } };
      },
    },

    storage: {
      from(bucket: string) {
        return {
          async upload(filePath: string, file: File) {
            try {
              const dest = path.join(DATA_DIR, 'uploads', bucket, filePath);
              fs.mkdirSync(path.dirname(dest), { recursive: true });
              fs.writeFileSync(dest, Buffer.from(await file.arrayBuffer()));
              return { data: { path: filePath }, error: null };
            } catch (e) {
              return { data: null, error: { message: e instanceof Error ? e.message : 'Upload failed' } };
            }
          },
          getPublicUrl(filePath: string) {
            return { data: { publicUrl: `/uploads/${bucket}/${filePath}` } };
          },
        };
      },
    },
  };
}
