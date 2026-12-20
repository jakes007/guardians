import 'server-only';
import {createHash} from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export const cookieName = '__Host-guardians';
export const memberCookieName = '__Host-guardians-member';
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

export async function currentAdmin() {
  const [session, grant] = ((await cookies()).get(cookieName)?.value || '').split('~');
  if (session && grant) {
    try {
      const token = await services().auth.verifySessionCookie(session, true);
      const proof = await services().db.doc('adminSessions/' + createHash('sha256').update(session).digest('hex')).get();
      if (proof.get('uid') === token.uid && proof.get('grantHash') === createHash('sha256').update(grant).digest('hex') && proof.get('expiresAt') > Date.now() && await isAdmin(token.uid)) return token;
    } catch {
      // Verification and database failures both deny access.
    }
  }
  return null;
}
export async function requireAdmin(){
  return await currentAdmin() ?? redirect('/auth?mode=signin');
}

export async function currentPlayer() {
  const session = (await cookies()).get(memberCookieName)?.value;
  if (session) {
    try {
      const { auth, db } = services();
      const token = await auth.verifySessionCookie(session, true);
      const email = typeof token.email === 'string' ? token.email.trim().toLowerCase() : '';
      if (!['google.com', 'password'].includes(token.firebase.sign_in_provider) || token.email_verified !== true || !email) throw new Error('player_identity_invalid');
      const authIndexId = createHash('sha256').update(token.uid).digest('hex');
      const authIndex = await db.doc('playerAuthIndex/' + authIndexId).get();
      const playerId = authIndex.get('playerId');
      if (typeof playerId !== 'string') throw new Error('player_link_missing');
      const player = await db.doc('players/' + playerId).get();
      if (!player.exists || player.get('authUid') !== token.uid || player.get('emailNormalized') !== email) throw new Error('player_link_mismatch');
      return { uid: token.uid, playerId, email, name: [player.get('firstName'), player.get('surname')].filter(Boolean).join(' ') };
    } catch {
      // Revoked, unlinked, malformed, or unavailable sessions all fail closed.
    }
  }
  return null;
}
export async function requirePlayer(){
  return await currentPlayer() ?? redirect('/auth?error=unregistered');
}
