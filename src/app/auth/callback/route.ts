import { NextResponse } from 'next/server';

// Local auth has no email-confirmation callback; send users to the dashboard.
export async function GET(request: Request) {
  const { origin } = new URL(request.url);
  return NextResponse.redirect(`${origin}/dashboard`);
}
