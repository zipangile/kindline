'use server';

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { checkAdmin } from '@/lib/auth-utils';
import { Resend } from 'resend';
import { isValidEmail, sanitizeContent, SECURITY_LIMITS } from '@/lib/security';

const resend = new Resend(process.env.RESEND_API_KEY || 're_placeholder');

export async function subscribe(formData: FormData) {
  const rawEmail = formData.get('email') as string;
  if (!rawEmail) return;

  const email = rawEmail.trim().toLowerCase();

  // Basic validation: length and regex
  if (email.length > SECURITY_LIMITS.EMAIL || !isValidEmail(email)) {
    console.error('Invalid email subscription attempt:', email);
    return;
  }

  try {
    await prisma.subscriber.upsert({
      where: { email },
      update: { status: 'active' },
      create: { email },
    });
  } catch (error) {
    console.error('Subscription error:', error);
  }
}

import { getOrganization, hasFeature } from '@/lib/features';

export async function sendNewsletter(formData: FormData) {
  await checkAdmin('CONTENT_EDITOR');
  const org = await getOrganization();

  if (!hasFeature(org, "NEWSLETTER")) {
    throw new Error("Newsletter features are locked on your current tier. Please upgrade to unlock!");
  }

  const rawSubject = formData.get('subject') as string;
  const rawContent = formData.get('content') as string;

  // Security: Basic sanitization and length limits
  if (rawSubject.length > SECURITY_LIMITS.SUBJECT) {
    throw new Error('Subject is too long');
  }

  // Remove <script> tags to prevent basic XSS in email clients that might execute them
  const content = sanitizeContent(rawContent);
  const subject = rawSubject;

  const subscribers = await prisma.subscriber.findMany({
    where: { status: 'active' },
    select: { email: true },
  });

  if (org.tier === 'GROWTH' && org.newsletterSubCap !== null && subscribers.length > org.newsletterSubCap) {
    throw new Error(`Your active subscriber count (${subscribers.length}) exceeds your tier's cap of ${org.newsletterSubCap}. Please upgrade to PRO to send campaigns!`);
  }

  const emails = subscribers.map(s => s.email);

  if (emails.length === 0) return;

  try {
    // Security: Use bcc to prevent PII leakage between subscribers
    await resend.emails.send({
      from: 'Kindline Care <updates@kindlinecare.org>',
      to: 'Kindline Care <updates@kindlinecare.org>',
      bcc: emails,
      subject: subject,
      html: content + '<hr><p style="font-size:12px;color:#666">You are receiving this because you subscribed to Kindline Care Foundation updates. To unsubscribe, reply to this email with “unsubscribe” or email info@kindlinecare.org and we will remove you. See our privacy notice at https://kindlinecare.org/privacy.</p>',
    });
  } catch (error) {
    console.error('Email sending error:', error);
  }
}

export async function deleteSubscriber(id: string) {
  await checkAdmin('CONTENT_EDITOR');
  await prisma.subscriber.delete({
    where: { id },
  });
  revalidatePath('/admin/newsletter');
}
