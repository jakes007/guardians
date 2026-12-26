'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, memberCookieName, services, isAdmin, requireAdmin, currentPlayer } from '@/lib/guardians';

import {allowAttempt, createAdminSession, createMemberSession, digest, firebaseRequest, sameOrigin, secureCookie} from '@/lib/admin-security';
import {memberActivityMarker,parseMemberCookie} from '@/lib/member-session-policy';
import {endMemberSession} from '@/lib/member-session-store';
import { deletePlayer as removePlayer, listPlayersPage as getPlayers, type PlayerCursor, savePlayer as writePlayer, unlinkPlayer as releasePlayer, validatePlayer } from '@/lib/players';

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
    const memberSession = await createMemberSession(idToken);
    const jar=await cookies();
    jar.set(memberCookieName,memberSession,{...secureCookie,maxAge:7200});
    jar.set(memberActivityMarker,Date.now().toString(36),{...secureCookie,httpOnly:false,maxAge:7200});
    return 'player' as const;
  } catch {
    return false;
  }
}

export async function requestPasswordReset(emailInput: string) {
  if (!await sameOrigin()) return false;
  const email = String(emailInput || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return false;
  const ip = (await headers()).get('x-vercel-forwarded-for') || 'local';
  try {
    if (!await allowAttempt('password-reset-ip:' + ip, 12) ||
      !await allowAttempt('password-reset-email:' + email, 5)) return false;
    const index = await services().db.doc('playerEmailIndex/' + digest(email)).get();
    if (!index.exists) {
      // Administrators can have a password without a player record.
      const user = await services().auth.getUserByEmail(email);
      if (!await isAdmin(user.uid)) return true;
    }
    await firebaseRequest('sendOobCode', { requestType: 'PASSWORD_RESET', email });
    return true;
  } catch (error) {
    if ((error as {code?: string})?.code === 'auth/user-not-found' ||
        (error instanceof Error && error.message === 'firebase_EMAIL_NOT_FOUND')) return true;
    return false;
  }
}

export async function createMemberAccount(data: FormData) {
  if (!await sameOrigin()) return { ok: false as const, error: 'unavailable' };
  const email = String(data.get('email') || '').trim().toLowerCase();
  const password = data.get('password');
  const ip = (await headers()).get('x-vercel-forwarded-for') || 'local';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
    password !== data.get('confirmPassword') || typeof password !== 'string' || password.length < 6 || password.length > 128) {
    return { ok: false as const, error: 'invalid' };
  }
  try {
    if (!await allowAttempt('member-password-setup-ip:' + ip, 12) ||
      !await allowAttempt('member-password-setup-email:' + email, 5)) return { ok: false as const, error: 'unavailable' };
    const { db, auth } = services();
    // Keep unknown emails and existing accounts indistinguishable.
    const noEmail = {ok:false as const,error:'not-sent' as const};
    const indexId = digest(email);
    const emailIndex = await db.doc('playerEmailIndex/' + indexId).get();
    if (!emailIndex.exists) return noEmail;
    const playerId = emailIndex.get('playerId');
    if (typeof playerId !== 'string') return noEmail;
    const player = await db.doc('players/' + playerId).get();
    if (!player.exists || player.get('emailNormalized') !== email) return noEmail;
    if (player.get('resetUid')) return {ok:false as const,error:'reset-pending'};

    // A fresh Google sign-in may add a password only to its own linked player.
    const member = await currentPlayer();
    if (member?.email === email && member.playerId === playerId) {
      const session = parseMemberCookie((await cookies()).get(memberCookieName)?.value);
      const proof = session && await auth.verifySessionCookie(session.token, true);
      const account = await auth.getUser(member.uid);
      if (proof && proof.uid === member.uid && proof.firebase.sign_in_provider === 'google.com' &&
          proof.auth_time > Date.now()/1000 - 300 && account.emailVerified &&
          account.email?.toLowerCase() === email && !await isAdmin(member.uid) &&
          !account.providerData.some(provider => provider.providerId === 'password')) {
        await auth.updateUser(member.uid, {password});
        return {ok:true as const, signedIn:await login(data) === 'player'};
      }
    }
    let token: string;
    try {
      const created = await firebaseRequest('signUp', {email, password, returnSecureToken:true});
      token = created.idToken;
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'firebase_EMAIL_EXISTS') throw error;
      // Never replace a password or send a reset from the setup form.
      try {
        const existing = await firebaseRequest('signInWithPassword', {email,password,returnSecureToken:true});
        token = existing.idToken;
        const user = await auth.verifyIdToken(token, true);
        if (user.email_verified) {
          if (await isAdmin(user.uid)) return noEmail;
          return {ok:true as const, signedIn:await login(data) === 'player'};
        }
      } catch {
        return noEmail;
      }
    }
    if (!token) throw new Error('Missing setup token');
    const delivery = await firebaseRequest('sendOobCode', {
      requestType: 'VERIFY_EMAIL', idToken:token,
      continueUrl:'https://guardians-darts.vercel.app/auth?verified=1',
      canHandleCodeInApp:false,
    });
    if (delivery.email?.trim().toLowerCase() !== email) return {ok:false as const,error:'unavailable'};
    return {ok:true as const, sent:true as const};
  } catch {
    return {ok:false as const,error:'unavailable'};
  }
}

export async function endSession() {
  if (!await sameOrigin()) return false;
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
  await endMemberSession();
  return true;
}

export async function logoutMember(){
  if(await sameOrigin()){await endMemberSession();redirect('/auth?mode=signin')}
}

export async function logout(){
  if(await endSession())redirect('/auth?mode=signin');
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
  const events=await db.collection('events').orderBy('start','desc').select('name','start','status','format').get();
  return {
    events: events.docs.map(doc=>({
      id:doc.id,name:String(doc.get('name')),start:String(doc.get('start')),
      status:String(doc.get('status')),format:String(doc.get('format'))
    })),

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

export async function readPlayers(filter='All',query='',cursor:PlayerCursor|null=null) {
  if (!await sameOrigin()) return { ok: false as const, players: [] };
  await requireAdmin();
  try {
    return { ok: true as const, page: await getPlayers(filter,query,cursor) };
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

export async function unlinkPlayer(id: string, email: string) {
  const admin = await requireAdmin();
  if (!await allowPlayerWrite(admin.uid)) return { ok: false as const, error: 'rate_or_origin' };
  if (!/^[a-f0-9-]{30,40}$/i.test(id)) return { ok: false as const, error: 'invalid' };
  try {
    await releasePlayer(id, email);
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
