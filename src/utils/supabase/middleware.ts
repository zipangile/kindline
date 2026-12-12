/**
 * Local session middleware — replaces Supabase session refresh.
 * Verifies the HMAC-signed session cookie (Web Crypto, edge-compatible)
 * and redirects unauthenticated users away from protected routes,
 * with the same public-path list as before.
 */
import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE = 'kindline_session';

async function hasValidSession(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  try {
    const secret = process.env.SESSION_SECRET || 'dev-only-change-me';
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
    const expected = Buffer.from(mac).toString('base64url');
    if (sig !== expected) return false;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return !!data.uid && data.exp > Date.now();
  } catch {
    return false;
  }
}

const PUBLIC_PREFIXES = [
  '/login', '/signup', '/auth', '/programmes', '/about', '/contact',
  '/impact', '/news', '/blog', '/get-involved', '/volunteer',
  '/webhooks', '/api', '/_next', '/uploads',
];

export async function updateSession(request: NextRequest) {
  const user = await hasValidSession(request);
  const pathname = request.nextUrl.pathname;

  if (!user && pathname !== '/' && !PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  return NextResponse.next({ request });
}
