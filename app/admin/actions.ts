'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, memberCookieName, services, isAdmin, requireAdmin } from '@/lib/guardians';

import {allowAttempt, createAdminSession, createMemberSession, digest, firebaseRequest, sameOrigin, secureCookie} from '@/lib/admin-security';
import { deletePlayer as removePlayer, listPlayers as getPlayers, linkVerifiedPlayer, savePlayer as writePlayer, unlinkPlayer as releasePlayer, validatePlayer } from '@/lib/players';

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
    if (user.firebase.sign_in_provider !== 'password') return false;
    if (await isAdmin(user.uid)) {
      const session = await createAdminSession(idToken, user.uid);
      (await cookies()).set(cookieName, session, {...secureCookie, maxAge: 7200});
      return 'admin' as const;
    }
    if (!user.email_verified || !user.email) return false;
    await linkVerifiedPlayer(user.uid, user.email);
    const memberSession = await createMemberSession(idToken);
    (await cookies()).set(memberCookieName, memberSession, {...secureCookie, maxAge: 7200});
    return 'player' as const;
  } catch {
    return false;
  }
}

export async function createMemberAccount(data: FormData) {
  if (!await sameOrigin()) return { ok: false as const, error: 'unavailable' };
  const email = String(data.get('email') || '').trim().toLowerCase();
  const password = data.get('password');
  const ip = (await headers()).get('x-vercel-forwarded-for') || 'local';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
    typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return { ok: false as const, error: 'invalid' };
  }
  try {
    if (!await allowAttempt('member-signup-ip:' + ip, 12) ||
      !await allowAttempt('member-signup-email:' + email, 5)) return { ok: false as const, error: 'unavailable' };
    const { db, auth } = services();
    const indexId = digest(email);
    const emailIndex = await db.doc('playerEmailIndex/' + indexId).get();
    if (!emailIndex.exists) return { ok: true as const };
    const playerId = emailIndex.get('playerId');
    if (typeof playerId !== 'string') return { ok: true as const };
    const player = await db.doc('players/' + playerId).get();
    if (!player.exists || player.get('emailNormalized') !== email) return { ok: true as const };

    const created = await firebaseRequest('signUp', {
      email,
      password,
      displayName: [player.get('firstName'), player.get('surname')].filter(Boolean).join(' '),
      returnSecureToken: true,
    });
    if (typeof created.idToken !== 'string' || typeof created.localId !== 'string') return { ok: false as const, error: 'unavailable' };
    try {
      await firebaseRequest('sendOobCode', {
        requestType: 'VERIFY_EMAIL',
        idToken: created.idToken,
        continueUrl: 'https://guardians-darts.vercel.app/auth?verified=1',
        canHandleCodeInApp: false,
      });
      return { ok: true as const };
    } catch {
      await auth.deleteUser(created.localId).catch(() => undefined);
      return { ok: true as const };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return message === 'firebase_EMAIL_EXISTS'
      ? { ok: true as const }
      : { ok: false as const, error: 'unavailable' };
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
  const names=new Map<string,string>();
  if(events.docs.some(doc=>doc.get('fixtures')?.length)){
    const roster=await db.collection('players').select('firstName','surname').get();
    for(const p of roster.docs)names.set(p.id,p.get('firstName')+' '+p.get('surname'));
  }
  return {
    events: events.docs.map(doc=>({
      matches:((doc.get('fixtures')||[]) as {round:number;board:number|null;players:string[]}[]).map(f=>
        'R'+f.round+' | '+(f.board?'Board '+f.board:'Bye')+' | '+f.players.map(id=>names.get(id)||'Removed player').join(' vs ')),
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

function playerFields(data: FormData) {
  return validatePlayer({
    firstName: String(data.get('firstName') || ''),
    surname: String(data.get('surname') || ''),
    cellphone: String(data.get('cellphone') || ''),
    email: String(data.get('email') || ''),
  });
}

async function allowPlayerWrite(uid: string) {
  return await sameOrigin() && await allowAttempt('players:' + uid, 80);
}

export async function readPlayers() {
  if (!await sameOrigin()) return { ok: false as const, players: [] };
  await requireAdmin();
  try {
    return { ok: true as const, players: await getPlayers() };
  } catch {
    return { ok: false as const, players: [] };
  }
}

export async function createPlayer(data: FormData) {
  const admin = await requireAdmin();
  if (!await allowPlayerWrite(admin.uid)) return { ok: false as const, error: 'rate_or_origin' };
  const player = playerFields(data);
  if (!player) return { ok: false as const, error: 'invalid' };
  try {
    await writePlayer(player, undefined, admin.uid);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error && error.message === 'email_taken' ? 'email_taken' : 'save_failed' };
  }
}

export async function updatePlayer(id: string, data: FormData) {
  const admin = await requireAdmin();
  if (!await allowPlayerWrite(admin.uid)) return { ok: false as const, error: 'rate_or_origin' };
  if (!/^[a-f0-9-]{30,40}$/i.test(id)) return { ok: false as const, error: 'invalid' };
  const player = playerFields(data);
  if (!player) return { ok: false as const, error: 'invalid' };
  try {
    await writePlayer(player, id, admin.uid);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error && error.message === 'email_taken' ? 'email_taken' : 'save_failed' };
  }
}

export async function unlinkPlayer(id: string) {
  const admin = await requireAdmin();
  if (!await allowPlayerWrite(admin.uid)) return { ok: false as const, error: 'rate_or_origin' };
  if (!/^[a-f0-9-]{30,40}$/i.test(id)) return { ok: false as const, error: 'invalid' };
  try {
    await releasePlayer(id);
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: 'change_failed' };
  }
}

export async function deletePlayer(id: string) {
  const admin = await requireAdmin();
  if (!await allowPlayerWrite(admin.uid)) return { ok: false as const, error: 'rate_or_origin' };
  if (!/^[a-f0-9-]{30,40}$/i.test(id)) return { ok: false as const, error: 'invalid' };
  try {
    await removePlayer(id);
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: 'change_failed' };
  }
}
