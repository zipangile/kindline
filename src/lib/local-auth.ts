/**
 * Local authentication — replaces Supabase Auth.
 * Users live in the Prisma `User` table (SQLite), passwords hashed with
 * scrypt, sessions are HMAC-signed cookies. No external services.
 */
import crypto from 'crypto';
import prisma from '@/lib/prisma';

export const SESSION_COOKIE = 'kindline_session';
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-only-change-me';
const SESSION_DAYS = 30;

export type LocalUser = {
  id: string;
  email: string;
  email_confirmed_at: string;
  app_metadata: { role?: string };
  user_metadata: { name?: string; role?: string };
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored || !stored.startsWith('scrypt:')) return false;
  const [, salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
}

export function createSessionToken(user: { id: string; email: string }): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: user.id, email: user.email, exp: Date.now() + SESSION_DAYS * 864e5 })
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function parseSessionToken(token: string | undefined | null): { uid: string; email: string } | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.uid || data.exp < Date.now()) return null;
    return { uid: data.uid, email: data.email };
  } catch {
    return null;
  }
}

export function toLocalUser(dbUser: {
  id: string;
  supabaseUserId: string;
  email: string;
  name?: string | null;
  role: string;
  createdAt: Date;
}): LocalUser {
  return {
    // supabaseUserId is kept as the stable external id used across the app
    id: dbUser.supabaseUserId,
    email: dbUser.email,
    email_confirmed_at: dbUser.createdAt.toISOString(),
    app_metadata: {},
    user_metadata: { name: dbUser.name || undefined, role: dbUser.role.toLowerCase() },
  };
}

export async function getUserFromToken(token: string | undefined | null): Promise<LocalUser | null> {
  const session = parseSessionToken(token);
  if (!session) return null;
  const dbUser = await prisma.user.findUnique({ where: { supabaseUserId: session.uid } });
  return dbUser ? toLocalUser(dbUser) : null;
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_DAYS * 86400,
  secure: process.env.NODE_ENV === 'production',
};
