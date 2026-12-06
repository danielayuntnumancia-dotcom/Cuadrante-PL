import { User } from 'firebase/auth';

/**
 * Correos de Google autorizados para operar el panel de control de Jefatura.
 * Mantener sincronizado con `firestore.rules`.
 */
export const AUTHORIZED_EMAILS: readonly string[] = [
  'daniel.ayuntnumancia@gmail.com',
];

export function isAuthorizedUser(user: User | null): boolean {
  if (!user?.email) return false;
  return AUTHORIZED_EMAILS.includes(user.email.toLowerCase());
}
