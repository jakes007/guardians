import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { cookieName, services } from './guardians';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { authenticator } from 'otplib';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const pendingName = '__Host-guardians-pending';
export const secureCookie = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;

export async function sameOrigin() {
  const request = await headers();
  const origin = request.get('origin');
  return !!origin && new URL(origin).host === request.get('host') &&
    (process.env.NODE_ENV !== 'production' || origin.startsWith('https://'));
}

export async function allowAttempt(key: string, limit: number) {
  const { db } = services();
  const ref = db.collection('loginLimits').doc(digest(key));
  return db.runTransaction(async transaction => {
    const record = await transaction.get(ref);
    const now = Date.now();
    const resetAt = record.get('resetAt') || 0;
    const count = resetAt > now ? record.get('count') : 0;
    if (count >= limit) return false;
    transaction.set(ref, { count: count + 1, resetAt: resetAt > now ? resetAt : now + 600000 });
    return true;
  });
}

export async function firebaseRequest(method: string, body: object) {
  const apiKey = process.env.GUARDIANS_AUTH_KEY;
  if (!apiKey) throw new Error('Missing authentication configuration');
  const response = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:' + method, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Authentication request failed');
  return response.json();
}

export async function startVerification(idToken: string) {
  const value = await services().auth.createSessionCookie(idToken, { expiresIn: 7200000 });
  (await cookies()).set(pendingName, value, { ...secureCookie, maxAge: 300 });
}

function key() {
  const value = Buffer.from(process.env.GUARDIANS_MFA_KEY || '', 'base64');
  if (value.length !== 32) throw new Error('Missing MFA encryption key');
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

export async function finishVerification(uid: string, session: string, code: string, setup?: {secret:string;keyHash:string}) {
  if (!/^\d{6}$/.test(code)) return false;
  const {db} = services();
  const role = db.doc('admins/' + uid);
  const proof = db.doc('adminSessions/' + digest(session));
  const grant = randomBytes(32).toString('base64url');
  const factor = authenticator.clone({window: 1});
  const accepted = await db.runTransaction(async transaction => {
    const row = await transaction.get(role);
    const prior = await transaction.get(proof);
    const encrypted = row.get('mfaSecret');
    if (row.get('active') !== true || prior.exists || (!encrypted && (!setup || setup.keyHash !== row.get('setupKeyHash')))) return false;
    const matched = factor.checkDelta(code, encrypted ? decrypt(encrypted) : setup!.secret);
    if (matched === null) return false;
    const step = Math.floor(Date.now()/30000) + matched;
    if (step <= (row.get('lastMfaStep') ?? -1)) return false;
    transaction.update(role, {lastMfaStep:step, ...(encrypted ? {} : {mfaSecret:encrypt(setup!.secret),setupKeyHash:FieldValue.delete()})});
    transaction.create(proof, {uid, grantHash:digest(grant), expiresAt: Date.now()+7200000, deleteAfter:Timestamp.fromMillis(Date.now()+7200000)});
    return true;
  });
  if (accepted) {
    const jar = await cookies();
    jar.set(pendingName,'',{...secureCookie,maxAge:0});
    jar.set(cookieName,session + '~' + grant,{...secureCookie,maxAge:7200});
  }
  return accepted;
}
