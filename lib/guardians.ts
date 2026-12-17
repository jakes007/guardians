import 'server-only';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export const cookieName = '__Host-guardians';
export function services() {
  const credentials = process.env.GUARDIANS_SERVER_CREDENTIAL;
  if (!credentials) throw new Error('Missing server credentials');
  const app = getApps()[0] ?? initializeApp({
    credential: cert(JSON.parse(Buffer.from(credentials, 'base64').toString('utf8'))),
  });
  return { auth: getAuth(app), db: getFirestore(app) };
}

export async function isAdmin(uid: string) {
  const role = await services().db.collection('admins').doc(uid).get();
  return role.get('active') === true;
}

export async function requireAdmin() {
  const session = (await cookies()).get(cookieName)?.value;
  if (session) {
    try {
      const token = await services().auth.verifySessionCookie(session, true);
      if (await isAdmin(token.uid)) return token;
    } catch {
      // Verification and database failures both deny access.
    }
  }
  redirect('/auth?mode=signin');
}
