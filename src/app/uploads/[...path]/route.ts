import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const MIME: Record<string, string> = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
};

export async function GET(_req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  const file = path.normalize(path.join(DATA_DIR, 'uploads', ...segments));
  if (!file.startsWith(path.join(DATA_DIR, 'uploads'))) {
    return new NextResponse('Forbidden', { status: 403 });
  }
  try {
    const data = fs.readFileSync(file);
    return new NextResponse(data, {
      headers: {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'public, max-age=2592000, immutable',
      },
    });
  } catch {
    return new NextResponse('Not found', { status: 404 });
  }
}
