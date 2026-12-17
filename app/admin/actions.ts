'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, services, isAdmin, requireAdmin } from '@/lib/guardians';

import {allowAttempt, createAdminSession, digest, firebaseRequest, sameOrigin, secureCookie} from '@/lib/admin-security';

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
    const {idToken} = await firebaseRequest('signInWithPassword', {email,password,returnSecureToken:true});
    const { auth } = services();
    const user = await auth.verifyIdToken(idToken, true);
    if (user.firebase.sign_in_provider !== 'password' || !await isAdmin(user.uid)) return false;
    const session = await createAdminSession(idToken, user.uid);
    (await cookies()).set(cookieName, session, {...secureCookie, maxAge: 7200});
    return true;
  } catch {
    return false;
  }
}

export async function logout() {
  if (!await sameOrigin()) return;
  const jar = await cookies();
  const [session, grant] = (jar.get(cookieName)?.value || '').split('~');
  if (session && grant) {
    const ref = services().db.doc('adminSessions/' + digest(session));
    await services().db.runTransaction(async transaction => {
      const row = await transaction.get(ref);
      if (row.get('grantHash') === digest(grant)) transaction.update(ref, {expiresAt: 0});
    }).catch(() => undefined);
  }
  jar.set(cookieName,'',{...secureCookie,maxAge:0});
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

export async function changePassword(data: FormData) {
  const user = await requireAdmin();
  const current = data.get('current');
  const password = data.get('password');
  if (!await sameOrigin() || !user.email || typeof current !== 'string' || current.length > 1024 ||
      typeof password !== 'string' || password.length < 12 || password.length > 128 ||
      current === password || password !== data.get('confirmation')) return false;
  try {
    if (!await allowAttempt('password:' + user.uid, 5)) return false;
    const {idToken, localId} = await firebaseRequest('signInWithPassword', {
      email: user.email, password: current, returnSecureToken: true
    });
    if (localId !== user.uid) return false;
    await firebaseRequest('update', {idToken,password,returnSecureToken:false});
    (await cookies()).set(cookieName,'',{...secureCookie,maxAge:0});
    return true;
  } catch { return false; }
}
