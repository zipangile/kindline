import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, getUserFromToken } from '@/lib/local-auth';

export async function GET() {
  const cookieStore = await cookies();
  const user = await getUserFromToken(cookieStore.get(SESSION_COOKIE)?.value).catch(() => null);
  return NextResponse.json({ user });
}
