import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { headers,cookies } from 'next/headers';
import { Timestamp } from 'firebase-admin/firestore';
import { isAdmin,memberCookieName,services } from './guardians';
import {linkVerifiedPlayer} from './players';
import {memberSessionLifetimeMs,parseMemberCookie} from './member-session-policy';
import {traceCost} from './cost-trace';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const secureCookie = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;

export async function sameOrigin() {
  const request = await headers();
  const origin = request.get('origin');
  return !!origin && new URL(origin).host === request.get('host') &&
    (process.env.NODE_ENV !== 'production' || origin.startsWith('https://'));
}

export async function allowAttempt(key: string, limit: number) {return traceCost('rate-limit',async cost=>{
  const { db } = services();
  const ref = db.collection('loginLimits').doc(digest(key));
  return db.runTransaction(async transaction => {
    cost.attempt();cost.read();const record = await transaction.get(ref);
    const now = Date.now();
    const resetAt = record.get('resetAt') || 0;
    const count = resetAt > now ? record.get('count') : 0;
    if (count >= limit) return false;
    cost.write();transaction.set(ref, { count: count + 1, resetAt: resetAt > now ? resetAt : now + 600000 });
    return true;
  });
})}

export async function firebaseRequest(method: string, body: object) {
  const apiKey = process.env.GUARDIANS_AUTH_KEY;
  if (!apiKey) throw new Error('Missing authentication configuration');
  const response = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:' + method, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const message = payload && typeof payload.error?.message === 'string' ? payload.error.message : `HTTP_${response.status}`;
    const code = message.replace(/[^A-Z0-9_]/g, '').slice(0, 64) || `HTTP_${response.status}`;
    throw new Error(`firebase_${code}`);
  }
  return response.json();
}

export async function createAdminSession(idToken: string, uid: string) {
  const {auth, db} = services();
  const identity = await auth.verifyIdToken(idToken, true);
  if (identity.uid !== uid || !await isAdmin(uid)) throw new Error('Administrator access is unavailable');
  const session = await auth.createSessionCookie(idToken, {expiresIn: 7200000});
  const grant = randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + 7200000;
  await db.doc('adminSessions/' + digest(session)).create({
    uid, grantHash: digest(grant), expiresAt, deleteAfter: Timestamp.fromMillis(expiresAt),
  });
  return session + '~' + grant;
}

export async function createMemberSession(idToken: string) {
  const {auth} = services();
  const identity = await auth.verifyIdToken(idToken, true);
  if (!identity.email_verified || !identity.email || !['google.com', 'password'].includes(identity.firebase.sign_in_provider)) throw new Error('Verified member sign-in required');
  const token=await auth.createSessionCookie(idToken,{expiresIn:memberSessionLifetimeMs});
  const session=token+'~'+randomBytes(32).toString('base64url');
  const prior=(await cookies()).get(memberCookieName)?.value;
  const now=Date.now();
  await linkVerifiedPlayer(identity.uid,identity.email,identity.auth_time*1000,{grant:{hash:digest(session),createdAt:now,lastActiveAt:now,touchedAt:now,expiresAt:now+memberSessionLifetimeMs},previousHash:prior&&parseMemberCookie(prior)?digest(prior):undefined});
  return session;
}

function key() {
  const value = Buffer.from(process.env.GUARDIANS_OAUTH_KEY || '', 'base64');
  if (value.length !== 32) throw new Error('Missing OAuth encryption key');
  return value;
}

export function encrypt(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const text = Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),text]).toString('base64url');
}

export function decrypt(value: string) {
  const data = Buffer.from(value,'base64url');
  const decipher = createDecipheriv('aes-256-gcm',key(),data.subarray(0,12));
  decipher.setAuthTag(data.subarray(12,28));
  return Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString('utf8');
}
