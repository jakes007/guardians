import 'server-only';
import {cache} from 'react';
import {createHash} from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {notificationDestination} from './notification-navigation';
import {adminDashboardMode} from './admin-dashboard';
import {activeMemberGrants,findMemberGrant,memberIdleDeadline,parseMemberCookie} from './member-session-policy';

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

async function adminRole(uid:string){
  return services().db.collection('admins').doc(uid).get();
}
export async function isAdmin(uid: string) {
  return (await adminRole(uid)).get('active') === true;
}

export async function currentAdmin() {
  const [session, grant] = ((await cookies()).get(cookieName)?.value || '').split('~');
  if (session && grant) {
    try {
      const token = await services().auth.verifySessionCookie(session, true);
      const proof = await services().db.doc('adminSessions/' + createHash('sha256').update(session).digest('hex')).get();
      if (proof.get('uid') === token.uid && proof.get('grantHash') === createHash('sha256').update(grant).digest('hex') && proof.get('expiresAt') > Date.now()){
        const role=await adminRole(token.uid);
        if(role.get('active')===true)return {...token,name:typeof token.name==='string'?token.name:undefined,dashboardMode:adminDashboardMode(role.get('dashboardMode'))};
      }
    } catch {
      // Verification and database failures both deny access.
    }
  }
  return null;
}
// React request-local deduplication only; every independent action still checks access.
export const requireAdmin=cache(async function requireAdmin(){
  return await currentAdmin() ?? redirect('/auth?mode=signin');
});

// Authentication is not sufficient: the bounded device grant must still be active.
export async function verifiedMemberIdentity(){
  const value=(await cookies()).get(memberCookieName)?.value,parsed=parseMemberCookie(value);
  if(!parsed||!value)return null;
  try{
    const token=await services().auth.verifySessionCookie(parsed.token,true);
    const email=typeof token.email==='string'?token.email.trim().toLowerCase():'';
    if(!['google.com','password'].includes(token.firebase.sign_in_provider)||token.email_verified!==true||!email)return null;
    return {uid:token.uid,email,sessionHash:createHash('sha256').update(value).digest('hex')};
  }catch{return null}
}
export async function currentPlayer(strict=false){
  try{
    const identity=await verifiedMemberIdentity();
    if(!identity)return null;
    const {db}=services(),authIndexId=createHash('sha256').update(identity.uid).digest('hex');
    const authIndex=await db.doc('playerAuthIndex/'+authIndexId).get();
    const grant=findMemberGrant(authIndex.get('sessions'),identity.sessionHash,Date.now());
    const playerId=authIndex.get('playerId');
    if(!grant||typeof playerId!=='string')return null;
    const player=await db.doc('players/'+playerId).get();
    if(!player.exists||player.get('authUid')!==identity.uid||player.get('emailNormalized')!==identity.email)return null;
    return {...identity,playerId,name:[player.get('firstName'),player.get('surname')].filter(Boolean).join(' '),sessionIdleExpiresAt:memberIdleDeadline(grant),sessionExpiresAt:grant.expiresAt,cellphone:String(player.get('cellphone')||''),activeSessions:activeMemberGrants(authIndex.get('sessions'),Date.now()).map(session=>({current:session.hash===identity.sessionHash,createdAt:session.createdAt,lastActiveAt:session.lastActiveAt}))};
  }catch(error){if(strict)throw error;return null}
}
export async function requirePlayer(openInbox=false){
  const player=await currentPlayer();
  if(player)return player;
  redirect(notificationDestination((await cookies()).get(memberCookieName)?.value?'/auth?error=session-ended':'/auth?mode=signin',openInbox));
}
