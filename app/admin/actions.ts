'use server';

import { createHash } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, services, isAdmin, requireAdmin } from '@/lib/guardians';

async function sameOrigin() {
  const request = await headers();
  const origin = request.get('origin');
  return !!origin && new URL(origin).host === request.get('host') &&
    (process.env.NODE_ENV !== 'production' || origin.startsWith('https://'));
}

const digest = (key:string) => createHash('sha256').update(key).digest('hex');

async function allowAttempt(key: string, limit: number) {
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

export async function login(data: FormData) {
  try {
    if (!await sameOrigin()) return false;
    const email = String(data.get('email') || '').trim().toLowerCase();
    const password = data.get('password');
    const apiKey = process.env.GUARDIANS_AUTH_KEY;
    if (!apiKey || !email.includes('@') || email.length > 254 ||
        typeof password !== 'string' || !password || password.length > 1024) return false;
    const ip = (await headers()).get('x-vercel-forwarded-for') || 'local';
    if (!await allowAttempt('ip:' + ip, 30) || !await allowAttempt('user:' + email, 10)) return false;
    const response = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    if (!response.ok) return false;
    const { idToken } = await response.json();
    if (!idToken) return false;
    const { auth } = services();
    const user = await auth.verifyIdToken(idToken, true);
    if (user.firebase.sign_in_provider !== 'password' || !await isAdmin(user.uid)) return false;
    const maxAge = 7200;
    const value = await auth.createSessionCookie(idToken, { expiresIn: maxAge * 1000 });
    (await cookies()).set(cookieName, value, {
      httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge,
    });
    return true;
  } catch {
    return false;
  }
}

export async function logout() {
  if (!await sameOrigin()) return;
  (await cookies()).set(cookieName,'',{httpOnly:true,secure:true,path:'/',maxAge:0});
  redirect('/auth?mode=signin');
}

export async function createEvent(data: FormData) {
  const user = await requireAdmin();
  const name = String(data.get('name') || '').trim();
  const start = String(data.get('start') || '');
  const format = String(data.get('format') || '');
  if (!await sameOrigin() || !name || name.length > 80 ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start) || !Number.isFinite(Date.parse(start)) ||
    !['Round robin','Round robin and knockout','Single elimination','Double elimination'].includes(format)) return false;
  try {
    await services().db.collection('events').doc(digest(JSON.stringify([name,start]))).create({
      name,start,format,status:'Draft',createdBy:user.uid
    });
    return true;
  } catch {
    return false;
  }
}

export async function readDashboard() {
  await requireAdmin();
  const {db}=services();
  const [events, summary] = await Promise.all([
    db.collection('events').orderBy('start','desc').limit(100).get(),
    db.doc('club/dashboard').get(),
  ]);
  return {
    events: events.docs.map(doc=>({
      id:doc.id,name:String(doc.get('name')),start:String(doc.get('start')),
      status:String(doc.get('status')),format:String(doc.get('format'))
    })),
    summary: {
      averages: summary.get('averages') ?? [],
      checkouts: summary.get('checkouts') ?? [],
      boards: summary.get('boards') ?? [],
      rankings: summary.get('rankings') ?? [],
      players: summary.get('players') ?? [],
      fixtures: summary.get('fixtures') ?? [],
      round: summary.get('round') ?? undefined,
    }
  };
}
