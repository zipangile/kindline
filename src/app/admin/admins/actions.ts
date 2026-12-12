'use server';

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { checkAdmin } from '@/lib/auth-utils';
import { isValidEmail, SECURITY_LIMITS } from '@/lib/security';

export type AdminRole = 'SUPER_ADMIN' | 'CONTENT_EDITOR' | 'FINANCIAL_ADMIN' | 'VOLUNTEER_COORD';

// Local auth: ManagedAdmin is the source of truth for admin roles;
// mirror the role onto the User record for dashboard display.
async function syncUserRole(email: string, role: AdminRole | null) {
  try {
    await prisma.user.updateMany({
      where: { email },
      data: { role: role === 'SUPER_ADMIN' ? 'SUPERADMIN' : role ? 'ORG_ADMIN' : 'DONOR' },
    });
  } catch (err) {
    console.error('Error syncing user role:', err);
  }
}

export async function addAdmin(email: string, name: string, role: AdminRole) {
  await checkAdmin('SUPER_ADMIN');

  const trimmedEmail = email.trim().toLowerCase();
  const trimmedName = name.trim();

  // Security: Input validation and length limits
  if (!trimmedEmail || !isValidEmail(trimmedEmail) || trimmedEmail.length > SECURITY_LIMITS.EMAIL) {
    throw new Error('Invalid email address');
  }

  if (trimmedName.length > SECURITY_LIMITS.NAME) {
    throw new Error('Name is too long');
  }

  const admin = await prisma.managedAdmin.upsert({
    where: { email: trimmedEmail },
    update: { name: trimmedName, role },
    create: { email: trimmedEmail, name: trimmedName, role },
  });

  await syncUserRole(trimmedEmail, role);

  revalidatePath('/admin/admins');
  return admin;
}

export async function updateAdminRole(id: string, role: AdminRole) {
  await checkAdmin('SUPER_ADMIN');

  const admin = await prisma.managedAdmin.update({
    where: { id },
    data: { role },
  });

  await syncUserRole(admin.email, role);

  revalidatePath('/admin/admins');
  return admin;
}

export async function removeAdmin(id: string) {
  await checkAdmin('SUPER_ADMIN');

  const admin = await prisma.managedAdmin.delete({
    where: { id },
  });

  await syncUserRole(admin.email, null);

  revalidatePath('/admin/admins');
}
