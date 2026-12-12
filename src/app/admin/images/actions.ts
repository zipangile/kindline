'use server';

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { checkAdmin } from '@/lib/auth-utils';
import { SECURITY_LIMITS } from '@/lib/security';

export async function updateSiteImage(key: string, url: string, alt?: string) {
  await checkAdmin('CONTENT_EDITOR');

  // Security: Input validation and length limits
  if (url.length > SECURITY_LIMITS.URL) throw new Error('URL is too long');
  if (alt && alt.length > SECURITY_LIMITS.DESCRIPTION) throw new Error('Description is too long');

  // Security: Validate URL format (relative or https)
  if (!url.startsWith('/') && !url.startsWith('https://')) {
    throw new Error('Image URL must be a relative path starting with / or an absolute https:// link');
  }

  await prisma.siteImage.upsert({
    where: { key },
    update: { url, alt },
    create: { key, url, alt },
  });

  revalidatePath('/', 'layout');
  revalidatePath('/about');
  revalidatePath('/contact');
  revalidatePath('/admin/images');
}

export async function deleteSiteImage(key: string) {
  await checkAdmin('CONTENT_EDITOR');
  await prisma.siteImage.deleteMany({ where: { key } });
  revalidatePath('/');
  revalidatePath('/about');
  revalidatePath('/contact');
  revalidatePath('/admin/images');
}

export async function uploadImage(formData: FormData) {
  await checkAdmin('CONTENT_EDITOR');
  const file = formData.get('file') as File;
  if (!file) throw new Error('No file provided');

  // Security: File size and type validation
  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

  if (file.size > MAX_FILE_SIZE) {
    throw new Error('File size exceeds 5MB limit');
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Invalid file type. Only JPG, PNG, WEBP, and GIF are allowed.');
  }

  const { createClient } = await import('@/utils/supabase/server');
  const supabase = await createClient();

  const fileExt = file.name.split('.').pop();
  const fileName = `${crypto.randomUUID()}.${fileExt}`;
  const filePath = `site-images/${fileName}`;

  const { error } = await supabase.storage
    .from('images')
    .upload(filePath, file);

  if (error) {
    throw new Error(`Failed to upload image: ${error.message}`);
  }

  const { data: { publicUrl } } = supabase.storage
    .from('images')
    .getPublicUrl(filePath);

  return publicUrl;
}
